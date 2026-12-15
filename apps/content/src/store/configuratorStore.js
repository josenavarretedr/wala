import { create } from 'zustand';
import { getDefaultIncludePuente } from '../utils/yapHelpers.js';

export const useConfiguratorStore = create((set, get) => ({
  // Selecciones del usuario
  scriptMode: 'yap',        // 'yap' | 'v10'
  selectedArea: null,       // "1" (número como string)
  selectedIndicador: null,  // "1.1"
  selectedNivel: null,      // "0_1"
  selectedFunnel: null,     // "TOFU" | "MOFU-A" | "MOFU-B" | "BOFU"
  selectedRuta: null,       // "Revelacion" | "Contraste" | "Diagnostico" | "Activacion"
  selectedVoz: null,        // "Jose" | "WALA"
  sector: '',               // texto libre
  suggestedSectors: [],     // propuestas de sectores sugeridas por IA

  // Output generado y estado de selección Yap
  generatedScript: null,    // objeto JSON con guion y metadatos
  isGenerating: false,
  validationResults: null,
  selectedHookIndex: 0,
  includePuente: false,

  // Acciones
  setScriptMode: (mode) => set({
    scriptMode: mode,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setArea: (area) => set({
    selectedArea: area,
    selectedIndicador: null,  // reset en cascada
    selectedNivel: null,
    selectedFunnel: null,
    selectedRuta: null,
    selectedVoz: null,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setIndicador: (ind) => set({
    selectedIndicador: ind,
    selectedNivel: null,
    selectedFunnel: null,
    selectedRuta: null,
    selectedVoz: null,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setNivel: (nivel) => set({
    selectedNivel: nivel,
    selectedFunnel: null,
    selectedRuta: null,
    selectedVoz: null,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setFunnel: (funnel) => {
    // BOFU y MOFU-A requieren voz José; MOFU-B requiere voz WALA
    let defaultVoz = null;
    if (funnel === 'BOFU' || funnel === 'MOFU-A') {
      defaultVoz = 'Jose';
    } else if (funnel === 'MOFU-B') {
      defaultVoz = 'WALA';
    }

    set({
      selectedFunnel: funnel,
      selectedRuta: null,  // reset porque las rutas cambian por funnel
      selectedVoz: defaultVoz,
      generatedScript: null,
      validationResults: null,
      selectedHookIndex: 0,
      includePuente: false
    });
  },

  setRuta: (ruta) => set({
    selectedRuta: ruta,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setVoz: (voz) => set({
    selectedVoz: voz,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setSector: (s) => set({ sector: s }),
  setSuggestedSectors: (sectores) => set({
    suggestedSectors: Array.isArray(sectores) ? sectores : []
  }),

  setRandomSelection: ({ area, indicador, nivel }) => set({
    selectedArea: area,
    selectedIndicador: indicador,
    selectedNivel: nivel,
    generatedScript: null,
    validationResults: null,
    selectedHookIndex: 0,
    includePuente: false
  }),

  setGenerating: (v) => set({ isGenerating: v }),

  setGeneratedScript: (script) => set({
    generatedScript: script,
    selectedHookIndex: 0,
    includePuente: getDefaultIncludePuente(script, 0)
  }),

  setSelectedHookIndex: (index) => set((state) => ({
    selectedHookIndex: index,
    includePuente: getDefaultIncludePuente(state.generatedScript, index)
  })),

  setIncludePuente: (val) => set({ includePuente: Boolean(val) }),
  setValidation: (v) => set({ validationResults: v }),

  // Reseteo completo
  resetAll: () => set({
    scriptMode: 'yap',
    selectedArea: null,
    selectedIndicador: null,
    selectedNivel: null,
    selectedFunnel: null,
    selectedRuta: null,
    selectedVoz: null,
    sector: '',
    suggestedSectors: [],
    generatedScript: null,
    validationResults: null,
    isGenerating: false,
    selectedHookIndex: 0,
    includePuente: false
  }),

  // Verifica si el form está completo para habilitar el botón generar
  isReadyToGenerate: () => {
    const s = get();
    return !!(
      s.selectedArea && 
      s.selectedIndicador && 
      s.selectedNivel &&
      s.selectedFunnel && 
      s.selectedRuta && 
      s.selectedVoz && 
      s.sector && 
      s.sector.trim().length > 0
    );
  }
}));
