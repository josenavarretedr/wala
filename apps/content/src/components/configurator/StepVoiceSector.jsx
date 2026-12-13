import React, { useMemo, useState } from 'react';
import { useConfiguratorStore } from '../../store/configuratorStore';
import { useLibraryStore } from '../../store/libraryStore';
import { useToastStore } from '../../store/toastStore';
import { getAllBancos } from '../../services/fileParser';
import { suggestSectors } from '../../services/llmService';
import { VOCES_POR_FUNNEL } from '../../utils/compatibilityRules';
import { User, ShieldAlert, Sparkles, Wand2, Loader2, Check } from 'lucide-react';

export default function StepVoiceSector() {
  const {
    selectedArea,
    selectedIndicador,
    selectedNivel,
    selectedFunnel,
    selectedRuta,
    selectedVoz,
    setVoz,
    sector,
    setSector,
    suggestedSectors,
    setSuggestedSectors
  } = useConfiguratorStore();
  const { scripts } = useLibraryStore();
  const { addToast } = useToastStore();

  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestError, setSuggestError] = useState(null);

  const bancos = useMemo(() => getAllBancos(), []);

  const vocesDisponibles = useMemo(() => {
    if (!selectedFunnel) return [];
    return VOCES_POR_FUNNEL[selectedFunnel] || [];
  }, [selectedFunnel]);

  const handleSuggestSectors = async () => {
    if (isSuggesting) return;

    setIsSuggesting(true);
    setSuggestError(null);

    try {
      const bancoArea = selectedArea ? bancos[selectedArea] : null;
      const indicador = bancoArea?.indicadores.find((i) => i.id === selectedIndicador);

      const propuestas = await suggestSectors(
        {
          areaName: bancoArea?.area || '',
          indicadorNombre: indicador?.nombre || '',
          nivelLabel: selectedNivel ? selectedNivel.replace('_', ' → ') : '',
          funnel: selectedFunnel || '',
          ruta: selectedRuta || '',
          currentSector: sector,
          previousSuggestions: suggestedSectors
        },
        {
          onStatus: (msg) => addToast(msg, 'warning', 5000)
        }
      );

      setSuggestedSectors(propuestas);
      addToast('3 propuestas de sectores listas para elegir.', 'success');
    } catch (err) {
      console.error(err);
      const msg = err?.message || 'No se pudieron sugerir sectores con IA.';
      setSuggestError(msg);
      addToast(msg, 'error');
    } finally {
      setIsSuggesting(false);
    }
  };

  if (!selectedFunnel) {
    return (
      <div className="bg-slate-50/50 border border-slate-200/80 dark:bg-slate-900/40 dark:border-slate-800/80 rounded-2xl p-5 shadow-sm opacity-60 transition-all duration-300">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-400 dark:text-slate-500">6</span>
          Voz y Sector del Emprendedor
        </h3>
        <p className="text-sm text-slate-400 dark:text-slate-500 mt-3 italic">Selecciona la etapa de funnel primero para configurar la voz y el sector.</p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 dark:bg-slate-900/60 dark:border-slate-800/80 backdrop-blur-md rounded-2xl p-5 shadow-sm dark:shadow-xl transition-all duration-300 space-y-5">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-wala-600 text-xs font-bold text-white">6</span>
        Voz y Sector del Emprendedor
      </h3>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Voz Narrativa */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">Voz Narrativa</label>
          <div className="flex gap-2">
            {['Jose', 'WALA'].map((voz) => {
              const esCompatible = vocesDisponibles.includes(voz);
              const isSelected = selectedVoz === voz;
              const count = scripts.filter((s) => s.config.voz === voz).length;

              return (
                <button
                  key={voz}
                  type="button"
                  disabled={!esCompatible}
                  onClick={() => esCompatible && setVoz(voz)}
                  className={`flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-xl border font-bold text-sm transition-all duration-300 cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/80 border-wala-500 text-wala-700 shadow-md ring-2 ring-wala-500/20 dark:bg-slate-800 dark:border-wala-500 dark:text-wala-400'
                      : esCompatible
                      ? 'bg-slate-50/40 border-slate-200/70 text-slate-700 hover:bg-slate-100/50 hover:border-slate-300 dark:bg-slate-950/40 dark:border-slate-800/50 dark:text-slate-300 dark:hover:bg-slate-800/40 dark:hover:border-slate-700/60'
                      : 'bg-slate-100/20 border-slate-200/45 text-slate-400 cursor-not-allowed opacity-40 dark:bg-slate-950/10 dark:border-slate-900/40 dark:text-slate-600'
                  }`}
                >
                  <User size={16} />
                  <span>{voz === 'Jose' ? 'José (Voz A)' : 'WALA (Voz B)'}</span>
                  {count > 0 && (
                    <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded-md bg-wala-500/10 dark:bg-wala-500/20 text-wala-600 dark:text-wala-400 border border-wala-500/10 dark:border-wala-500/25 flex items-center gap-0.5" title={`${count} guiones guardados`}>
                      📂 {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {selectedFunnel === 'BOFU' && (
            <p className="text-[10px] text-amber-600 dark:text-amber-500 italic flex items-center gap-1 mt-1">
              <ShieldAlert size={12} />
              BOFU requiere estrictamente la Voz de José (Principio #14).
            </p>
          )}
          {selectedFunnel === 'MOFU-A' && (
            <p className="text-[10px] text-amber-600 dark:text-amber-500 italic flex items-center gap-1 mt-1">
              <ShieldAlert size={12} />
              MOFU-A es exclusivo de José (Regla crítica V10).
            </p>
          )}
          {selectedFunnel === 'MOFU-B' && (
            <p className="text-[10px] text-amber-600 dark:text-amber-500 italic flex items-center gap-1 mt-1">
              <ShieldAlert size={12} />
              MOFU-B (WALA Pro) es exclusivo de WALA.
            </p>
          )}
        </div>

        {/* Sector Libre */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="sector-input" className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sector del Emprendedor
            </label>
            <button
              type="button"
              onClick={handleSuggestSectors}
              disabled={isSuggesting}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border border-wala-500/30 bg-wala-500/10 text-wala-700 hover:bg-wala-500/20 hover:border-wala-500/50 dark:bg-wala-500/15 dark:text-wala-400 dark:border-wala-500/30 dark:hover:bg-wala-500/25 transition-all duration-200 cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              title="Pedir a la IA 3 propuestas de sectores o rubros"
            >
              {isSuggesting ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
              <span>{isSuggesting ? 'Sugiriendo...' : 'Sugerir 3 con IA'}</span>
            </button>
          </div>
          <div className="relative">
            <input
              id="sector-input"
              type="text"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              placeholder="Ej: Repostería, Taller Mecánico, Bodega..."
              className="w-full bg-slate-50/50 border border-slate-200 rounded-xl pl-4 pr-16 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-450 focus:outline-none focus:border-wala-500 focus:ring-2 focus:ring-wala-500/20 transition-all duration-300 dark:bg-slate-950/60 dark:border-slate-800/80 dark:text-slate-100 dark:placeholder-slate-500"
            />
            {sector && (
              <span className="absolute right-3.5 top-3 text-[10px] font-bold text-wala-600 dark:text-wala-400 uppercase tracking-wider flex items-center gap-1">
                <Sparkles size={12} /> listo
              </span>
            )}
          </div>

          {isSuggesting && suggestedSectors.length === 0 && (
            <div className="flex flex-wrap gap-2 pt-1" aria-label="Cargando sugerencias de sectores">
              {[0, 1, 2].map((idx) => (
                <span
                  key={idx}
                  className="h-7 w-28 rounded-full bg-slate-200/70 dark:bg-slate-800/70 animate-pulse border border-slate-200 dark:border-slate-700/60"
                />
              ))}
            </div>
          )}

          {suggestedSectors.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {suggestedSectors.map((chip) => {
                const isChipSelected = sector.trim().toLowerCase() === chip.trim().toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    disabled={isSuggesting}
                    onClick={() => setSector(chip)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all duration-200 cursor-pointer inline-flex items-center gap-1.5 ${
                      isChipSelected
                        ? 'bg-emerald-50 border-wala-500 text-wala-700 ring-2 ring-wala-500/20 shadow-sm dark:bg-wala-500/20 dark:border-wala-500 dark:text-wala-300'
                        : 'bg-slate-100/70 border-slate-200 text-slate-700 hover:bg-slate-200/70 hover:border-slate-300 dark:bg-slate-900/80 dark:border-slate-700/80 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:border-wala-500/50'
                    } ${isSuggesting ? 'opacity-60' : ''}`}
                  >
                    {isChipSelected && <Check size={12} />}
                    <span>{chip}</span>
                  </button>
                );
              })}
            </div>
          )}

          {suggestError && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 leading-snug">
              {suggestError}
            </p>
          )}

          <p className="text-[10px] text-slate-450 dark:text-slate-500 leading-snug">
            Se inyectará en el over-delivery y costo de inacción para dar hiper-personalización sectorial al guion.
          </p>
        </div>
      </div>
    </div>
  );
}
