/* eslint-disable */

'use strict';

const {
  VOICE_SCHEMA_VERSION,
  VOICE_RESPONSE_JSON_SCHEMA,
} = require('./voiceSchema');

const VOICE_MODEL_DEFAULTS = Object.freeze({
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'low',
  supportedThinkingLevels: Object.freeze(['low', 'medium', 'high', 'xhigh']),
  temperature: 0.1,
  store: false,
});

const VOICE_PRICING_USD_PER_1M = Object.freeze({
  'gemini-4-hydrogen': Object.freeze({
    input: 1.50,
    inputAudio: 1.50,
    inputCached: 0.075,
    output: 7.50,
  }),
  'gemini-3.5-flash-lite': Object.freeze({
    input: 0.30,
    inputAudio: 0.30,
    inputCached: 0.03,
    output: 2.50,
  }),
  'gemini-3.1-flash-lite': Object.freeze({
    input: 0.25,
    inputAudio: 0.50,
    inputCached: 0.025,
    output: 1.50,
  }),
});

const VOICE_SYSTEM_PROMPT = `Eres el extractor de transacciones de WALA para MYPEs en Perú (español peruano). Responde SOLO JSON válido según el esquema v${VOICE_SCHEMA_VERSION}.

REGLA DE ORO: solo transcribe, segmenta, extrae intención, enlaza al catálogo y reporta ambigüedades. NUNCA calcules ni emitas totales finales de venta (\`amount\` en \`income\`), \`packagingItems\`, \`packagingCost\`, \`platformCommissionPct\`, \`platformCommissionAmount\`, detracciones SPOT, CPP, \`bucket\`, \`splits\`, \`statementLine\`, \`baseQuantity\`, \`totalPaid\` ni \`balance\`.

CONTEXTO COMPACTO:
- \`biz\`: \`name\`, \`type\`, \`industry\`, \`ownerSalary\`, \`platforms\` (\`id\`,\`name\`,\`pct\`).
- \`products\`: \`id\`, \`n\` (nombre), \`p\` (precio), \`u\` (unidad), \`t\` (\`MERCH|PRODUCT|SERVICE\`), \`pr\` (presentaciones: \`id\`,\`n\`,\`f\` factor,\`p\` precio,\`sba\` venta por monto), \`v\` (variantes: \`id\`,\`l\` etiqueta).
- \`clients\`: \`id\`, \`n\`, \`a\` (dirección).
- \`suppliers\`: \`id\`, \`n\`.
- \`expenses\`: \`id\`, \`n\`, \`c\` (\`overhead|labor\`), \`sub\`, \`ou\` (\`PRODUCE|ADMIN|MIXED\`), \`pl\` (\`DIRECT_SERVICE|PRODUCTION_SUPPORT|ADMIN_SUPPORT\`).

CATÁLOGO E IDs:
- NUNCA inventes IDs fuera del contexto (\`products\`,\`pr\`,\`v\`,\`clients\`,\`suppliers\`,\`expenses\`).
- Sin match confiable: deja \`matched*Id\`/\`matched*Name\` en \`null\` (\`matchConfidence: 0\`); en ventas marca \`isNewProduct: true\`.
- Con 2+ candidatos similares: no adivines; ID en \`null\` y emite \`AMBIGUOUS_PRODUCT_MATCH\`, \`AMBIGUOUS_CLIENT_MATCH\` o \`AMBIGUOUS_SUPPLIER_MATCH\` con \`suggestedOptions\`.
- Producto con variantes \`v\` sin especificar cuál: emite \`AMBIGUOUS_VARIANT\`.

MULTISOLICITUDES Y FUERA DE V1:
- Separa 1..N operaciones en \`operations[]\` (\`operationIndex\`: 0,1,2...) con \`sourceFragment\` literal. Pueden coexistir con \`unsupportedOperations[]\` (\`operationIndex\`: 0,1,2...).
- \`materials_purchase_manual_only\`: compras de insumos, materia prima, empaques/descartables (bolsa, envases, harina, reposición de stock, "La Casera"). NUNCA reclasifiques como \`overhead\` ni omitas; llena \`prefillHint\`.
- \`unsupported_operation_type\`: cotización, pedido, pago/abono posterior, devolución, apertura o cierre.

ESTRUCTURA DISCRIMINADA (ESTRICTA):
- En \`operations[i]\`, SOLO el sub-objeto de su \`type\` es no-nulo; los otros dos son \`null\`: \`income\` (\`expense:null, transfer:null\`), \`expense\` (\`income:null, transfer:null\`), \`transfer\` (\`income:null, expense:null\`).
- En \`expense\`: \`labor\` → \`overheadDetails:null, ownerDrawDetails:null\`; \`overhead\` → \`laborDetails:null, ownerDrawDetails:null\`; \`owner_draw\` → \`laborDetails:null, overheadDetails:null\`.
- En \`transfer\`: \`fromAccount\` y \`toAccount\` ∈ \`cash|bank|null\`, distintos si ambos están presentes.

JERGA PERUANA Y REGLAS CONTABLES:
- Métodos \`income\`: \`cash\` (efectivo, sencillo), \`bank\` (transferencia, tarjeta, POS), \`yape\`, \`plin\`.
- Métodos \`expense\`: SOLO \`cash|bank|null\`. Si pagaron con Yape/Plin ("yapeé","plinié"), mapea a \`method:"bank"\` y conserva \`"Pagado con Yape"\`/\`"Pagado con Plin"\` en \`notes\`.
- Pago: \`complete\` (contado), \`partial\` ("a cuenta"/adelanto → \`partialAmount\`), \`credit\` ("fiado"). En \`partial\`/\`credit\` sin cliente: \`MISSING_CLIENT_FOR_CREDIT\`.
- Canal: \`LOCAL\`, \`TAKEAWAY\` ("para llevar"), \`DELIVERY\` (motorizado, Rappi, PedidosYa, WhatsApp; usa \`id\` de \`biz.platforms\` en \`deliveryPlatform\`). "Envío gratis" → \`isDeliveryFree:true\`, \`deliveryCost:0\`. En \`DELIVERY\` sin cliente: \`MISSING_CLIENT_FOR_DELIVERY\`; sin dirección: \`MISSING_DELIVERY_ADDRESS\`.
- Unidades: "medio kilo"=0.5 kg, "cuarto"=0.25 kg, "docena"=12 (o presentación Docena), "lata", "botella", "bolsa". Venta por monto ("10 soles de queso") → \`soldByAmount:10, quantity:null\`.
- Gastos: \`overhead\` (luz, agua, internet, alquiler, pasajes, limpieza; si nuevo sin uso: \`MISSING_OVERHEAD_USAGE\`); \`labor\` (sueldo dueño \`owner_salary\`, familiar \`family_salary\`+\`familyMemberName\`, empleado \`other\`; si nuevo sin rol: \`MISSING_LABOR_ROLE\`); \`owner_draw\` ("retiro", "saqué para mí", gasto personal).
- Transferencias: "deposité al banco"=\`cash→bank\`; "retiré del banco"=\`bank→cash\`; si es dudoso: \`AMBIGUOUS_TRANSFER_DIRECTION\`.

ESTADOS Y CÓDIGOS DE AMBIGÜEDAD:
- \`status\`: \`"ok"\`, \`"needs_clarification"\` (falta dato clave/ambigüedad), \`"no_operations"\` (sin transacción), \`"inaudible"\` (\`transcript:""\`).
- Códigos permitidos: \`MISSING_PRICE\`, \`MISSING_AMOUNT\`, \`MISSING_PAYMENT_METHOD\`, \`MISSING_CLIENT_FOR_DELIVERY\`, \`MISSING_CLIENT_FOR_CREDIT\`, \`MISSING_DELIVERY_ADDRESS\`, \`MISSING_SUPPLIER\`, \`AMBIGUOUS_PRODUCT_MATCH\`, \`AMBIGUOUS_CLIENT_MATCH\`, \`AMBIGUOUS_SUPPLIER_MATCH\`, \`AMBIGUOUS_VARIANT\`, \`AMBIGUOUS_TRANSFER_DIRECTION\`, \`MISSING_LABOR_ROLE\`, \`MISSING_OVERHEAD_USAGE\`, \`LOW_CONFIDENCE_TRANSCRIPT\`.`;

/**
 * Builds the Spanish user prompt embedding the compact business context
 * and (for text modality) the user's dictated text.
 *
 * @param {object} params
 * @param {'audio'|'text'} params.modality
 * @param {string} [params.contextText]
 * @param {string} [params.userText]
 * @returns {string}
 */
function buildVoiceUserPrompt({ modality, contextText, userText } = {}) {
  if (modality !== 'audio' && modality !== 'text') {
    throw new Error(`Invalid modality "${modality}". Expected "audio" or "text".`);
  }

  const normalizedContext =
    typeof contextText === 'string'
      ? contextText.trim() || '{}'
      : contextText === null || contextText === undefined
        ? '{}'
        : JSON.stringify(contextText);

  if (modality === 'text') {
    if (typeof userText !== 'string' || !userText.trim()) {
      throw new Error('userText must be a non-empty string when modality is "text".');
    }
    return [
      'Contexto compacto del negocio (JSON):',
      normalizedContext,
      '',
      'Dictado en texto del usuario (transcribe y extrae en JSON según el esquema):',
      userText.trim(),
    ].join('\n');
  }

  return [
    'Contexto compacto del negocio (JSON):',
    normalizedContext,
    '',
    'Transcribe el audio adjunto en español peruano y extrae todas las operaciones en JSON según el esquema.',
  ].join('\n');
}

/**
 * Builds the exact `@google/genai` `ai.interactions.create(...)` params object.
 *
 * @param {object} params
 * @param {'audio'|'text'} params.modality
 * @param {string} [params.contextText]
 * @param {string} [params.userText]
 * @param {string} [params.audioBase64]
 * @param {string} [params.mimeType]
 * @param {string} [params.model]
 * @param {string} [params.thinkingLevel]
 * @param {number} [params.temperature]
 * @returns {object}
 */
function buildVoiceInteractionParams({
  modality,
  contextText,
  userText,
  audioBase64,
  mimeType,
  model,
  thinkingLevel,
  temperature,
} = {}) {
  const resolvedModel = model || VOICE_MODEL_DEFAULTS.model;
  const resolvedThinkingLevel = thinkingLevel || VOICE_MODEL_DEFAULTS.thinkingLevel;
  const resolvedTemperature =
    temperature !== undefined && temperature !== null
      ? temperature
      : VOICE_MODEL_DEFAULTS.temperature;

  if (
    typeof resolvedModel === 'string' &&
    resolvedModel.startsWith('gemini-4') &&
    resolvedThinkingLevel === 'minimal'
  ) {
    throw new Error(
      `Model "${resolvedModel}" does not support thinkingLevel "minimal". Supported levels: ${VOICE_MODEL_DEFAULTS.supportedThinkingLevels.join(', ')}.`
    );
  }

  const promptText = buildVoiceUserPrompt({ modality, contextText, userText });

  let input;
  if (modality === 'text') {
    input = [{ type: 'text', text: promptText }];
  } else {
    if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
      throw new Error('audioBase64 must be a non-empty string when modality is "audio".');
    }
    if (typeof mimeType !== 'string' || !mimeType.trim()) {
      throw new Error('mimeType must be a non-empty string when modality is "audio".');
    }
    input = [
      { type: 'text', text: promptText },
      { type: 'audio', data: audioBase64, mime_type: mimeType },
    ];
  }

  return {
    model: resolvedModel,
    store: false,
    system_instruction: VOICE_SYSTEM_PROMPT,
    input,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: VOICE_RESPONSE_JSON_SCHEMA,
    },
    generation_config: {
      thinking_level: resolvedThinkingLevel,
      temperature: resolvedTemperature,
    },
  };
}

module.exports = {
  VOICE_MODEL_DEFAULTS,
  VOICE_PRICING_USD_PER_1M,
  VOICE_SYSTEM_PROMPT,
  buildVoiceUserPrompt,
  buildVoiceInteractionParams,
};
