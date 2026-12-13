/**
 * Utilidades puras para guiones en modo Yap Rápido (V11-YAP).
 */

/**
 * Determina si un objeto de guion pertenece al modo Yap (V11-YAP).
 */
export function isYapScript(script) {
  return Boolean(script && (script.modo === 'yap' || script.version === 'V11-YAP'));
}

/**
 * Calcula si el puente de autoridad debe incluirse por defecto según voz y hook elegido.
 * Hook A (0) y Hook C (2) lo incluyen; Hook B / Escena (1) lo desactiva por defecto.
 */
export function getDefaultIncludePuente(script, hookIndex = 0) {
  if (!isYapScript(script)) return false;
  if (script?.metadatos?.voz !== 'Jose') return false;
  if (!(script?.puente_autoridad || '').trim()) return false;
  return hookIndex !== 1;
}

/**
 * Construye los bloques hablados aplicando el hook seleccionado y el puente opcional.
 */
export function composeYapBloques(script, selectedHookIndex = 0, includePuente = false) {
  if (!isYapScript(script) || !Array.isArray(script?.bloques) || script.bloques.length === 0) {
    return [];
  }

  const hookTexto = script.hooks?.[selectedHookIndex]?.texto || script.bloques[0]?.texto || '';
  const firstBlock = {
    ...script.bloques[0],
    texto: hookTexto
  };

  const result = [firstBlock];
  const puenteTexto = (script.puente_autoridad || '').trim();
  const hasPuente = includePuente && script?.metadatos?.voz === 'Jose' && Boolean(puenteTexto);

  if (hasPuente) {
    result.push({
      tiempo: '4-7s',
      etiqueta: 'Puente de autoridad',
      texto: puenteTexto,
      isPuente: true
    });
  }

  script.bloques.slice(1).forEach((bloque, idx) => {
    const shouldShift = hasPuente && idx === 0 && typeof bloque.tiempo === 'string' && bloque.tiempo.startsWith('4-');
    result.push({
      ...bloque,
      tiempo: shouldShift ? bloque.tiempo.replace(/^4-/, '7-') : bloque.tiempo
    });
  });

  return result;
}

/**
 * Compone el texto final del guion hablado en modo Yap con el hook y puente activos.
 */
export function composeYapGuion(script, selectedHookIndex = 0, includePuente = false) {
  if (!script) return '';

  if (!isYapScript(script) || !Array.isArray(script?.bloques) || script.bloques.length === 0) {
    return script.guion || '';
  }

  const bloques = composeYapBloques(script, selectedHookIndex, includePuente);
  return bloques
    .map((b) => (b.tiempo ? `[${b.tiempo}] ${b.texto}` : b.texto))
    .join('\n\n');
}

/**
 * Cuenta las palabras habladas limpiando marcas de tiempo como [0-4s].
 */
export function countSpokenWords(text) {
  if (!text || typeof text !== 'string') return 0;
  const cleaned = text
    .replace(/\[\s*\d+(?:\s*-\s*\d+)?\s*s\s*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(' ').filter(Boolean).length;
}

/**
 * Estima la duración en segundos asumiendo un ritmo hablado de ~2.4 palabras/seg.
 */
export function estimateDurationSeconds(wordCount, fallbackSec = 42) {
  if (!wordCount) return fallbackSec;
  return Math.max(1, Math.round(wordCount / 2.4));
}

/**
 * Formatea el caption SEO de un guion Yap listo para copiar y publicar.
 */
export function formatYapCaption(script) {
  const caption = script?.caption_seo;
  if (!caption) return '';

  const primeraLinea = typeof caption.primera_linea === 'string' ? caption.primera_linea.trim() : '';
  const cuerpoCierre = typeof caption.cuerpo_cierre === 'string' ? caption.cuerpo_cierre.trim() : '';

  const seenTags = new Set();
  const hashtags = Array.isArray(caption.hashtags)
    ? caption.hashtags
        .map((tag) => (typeof tag === 'string' ? tag.trim().replace(/\s+/g, '') : ''))
        .filter(Boolean)
        .map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
        .filter((tag) => tag.length > 1)
        .filter((tag) => {
          const key = tag.toLowerCase();
          if (seenTags.has(key)) return false;
          seenTags.add(key);
          return true;
        })
        .slice(0, 5)
    : [];

  return [primeraLinea, cuerpoCierre, hashtags.join(' ')]
    .filter(Boolean)
    .join('\n\n');
}
