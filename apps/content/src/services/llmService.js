import { signInAnonymously } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../config/firebase';

const GEMINI_TIMEOUT_MS = 60000;
const GEMINI_RETRY_DELAY_MS = 1500;
const GROK_PROXY_TIMEOUT_MS = 300000;
const TRANSIENT_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Limpia posibles bloques Markdown alrededor de un JSON y lo parsea.
 */
function parseJsonResponse(rawText, providerLabel) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error(`${providerLabel} devolvió una respuesta vacía.`);
  }

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error(`${providerLabel} no devolvió un JSON válido. Respuesta cruda: ${rawText}`);
  }
}

function isTransientGeminiError(err) {
  if (!err) return false;
  if (TRANSIENT_STATUS_CODES.has(err.status)) return true;
  if (err.name === 'AbortError' || err.name === 'TypeError') return true;
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('resource_exhausted')
  );
}

const DEFAULT_GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];

function getGeminiModelCandidates() {
  const primary = import.meta.env.VITE_GEMINI_MODEL || 'gemini-4-hydrogen';
  const fallbacksRaw = import.meta.env.VITE_GEMINI_FALLBACK_MODELS || 'gemini-3.8-flash,gemini-3.5-flash-lite';
  const candidates = [primary, ...fallbacksRaw.split(',')]
    .map((m) => String(m || '').trim())
    .filter((m) => Boolean(m) && !/^gemini-(1\.5|2\.0)-/i.test(m));

  const unique = Array.from(new Set(candidates));
  return unique.length > 0 ? unique : [...DEFAULT_GEMINI_MODELS];
}

function formatSystemInstruction(system, context) {
  return context && context.trim()
    ? `${system}\n\n---\n\n## RUTAS MAESTRAS (referencia):\n${context}`
    : system;
}

/**
 * Extrae el texto generado de una respuesta de la Interactions API GA v1 de Gemini.
 */
export function extractInteractionText(interaction) {
  if (interaction?.status === 'failed') {
    throw new Error(interaction?.error?.message || 'La interacción de Gemini falló.');
  }

  if (Array.isArray(interaction?.steps)) {
    const text = interaction.steps
      .filter((step) => step?.type === 'model_output')
      .flatMap((step) => (Array.isArray(step?.content) ? step.content : []))
      .filter((part) => part?.type === 'text' || typeof part?.text === 'string')
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('');

    if (text) {
      return text;
    }
  }

  if (typeof interaction?.output_text === 'string' && interaction.output_text) {
    return interaction.output_text;
  }

  return '';
}

async function callGeminiModel({
  model,
  apiKey,
  system,
  context = '',
  user
}) {
  const url = 'https://generativelanguage.googleapis.com/v1/interactions';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        system_instruction: formatSystemInstruction(system, context),
        input: user,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json'
        },
        generation_config: {
          thinking_level: 'low',
          max_output_tokens: 32768
        }
      })
    });

    if (!response.ok) {
      const errorBody = await response.text();
      const err = new Error(`Error en API de Gemini (${model}): ${response.status} ${response.statusText} - ${errorBody}`);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    const raw = extractInteractionText(data);

    if (!raw) {
      throw new Error(`La API de Gemini (${model}) no devolvió contenido de texto en la interacción.`);
    }

    return parseJsonResponse(raw, `Gemini (${model})`);
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error(`Tiempo de espera agotado (${GEMINI_TIMEOUT_MS / 1000}s) con Gemini (${model}).`);
      timeoutErr.name = 'AbortError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callGrokFallback({
  system,
  context = '',
  user,
  temperature = 0.7,
  maxTokens = 8000,
  onStatus,
  fallbackMessage
}) {
  const grokModel = import.meta.env.VITE_GROK_MODEL || 'grok-3';
  onStatus?.(fallbackMessage || `Gemini no disponible. Continuando con respaldo Grok (${grokModel})...`);

  if (!auth.currentUser) {
    try {
      await signInAnonymously(auth);
    } catch (authErr) {
      throw new Error(
        `No se pudo autenticar sesión anónima en Firebase para usar el respaldo Grok: ${authErr?.message || authErr}`
      );
    }
  }

  const grokProxyFn = httpsCallable(functions, 'grokProxy', {
    timeout: GROK_PROXY_TIMEOUT_MS
  });

  const proxyRes = await grokProxyFn({
    messages: [
      {
        role: 'system',
        content: formatSystemInstruction(system, context)
      },
      {
        role: 'user',
        content: user
      }
    ],
    model: grokModel,
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' }
  });

  const raw = proxyRes?.data?.content;
  if (!raw) {
    throw new Error(`La Cloud Function grokProxy (${grokModel}) no devolvió contenido.`);
  }

  return parseJsonResponse(raw, `Grok (${grokModel})`);
}

async function callLlmJson({
  system,
  context = '',
  user,
  temperature = 0.7,
  maxOutputTokens = 8000,
  actionLabel = 'completar la solicitud',
  fallbackMessage,
  onStatus
}) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  const geminiErrors = [];

  if (apiKey) {
    const models = getGeminiModelCandidates();

    for (let i = 0; i < models.length; i += 1) {
      const model = models[i];
      if (i > 0) {
        onStatus?.(`Reintentando con modelo Gemini alternativo (${model})...`);
      }

      for (let attempt = 1; attempt <= 2; attempt += 1) {
        try {
          return await callGeminiModel({
            model,
            apiKey,
            system,
            context,
            user,
            temperature,
            maxOutputTokens
          });
        } catch (err) {
          console.warn(`[llmService] Fallo en ${model} (intento ${attempt}):`, err?.message || err);
          geminiErrors.push(`${model}: ${err?.message || err}`);

          if (attempt === 1 && isTransientGeminiError(err)) {
            await sleep(GEMINI_RETRY_DELAY_MS);
            continue;
          }
          break;
        }
      }
    }
  } else {
    geminiErrors.push('No se encontró VITE_GEMINI_API_KEY en las variables de entorno.');
  }

  try {
    return await callGrokFallback({
      system,
      context,
      user,
      temperature,
      maxTokens: maxOutputTokens,
      onStatus,
      fallbackMessage
    });
  } catch (grokErr) {
    const lastGeminiError = geminiErrors[geminiErrors.length - 1] || 'Sin detalle';
    throw new Error(
      `No se pudo ${actionLabel} en Gemini ni en el respaldo Grok. ` +
      `Último error Gemini: ${lastGeminiError} | Error Grok: ${grokErr?.message || grokErr}`
    );
  }
}

/**
 * Genera un guión usando Gemini (con reintentos y modelos alternativos)
 * y hace fallback automático a Grok (xAI) vía Cloud Function grokProxy.
 */
export async function generateScript(promptData, options = {}) {
  const { system, context, user } = promptData;
  const { onStatus } = options;
  const grokModel = import.meta.env.VITE_GROK_MODEL || 'grok-3';

  return callLlmJson({
    system,
    context,
    user,
    temperature: 0.7,
    maxOutputTokens: 8000,
    actionLabel: 'generar el guión',
    fallbackMessage: `Gemini no disponible. Generando guión con respaldo Grok (${grokModel})...`,
    onStatus
  });
}

/**
 * Sugiere 3 sectores o rubros variados de emprendedores usando Gemini (con fallback a Grok).
 */
export async function suggestSectors(contextInfo = {}, options = {}) {
  const {
    areaName = '',
    indicadorNombre = '',
    nivelLabel = '',
    funnel = '',
    ruta = '',
    currentSector = '',
    previousSuggestions = []
  } = contextInfo;
  const { onStatus } = options;
  const grokModel = import.meta.env.VITE_GROK_MODEL || 'grok-3';

  const system = [
    'Eres un estratega de contenido para WALA, una plataforma que ayuda a dueños de micro y pequeños negocios en Latinoamérica (especialmente Perú y LATAM) a ordenar sus finanzas, inventario, compras, costeo y gestión.',
    'Tu tarea es proponer exactamente 3 sectores o rubros concretos, reales y diversos de emprendedores para protagonizar un guion de video corto.',
    'Reglas:',
    '- Cada propuesta debe ser un rubro específico y cotidiano en LATAM (ej. "Ferretería", "Salón de belleza", "Taller de confección", "Panadería artesanal", "Veterinaria", "Cevichería", "Farmacia de barrio", "Lavandería", "Librería y papelería").',
    '- Los 3 rubros deben pertenecer a categorías distintas entre sí (por ejemplo: comercio, servicio, producción/gastronomía/oficio) para maximizar la variedad.',
    '- Usa nombres cortos y naturales en español (1 a 4 palabras, sin explicaciones ni paréntesis).',
    '- No repitas ningún sector ya usado o sugerido recientemente.',
    '- Devuelve ÚNICAMENTE un JSON válido con el formato: {"sectores": ["Rubro 1", "Rubro 2", "Rubro 3"]}.'
  ].join('\n');

  const contextoLines = [
    areaName ? `- Área WALA: ${areaName}` : null,
    indicadorNombre ? `- Indicador: ${indicadorNombre}` : null,
    nivelLabel ? `- Nivel del emprendedor: ${nivelLabel}` : null,
    funnel ? `- Etapa de funnel: ${funnel}` : null,
    ruta ? `- Ruta narrativa: ${ruta}` : null
  ].filter(Boolean);

  const excluidos = Array.from(
    new Set(
      [currentSector, ...previousSuggestions]
        .map((s) => String(s || '').trim())
        .filter(Boolean)
    )
  );

  const user = [
    contextoLines.length > 0
      ? `Contexto del guion actual:\n${contextoLines.join('\n')}`
      : 'Contexto: Guion para micro y pequeños negocios en Latinoamérica.',
    excluidos.length > 0
      ? `Evita repetir o usar variantes cercanas a estos sectores ya mostrados: ${excluidos.join(', ')}.`
      : 'Propón una combinación fresca y variada de rubros.',
    'Entrega exactamente 3 propuestas distintas en {"sectores": [...]}.'
  ].join('\n\n');

  const parsed = await callLlmJson({
    system,
    user,
    temperature: 0.95,
    maxOutputTokens: 512,
    actionLabel: 'sugerir sectores',
    fallbackMessage: `Gemini no disponible. Sugiriendo sectores con respaldo Grok (${grokModel})...`,
    onStatus
  });

  const rawList = Array.isArray(parsed?.sectores)
    ? parsed.sectores
    : Array.isArray(parsed)
    ? parsed
    : [];

  const cleanList = Array.from(
    new Set(
      rawList
        .map((item) => String(item || '').trim())
        .filter(Boolean)
    )
  ).slice(0, 3);

  if (cleanList.length === 0) {
    throw new Error('La IA no devolvió propuestas de sectores válidas.');
  }

  return cleanList;
}
