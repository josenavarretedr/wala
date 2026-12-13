import React, { useState, useEffect } from 'react';
import { useConfiguratorStore } from '../../store/configuratorStore';
import { useToastStore } from '../../store/toastStore';
import {
  isYapScript,
  composeYapBloques,
  composeYapGuion,
  countSpokenWords,
  estimateDurationSeconds,
  formatYapCaption
} from '../../utils/yapHelpers';
import { FileText, Quote, Sparkles, Zap, Copy, Check, Mic, ListChecks } from 'lucide-react';

const HOOK_LABELS = ['Hook A', 'Hook B', 'Hook C'];

export default function ScriptViewer() {
  const {
    generatedScript,
    isGenerating,
    scriptMode,
    selectedHookIndex,
    includePuente,
    setSelectedHookIndex,
    setIncludePuente
  } = useConfiguratorStore();
  const { addToast } = useToastStore();

  const [viewMode, setViewMode] = useState('hablado');
  const [copiedChuleta, setCopiedChuleta] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  useEffect(() => {
    setViewMode('hablado');
    setCopiedChuleta(false);
    setCopiedCaption(false);
  }, [generatedScript]);

  if (isGenerating) {
    const isYapLoading = scriptMode === 'yap';
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-white border border-slate-200 dark:bg-slate-900/60 dark:border-slate-800/80 rounded-2xl min-h-[450px] shadow-sm dark:shadow-xl transition-all duration-300">
        <div className="relative mb-6">
          <div className="h-16 w-16 rounded-full border-4 border-wala-600/20 border-t-wala-500 animate-spin"></div>
          <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-wala-600 dark:text-wala-400 animate-pulse" size={24} />
        </div>
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">
          {isYapLoading ? 'Redactando Yap Rápido (40–45s)...' : 'Redactando Guión V10 en Gemini...'}
        </h3>
        <p className="text-sm text-slate-400 dark:text-slate-500 max-w-sm mt-2 leading-relaxed">
          {isYapLoading
            ? 'Generando 3 hooks conversacionales, bloques causales y chuleta rápida para grabar sobre la marcha.'
            : 'Inyectando el Prompt Maestro V10, las metodologías de Hormozi y el contexto del sector. Esto tomará unos segundos.'}
        </p>
      </div>
    );
  }

  if (!generatedScript) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-white border border-dashed border-slate-200 dark:bg-slate-900/40 dark:border-slate-800 rounded-2xl min-h-[450px] text-slate-500 shadow-sm transition-all duration-300">
        <FileText size={48} className="mb-4 text-slate-300 dark:text-slate-700 animate-pulse" />
        <h3 className="text-base font-bold text-slate-500 dark:text-slate-400">Sin Guión Generado</h3>
        <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs mt-2 leading-relaxed">
          Configura todas las opciones del panel izquierdo y haz clic en generar para comenzar la magia.
        </p>
      </div>
    );
  }

  const s = generatedScript;

  if (isYapScript(s)) {
    const composedGuion = composeYapGuion(s, selectedHookIndex, includePuente);
    const bloques = composeYapBloques(s, selectedHookIndex, includePuente);
    const wordCount = countSpokenWords(composedGuion);
    const estimatedSec = estimateDurationSeconds(wordCount, s.metadatos?.duracion_estimada_seg || 42);
    const showPuente = s.metadatos?.voz === 'Jose' && Boolean((s.puente_autoridad || '').trim());
    const chuleta = Array.isArray(s.chuleta_rapida) ? s.chuleta_rapida : [];
    const formattedCaption = s.caption_seo ? formatYapCaption(s) : '';
    const seoFirstLine = (s.caption_seo?.primera_linea || '').trim();
    const seoFirstLineLen = seoFirstLine.length;
    const seoRest =
      seoFirstLine && formattedCaption.startsWith(seoFirstLine)
        ? formattedCaption.slice(seoFirstLine.length).replace(/^\n+/, '')
        : '';
    const seoKeywords = Array.isArray(s.caption_seo?.keywords)
      ? s.caption_seo.keywords.filter((k) => typeof k === 'string' && k.trim())
      : [];

    const handleCopyChuleta = () => {
      if (chuleta.length === 0) return;
      const text = chuleta.map((item, idx) => `${idx + 1}. ${item}`).join('\n');
      navigator.clipboard.writeText(text);
      setCopiedChuleta(true);
      addToast('Chuleta de 4 balas copiada al portapapeles', 'success');
      setTimeout(() => setCopiedChuleta(false), 2000);
    };

    const handleCopyCaption = () => {
      if (!formattedCaption) return;
      navigator.clipboard.writeText(formattedCaption);
      setCopiedCaption(true);
      addToast('Caption SEO copiado al portapapeles', 'success');
      setTimeout(() => setCopiedCaption(false), 2000);
    };

    return (
      <div className="bg-white border border-slate-200 dark:bg-slate-900/60 dark:border-slate-800/80 backdrop-blur-md rounded-2xl p-6 shadow-sm dark:shadow-xl space-y-5 transition-all duration-300">
        {/* Cabecera Yap */}
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-4">
          <div>
            <h2 className="text-base md:text-lg font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Zap className="text-amber-500" size={18} />
              Yap Rápido (40–45s)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {s.metadatos?.funnel || 'TOFU'} · {s.metadatos?.ruta || 'Ruta'} · Voz {s.metadatos?.voz || 'Jose'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-400 rounded-lg">
              ~{estimatedSec}s · {wordCount} palabras
            </span>
            <span className="text-[10px] font-bold px-2 py-1 bg-slate-100 border border-slate-200 text-wala-600 dark:bg-slate-950/80 dark:border-slate-800 dark:text-wala-400 uppercase tracking-widest rounded-lg">
              {s.version || 'V11-YAP'}
            </span>
          </div>
        </div>

        {/* Titular en Pantalla */}
        {s.titular_pantalla && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Titular en pantalla (0–3s):
            </span>
            <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:border-amber-500/25">
              {s.titular_pantalla}
            </span>
          </div>
        )}

        {/* Selector interactivo de 3 Hooks */}
        {Array.isArray(s.hooks) && s.hooks.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Elige el Hook de apertura (0–4s)
            </span>
            <div className="grid grid-cols-1 gap-2">
              {s.hooks.map((hook, idx) => {
                const isActive = selectedHookIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedHookIndex(idx)}
                    className={`text-left p-3 rounded-xl border transition-all duration-200 cursor-pointer ${
                      isActive
                        ? 'bg-emerald-50/80 border-wala-500 ring-2 ring-wala-500/20 dark:bg-slate-800/90 dark:border-wala-500'
                        : 'bg-slate-50/50 border-slate-200 hover:border-slate-300 dark:bg-slate-950/40 dark:border-slate-800/70 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        isActive ? 'text-wala-700 dark:text-wala-400' : 'text-slate-500 dark:text-slate-400'
                      }`}>
                        {HOOK_LABELS[idx] || `Hook ${idx + 1}`} · {hook.tipo}
                      </span>
                      {isActive && (
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-wala-600 text-white uppercase">
                          Activo
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                      "{hook.texto}"
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Puente de Autoridad opcional (solo Voz José) */}
        {showPuente && (
          <div className="bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800/80 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400">
                Puente de Autoridad (3s)
              </span>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePuente}
                  onChange={(e) => setIncludePuente(e.target.checked)}
                  className="rounded border-slate-300 text-wala-600 focus:ring-wala-500/30 cursor-pointer"
                />
                <span>Incluir puente de 3s al copiar</span>
              </label>
            </div>
            <p className={`text-xs italic leading-relaxed ${
              includePuente ? 'text-slate-700 dark:text-slate-200' : 'text-slate-400 dark:text-slate-500 line-through'
            }`}>
              "{s.puente_autoridad}"
            </p>
          </div>
        )}

        {/* Toggle de Lectura: Guion hablado vs Modo Chuleta */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200 dark:bg-slate-950/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewMode('hablado')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'hablado'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Mic size={13} />
                <span>Guion hablado</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('chuleta')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === 'chuleta'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <ListChecks size={13} />
                <span>🎯 Modo Chuleta — 4 balas</span>
              </button>
            </div>

            {viewMode === 'chuleta' && chuleta.length > 0 && (
              <button
                type="button"
                onClick={handleCopyChuleta}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedChuleta ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                <span>{copiedChuleta ? 'Chuleta copiada' : 'Copiar chuleta'}</span>
              </button>
            )}
          </div>

          {viewMode === 'hablado' ? (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {bloques.length > 0 ? (
                bloques.map((b, i) => (
                  <div
                    key={`${b.tiempo}-${i}`}
                    className={`p-3.5 rounded-xl border transition-all ${
                      b.isPuente
                        ? 'bg-amber-50/40 border-amber-200/80 dark:bg-amber-950/15 dark:border-amber-500/25'
                        : i === 0
                        ? 'bg-emerald-50/40 border-emerald-200/80 dark:bg-emerald-950/15 dark:border-emerald-500/25'
                        : 'bg-slate-50 border-slate-200 dark:bg-slate-950/70 dark:border-slate-800/80'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {b.tiempo}
                      </span>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400">
                        {b.etiqueta}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed select-text">
                      {b.texto}
                    </p>
                  </div>
                ))
              ) : (
                <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap dark:bg-slate-950/80 dark:border-slate-800 dark:text-slate-100">
                  {composedGuion || 'Guión vacío.'}
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              {chuleta.length > 0 ? (
                chuleta.map((bala, idx) => (
                  <div key={idx} className="flex items-start gap-3">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-wala-600 text-xs font-extrabold text-white mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="text-base font-bold text-slate-800 dark:text-slate-100 leading-snug select-text">
                      {bala}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 italic">No se generó chuleta rápida.</p>
              )}
            </div>
          )}
        </div>

        {/* Caption SEO listo para publicar */}
        {s.caption_seo && (
          <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200 space-y-3 dark:bg-slate-950/50 dark:border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400">
                  📣 Caption SEO listo para publicar
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                    seoFirstLineLen <= 125
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/25 dark:text-emerald-400'
                      : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/10 dark:border-amber-500/25 dark:text-amber-300'
                  }`}
                >
                  {seoFirstLineLen}/125 car. SEO
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyCaption}
                disabled={!formattedCaption}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:border-slate-700/80 dark:text-slate-200 dark:hover:bg-slate-800 transition-all cursor-pointer disabled:opacity-40"
              >
                {copiedCaption ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                <span>{copiedCaption ? 'Caption copiado' : 'Copiar caption'}</span>
              </button>
            </div>

            {formattedCaption ? (
              <div className="bg-white dark:bg-slate-900/70 rounded-lg p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-2 select-text">
                {seoFirstLine ? (
                  <>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-relaxed">
                      {seoFirstLine}
                    </p>
                    {seoRest && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                        {seoRest}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {formattedCaption}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No se generó contenido de caption.</p>
            )}

            {seoKeywords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mr-0.5">
                  Keywords:
                </span>
                {seoKeywords.map((kw, idx) => (
                  <span
                    key={`${kw}-${idx}`}
                    className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-800"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Bloque CTA */}
        {s.cta && (
          <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200 space-y-2 dark:bg-slate-950/40 dark:border-slate-800/50">
            <div className="flex justify-between items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400">
                📣 Call To Action (CTA): {s.cta.tipo}
              </span>
              {s.cta.menciona_diagnostico && (
                <span className="text-[9px] font-bold bg-wala-100 text-wala-700 px-2 py-0.5 rounded border border-wala-200 dark:bg-wala-500/10 dark:text-wala-400 dark:border-wala-500/20">
                  Menciona Diagnóstico Gratis
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              "{s.cta.texto || s.cta.texto_cta}"
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 dark:bg-slate-900/60 dark:border-slate-800/80 backdrop-blur-md rounded-2xl p-6 shadow-sm dark:shadow-xl space-y-6 transition-all duration-300">
      <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-200 dark:border-slate-800/80 pb-4">
        <div>
          <h2 className="text-base md:text-lg font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="text-wala-600 dark:text-wala-400" size={18} />
            Guión Completo (V10)
          </h2>
          <p className="text-xs text-slate-400 dark:text-slate-500">
            {s.metadatos?.etapa_funnel || 'TOFU'} · {s.metadatos?.ruta_maestra || 'Ruta'} · Voz {s.metadatos?.voz || 'A'} · {s.metadatos?.duracion_estimada || '40-60s'}
          </p>
        </div>
        <div className="text-[10px] font-bold px-2 py-0.5 bg-slate-100 border border-slate-200 text-wala-600 dark:bg-slate-950/80 dark:border-slate-800 dark:text-wala-400 uppercase tracking-widest rounded">
          {s.version || 'v10'}
        </div>
      </div>

      {/* Capa emocional */}
      {s.resultado_identitario && (
        <div className="bg-amber-50/50 border-l-4 border-amber-500/85 p-4 rounded-r-xl space-y-1 shadow-sm dark:bg-slate-950/60 dark:shadow-inner">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-500 flex items-center gap-1">
            <Quote size={10} /> Capa Identitaria: {s.resultado_identitario.capa}
          </span>
          <p className="text-sm font-semibold text-slate-800 italic leading-relaxed dark:text-slate-200">
            "{s.resultado_identitario.frase_ancla}"
          </p>
        </div>
      )}

      {/* Secciones de Contenido Hormozi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {s.over_delivery?.presente && (
          <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200 space-y-1 dark:bg-slate-950/40 dark:border-slate-800/50">
            <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400 block">
              ⭐ Over-Delivery ({s.over_delivery.tipo})
            </span>
            <p className="text-xs text-slate-650 leading-relaxed font-semibold dark:text-slate-350 dark:font-medium">
              {s.over_delivery.texto}
            </p>
          </div>
        )}

        {s.costo_inaccion?.presente && (
          <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200 space-y-1 dark:bg-slate-950/40 dark:border-slate-800/50">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-red-405 block">
              🛑 Costo de Inacción
            </span>
            <p className="text-xs text-slate-650 leading-relaxed font-semibold dark:text-slate-350 dark:font-medium">
              {s.costo_inaccion.texto}
            </p>
          </div>
        )}
      </div>

      {/* Texto principal del guión */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Estructura del Guión Completo</label>
        <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 font-sans text-slate-800 text-sm leading-relaxed whitespace-pre-wrap max-h-[380px] overflow-y-auto select-text selection:bg-wala-500/20 shadow-inner dark:bg-slate-950/80 dark:border-slate-850 dark:text-slate-100">
          {s.guion || 'Guión vacío.'}
        </div>
      </div>

      {/* Bloque CTA */}
      {s.cta && (
        <div className="bg-slate-50/60 p-4 rounded-xl border border-slate-200 space-y-2 dark:bg-slate-950/40 dark:border-slate-800/50">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-wala-600 dark:text-wala-400">
              📣 Call To Action (CTA): {s.cta.tipo}
            </span>
            {s.cta.menciona_diagnostico && (
              <span className="text-[9px] font-bold bg-wala-100 text-wala-700 px-2 py-0.5 rounded border border-wala-200 dark:bg-wala-500/10 dark:text-wala-400 dark:border-wala-500/20">
                Menciona Diagnóstico Gratis
              </span>
            )}
          </div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            "{s.cta.texto_cta}"
          </p>
        </div>
      )}
    </div>
  );
}
