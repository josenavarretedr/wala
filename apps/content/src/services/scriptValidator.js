import { HORMOZI_REQUERIDO } from '../utils/compatibilityRules.js';
import { isYapScript, countSpokenWords, formatYapCaption } from '../utils/yapHelpers.js';

const VOSEO_REGEX = /\b(vos|tenés|sabés|podés|hacés|querés|venís|decís|usás|vendés|ganás|comprás|pagás|llevás|agendá|anotá|mirá|dejá|empezá)\b/gi;
const OFFER_TERM_REGEX = /\b(?:programa|asesor[íi]a|acompañamiento|plan\s+pro|mensualidad|(?:precio|costo|inversi[oó]n)\s+(?:del\s+)?(?:programa|acompañamiento|asesor[íi]a))\b/gi;
const MONEY_AMOUNT_REGEX = /(?:(?:s\/\.?|usd|\$)\s*\d[\d.,]*|\b\d[\d.,]*\s*(?:soles|d[oó]lares|usd)\b)/gi;
const SAFE_OFFER_EXCLUSION_REGEX = /\b(?:gratis|gratuito|7\s*d[íi]as\s+gratis|30\s*minutos|2\s*meses)\b/i;
const GENERIC_FILLER_HASHTAGS = new Set(['#fyp', '#parati', '#viral', '#gestion', '#gestión', '#consultor']);

const MANUAL_PHRASES = [
  'regla de oro',
  'en conclusión',
  'en conclusion',
  'hola emprendedores',
  'el problema radica en',
  'hoy te voy a enseñar',
  'por lo tanto'
];

function hasContextualProgramPrice(guion) {
  if (!guion) return false;
  const offerMatches = [...guion.matchAll(OFFER_TERM_REGEX)];
  const moneyMatches = [...guion.matchAll(MONEY_AMOUNT_REGEX)];

  if (offerMatches.length === 0 || moneyMatches.length === 0) return false;

  for (const offer of offerMatches) {
    const offerStart = offer.index;
    const offerEnd = offerStart + offer[0].length;

    for (const money of moneyMatches) {
      const moneyStart = money.index;
      const moneyEnd = moneyStart + money[0].length;

      const gap = offerStart <= moneyStart
        ? moneyStart - offerEnd
        : offerStart - moneyEnd;

      if (gap <= 40) {
        const windowStart = Math.max(0, Math.min(offerStart, moneyStart) - 20);
        const windowEnd = Math.min(guion.length, Math.max(offerEnd, moneyEnd) + 20);
        const localWindow = guion.slice(windowStart, windowEnd);

        if (!SAFE_OFFER_EXCLUSION_REGEX.test(localWindow)) {
          return true;
        }
      }
    }
  }

  return false;
}

function validateYapScript(scriptJson, config) {
  const { selectedFunnel, selectedVoz } = config;
  const errors = [];
  const warnings = [];
  const guion = scriptJson?.guion || '';
  const guionLower = guion.toLowerCase();
  const effectiveVoz = scriptJson?.metadatos?.voz || selectedVoz;

  // Errores críticos (bloquean Guardado)
  if (!guion.trim()) {
    errors.push('Falta el texto del guion hablado.');
  }

  if (!Array.isArray(scriptJson?.bloques) || scriptJson.bloques.length === 0) {
    errors.push('Faltan los bloques estructurados del guion Yap.');
  }

  if (!Array.isArray(scriptJson?.hooks) || scriptJson.hooks.length < 3) {
    errors.push('Se requieren al menos 3 opciones de hook (Paradoja, Escena, Espejo).');
  }

  if (selectedFunnel === 'BOFU' && effectiveVoz === 'WALA') {
    errors.push('Voz B (WALA) está prohibida en BOFU.');
  }

  if (selectedFunnel === 'MOFU-B' && effectiveVoz === 'Jose') {
    errors.push('Voz A (José) está prohibida en MOFU-B (exclusivo de WALA).');
  }

  if (hasContextualProgramPrice(guion)) {
    errors.push('Se detectó una posible mención de precio del programa o servicio (prohibido en el video).');
  }

  if (selectedFunnel === 'TOFU') {
    if (scriptJson?.cta?.menciona_diagnostico === true || /diagn[oó]stico\s+gratuito/i.test(guion)) {
      errors.push('El diagnóstico gratuito no puede aparecer en TOFU.');
    }

    if (selectedVoz === 'Jose') {
      const hasWalaPitch =
        guionLower.includes('wala lo resuelve gratis') ||
        (guionLower.includes('wala') && (
          guionLower.includes('link de mi perfil') ||
          guionLower.includes('enlace en el perfil') ||
          guionLower.includes('enlace está en el perfil') ||
          guionLower.includes('gratis en wala') ||
          guionLower.includes('descarga wala')
        ));

      if (hasWalaPitch) {
        errors.push('En TOFU con Voz José no se debe promocionar la descarga de WALA (separación de canales).');
      }
    }
  }

  if (['MOFU-A', 'BOFU'].includes(selectedFunnel) && !/diagn[oó]stico/i.test(guion)) {
    errors.push('En MOFU-A y BOFU el guion debe mencionar el diagnóstico gratuito.');
  }

  if (selectedFunnel === 'BOFU' && !/no\s+te\s+cobro|no\s+pagas/i.test(guion)) {
    errors.push('En BOFU debe incluirse la garantía de claridad ("no te cobro").');
  }

  // Advertencias blandas (no bloquean Guardado)
  const voseoMatches = guion.match(VOSEO_REGEX);
  if (voseoMatches && voseoMatches.length > 0) {
    const uniqueVoseo = Array.from(new Set(voseoMatches.map((w) => w.toLowerCase())));
    warnings.push(`Posible voseo detectado (${uniqueVoseo.join(', ')}). Reemplazar por tuteo neutral.`);
  }

  const wordCount = countSpokenWords(guion);
  if (selectedFunnel === 'TOFU' && wordCount > 125) {
    warnings.push(`Un poco largo para yap de 45s (${wordCount} palabras); recorta 1-2 frases.`);
  } else if (['MOFU-A', 'MOFU-B', 'BOFU'].includes(selectedFunnel) && wordCount > 155) {
    warnings.push(`Un poco largo para yap ${selectedFunnel} (${wordCount} palabras); recorta 1-2 frases.`);
  }

  const foundManual = MANUAL_PHRASES.filter((phrase) => guionLower.includes(phrase));
  if (foundManual.length > 0) {
    warnings.push(`Frase(s) de manual detectadas (${foundManual.join(', ')}). Hacerlo más conversacional.`);
  }

  if (selectedVoz === 'WALA' && (scriptJson?.puente_autoridad || '').trim().length > 0) {
    warnings.push('En Voz WALA el campo puente_autoridad debería estar vacío.');
  }

  if (
    selectedVoz === 'Jose' &&
    (scriptJson?.puente_autoridad || '').trim().length > 0 &&
    !/\b(soy\s+jos[eé]|m[eé]todo\s+wala|consultor|asesor|fundador|construyo\s+wala)\b/i.test(scriptJson.puente_autoridad)
  ) {
    warnings.push('El puente de autoridad no presenta a José ni su credencial en 1.ª persona.');
  }

  // Advertencias blandas para caption_seo
  const captionSeo = scriptJson?.caption_seo;
  const primeraLinea = typeof captionSeo?.primera_linea === 'string' ? captionSeo.primera_linea.trim() : '';

  if (!captionSeo || primeraLinea === '') {
    warnings.push('No se generó caption SEO.');
  } else if (primeraLinea.length > 125) {
    warnings.push('La primera línea del caption supera 125 caracteres (puede cortarse antes de mostrar las keywords).');
  }

  if (Array.isArray(captionSeo?.hashtags)) {
    if (captionSeo.hashtags.length > 5) {
      warnings.push('El caption tiene más de 5 hashtags (se recortarán al copiar).');
    }

    const genericUsed = Array.from(new Set(
      captionSeo.hashtags
        .map((tag) => (typeof tag === 'string' ? tag.trim().replace(/\s+/g, '').toLowerCase() : ''))
        .filter(Boolean)
        .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
        .filter((tag) => GENERIC_FILLER_HASHTAGS.has(tag))
    ));

    if (genericUsed.length > 0) {
      warnings.push(`El caption incluye hashtags genéricos de relleno (${genericUsed.join(', ')}); conviene cambiarlos por términos específicos del sector o problema.`);
    }
  }

  if (selectedFunnel === 'TOFU' && selectedVoz === 'Jose') {
    const captionLower = formatYapCaption(scriptJson).toLowerCase();
    if (captionLower) {
      const hasCaptionDiagnostico = /diagn[oó]stico\s+gratuito/i.test(captionLower);
      const hasCaptionWalaPitch =
        captionLower.includes('wala gratis') ||
        captionLower.includes('descarga wala') ||
        captionLower.includes('gratis en wala') ||
        (captionLower.includes('wala') && (
          captionLower.includes('enlace en el perfil') ||
          captionLower.includes('link en el perfil') ||
          captionLower.includes('link de mi perfil') ||
          captionLower.includes('enlace está en el perfil')
        ));

      if (hasCaptionDiagnostico || hasCaptionWalaPitch) {
        warnings.push('En TOFU con Voz José, el caption no debe mencionar descarga/enlace de WALA ni diagnóstico gratuito (separación de canales).');
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}

export function validateScript(scriptJson, config) {
  if (config?.scriptMode === 'yap' || isYapScript(scriptJson)) {
    return validateYapScript(scriptJson, config);
  }

  const { selectedFunnel } = config;
  const reqs = HORMOZI_REQUERIDO[selectedFunnel] || { over_delivery: false, costo_inaccion: false, garantia: false, urgencia: false };
  const errors = [];
  const warnings = [];

  // Validaciones duras (bloquean guardado)
  if (reqs.over_delivery && !scriptJson.over_delivery?.presente) {
    errors.push('Over-delivery obligatorio no detectado en el guion');
  }

  if (scriptJson.over_delivery?.presente && scriptJson.over_delivery?.texto) {
    const guion = (scriptJson.guion || '').toLowerCase();
    
    // Toma las primeras palabras clave de la revelación central
    // (no el texto completo — el LLM parafrasea, eso es esperado)
    const overDeliveryTexto = scriptJson.over_delivery.texto.toLowerCase();
    
    // Extrae 3-4 palabras únicas y concretas del over-delivery
    // que sea improbable que aparezcan por casualidad
    const palabrasClave = overDeliveryTexto
      .replace(/[^a-záéíóúñü\s]/gi, '')
      .split(/\s+/)
      .filter(p => p.length > 5)  // ignora artículos y conectores
      .slice(0, 4);
    
    // El guion pasa si al menos 2 de esas palabras clave aparecen
    const coincidencias = palabrasClave.filter(p => guion.includes(p));
    
    if (coincidencias.length < 2) {
      errors.push(
        'El over-delivery no parece estar reflejado en el guion. ' +
        'Debe aparecer como paráfrasis en el desarrollo del video.'
      );
    }
    // Si hay 1 coincidencia, warning suave — no bloquea
    else if (coincidencias.length < 3) {
      warnings.push(
        'El over-delivery está presente pero con poca densidad ' +
        'en el guion. Verificar que la revelación tenga suficiente impacto.'
      );
    }
    // Si hay 3+ coincidencias → pasa sin comentarios
  }
  
  if (reqs.costo_inaccion && !scriptJson.costo_inaccion?.presente) {
    errors.push('Bloque de costo de inacción obligatorio no detectado');
  }
  
  if (reqs.garantia && !scriptJson.hormozi_elementos?.garantia_en_cta) {
    errors.push('Garantía de resultado obligatoria en BOFU no encontrada');
  }
  
  if (reqs.urgencia && !scriptJson.hormozi_elementos?.urgencia_en_cta) {
    errors.push('Urgencia auténtica obligatoria no encontrada');
  }
  
  if (selectedFunnel === 'BOFU' && scriptJson.metadatos?.voz === 'WALA') {
    errors.push('Voz B (WALA) está prohibida en BOFU');
  }
  
  if (selectedFunnel === 'TOFU' && scriptJson.hormozi_elementos?.diagnostico_gratuito_presente) {
    errors.push('El diagnóstico gratuito no puede aparecer en TOFU');
  }
  
  if (['MOFU-A', 'BOFU'].includes(selectedFunnel) && !scriptJson.cta?.menciona_diagnostico) {
    errors.push('El CTA de MOFU-A y BOFU debe mencionar el diagnóstico gratuito');
  }

  // Detecta si WALA Pro aparece antes del diagnóstico en MOFU-A
  if (selectedFunnel === 'MOFU-A') {
    const guionLower = (scriptJson.guion || '').toLowerCase();
    const posWalaPro = guionLower.indexOf('wala pro');
    const posDiagnostico = guionLower.indexOf('diagnóstico gratuito') !== -1
      ? guionLower.indexOf('diagnóstico gratuito')
      : guionLower.indexOf('diagnostico gratuito');
    if (posWalaPro !== -1 && posDiagnostico !== -1 && posWalaPro < posDiagnostico) {
      errors.push('En MOFU-A el diagnóstico gratuito debe aparecer antes que WALA Pro');
    }
  }

  // Advertencias (no bloquean pero se muestran)
  if (!scriptJson.resultado_identitario?.capa) {
    warnings.push('No se detectó capa identitaria (miedo/caos/tranquilidad) en el gancho');
  }
  
  if (!scriptJson.metadatos?.sector) {
    warnings.push('El sector del emprendedor no está en los metadatos');
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings
  };
}
