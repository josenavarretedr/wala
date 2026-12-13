import React from 'react';
import { useConfiguratorStore } from '../../store/configuratorStore';
import { isYapScript } from '../../utils/yapHelpers';
import { ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function ValidationPanel() {
  const { generatedScript, validationResults } = useConfiguratorStore();

  if (!generatedScript || !validationResults) return null;

  const { isValid, errors, warnings } = validationResults;
  const isYap = isYapScript(generatedScript);

  return (
    <div className={`p-5 rounded-2xl border backdrop-blur-md transition-all duration-300 ${
      isValid 
        ? 'bg-emerald-50/50 border-emerald-250 dark:bg-emerald-950/15 dark:border-emerald-500/20' 
        : 'bg-rose-50/50 border-rose-250 dark:bg-rose-950/15 dark:border-rose-500/20'
    }`}>
      <div className="flex items-center gap-2.5 mb-3 border-b border-slate-200 dark:border-slate-800/40 pb-2.5">
        {isValid ? (
          <ShieldCheck className="text-emerald-600 dark:text-emerald-400" size={20} />
        ) : (
          <ShieldAlert className="text-rose-600 dark:text-rose-400" size={20} />
        )}
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
          {isYap
            ? 'Autenticación y Validación Yap V11'
            : 'Autenticación y Validación Metodológica V10'}
        </h3>
      </div>

      <div className="space-y-3">
        {/* Errores Duros (Bloqueantes) */}
        {errors.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 block">
              Errores Críticos (Guardado Bloqueado):
            </span>
            <div className="space-y-1">
              {errors.map((err, i) => (
                <div key={i} className="text-xs text-rose-800 flex items-start gap-1.5 bg-rose-100/50 p-2 rounded border border-rose-200 dark:bg-rose-500/5 dark:text-rose-200/90 dark:border-rose-500/10">
                  <span className="text-rose-500 font-bold mt-0.5">•</span>
                  <span>{err}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Advertencias Blandas */}
        {warnings.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block">
              Advertencias de Optimización (Recomendadas):
            </span>
            <div className="space-y-1">
              {warnings.map((warn, i) => (
                <div key={i} className="text-xs text-amber-800 flex items-start gap-1.5 bg-amber-100/50 p-2 rounded border border-amber-200 dark:bg-amber-500/5 dark:text-amber-200/90 dark:border-amber-500/10">
                  <AlertTriangle size={12} className="text-amber-600 dark:text-amber-400 mt-0.5 flex-shrink-0" />
                  <span>{warn}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Todo Válido */}
        {isValid && errors.length === 0 && (
          <div className="flex items-center gap-2 p-3 bg-emerald-100/60 rounded-xl border border-emerald-200 text-emerald-800 dark:bg-emerald-500/5 dark:border-emerald-500/10 dark:text-emerald-400">
            <CheckCircle2 size={16} className="flex-shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold">
              {isYap
                ? 'El Yap cumple con las reglas de oralidad, duración y separación de canales V11.'
                : 'El guión cumple con el 100% de las restricciones de la arquitectura V10 y metodología Hormozi.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
