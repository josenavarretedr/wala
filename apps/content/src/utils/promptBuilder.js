import { getPromptMaestro, getRutasMaestras, getPromptYap, getAllBancos } from '../services/fileParser';
import { HORMOZI_REQUERIDO, RUTAS_ANGULO_YAP } from './compatibilityRules';

const YAP_CTA_RULES = {
  'Jose:TOFU': {
    wordBudget: '85 a 115 palabras totales en el guion hablado (40–45 segundos reales)',
    ctaTipo: 'pregunta_diagnostica',
    mencionaDiagnostico: false,
    puenteRule: 'Incluye `puente_autoridad` (1 línea de 10–14 palabras, sin "Hola") respetando estrictamente la Regla de Espejo Temático sobre el indicador seleccionado.',
    ctaRule: 'Micro-acción simple ejecutable esta semana (SIN mencionar WALA como anuncio) + 1 pregunta diagnóstica corta para generar comentarios. PROHIBIDO pedir descargar WALA gratis, mencionar el diagnóstico gratuito, garantía, urgencia o precio.'
  },
  'Jose:MOFU-A': {
    wordBudget: '110 a 140 palabras totales en el guion hablado (48–58 segundos reales)',
    ctaTipo: 'diagnostico_gratuito',
    mencionaDiagnostico: true,
    puenteRule: 'Incluye `puente_autoridad` (1 línea de 10–14 palabras, sin "Hola") respetando la Regla de Espejo Temático sobre el indicador.',
    ctaRule: 'Incluye 1 frase clara de costo de inacción + CTA natural al diagnóstico gratuito de 30 minutos (revisamos las 7 áreas, sin compromiso, cupos limitados este mes, enlace en el perfil). NO menciones WALA Pro ni precio.'
  },
  'Jose:BOFU': {
    wordBudget: '110 a 140 palabras totales en el guion hablado (48–58 segundos reales)',
    ctaTipo: 'diagnostico_gratuito',
    mencionaDiagnostico: true,
    puenteRule: 'Incluye `puente_autoridad` (1 línea de 10–14 palabras, sin "Hola") respetando la Regla de Espejo Temático sobre el indicador.',
    ctaRule: 'Contraste breve (antes a ciegas vs. claridad en 7 áreas) + 1 frase de costo de inacción + CTA al diagnóstico gratuito de 30 minutos + garantía de claridad ("si en 2 meses no tienes más claridad sobre tu negocio que hoy, no te cobro") + cupos limitados. PROHIBIDO mencionar precio del programa.'
  },
  'WALA:TOFU': {
    wordBudget: '85 a 115 palabras totales en el guion hablado (40–45 segundos reales)',
    ctaTipo: 'freemium',
    mencionaDiagnostico: false,
    puenteRule: 'PROHIBIDO puente de autoridad personal: `puente_autoridad` debe ser exactamente "" (string vacío).',
    ctaRule: 'Muestra el alivio práctico resolviendo esa fricción en WALA en pocos segundos + 1 solo CTA limpio: "Hazlo gratis en WALA desde tu celular. El enlace está en el perfil." NO repitas dos cierres de WALA ni menciones diagnóstico, garantía, urgencia o precio.'
  },
  'WALA:MOFU-B': {
    wordBudget: '110 a 140 palabras totales en el guion hablado (48–58 segundos reales)',
    ctaTipo: 'wala_pro',
    mencionaDiagnostico: false,
    puenteRule: 'PROHIBIDO puente de autoridad personal: `puente_autoridad` debe ser exactamente "" (string vacío).',
    ctaRule: 'Contrasta anotar datos sueltos vs. ver el negocio claro en reportes/alertas de WALA Pro + CTA: "Prueba WALA Pro 7 días gratis y míralo en tu negocio. Enlace en el perfil, sin compromisos." PROHIBIDO mencionar precio.'
  }
};

function buildIndicatorContext({ selectedArea, bancoArea, selectedIndicador, indicador, nivelLabel, descripcionNivel, sector, accionesDelNivel, actionLimitInstruction }) {
  return `
## DATOS DEL INDICADOR SELECCIONADO

- **Área**: ${selectedArea} — ${bancoArea?.area || ''}
- **Indicador**: ${selectedIndicador} — ${indicador?.nombre || ''}
- **Nivel del emprendedor**: ${nivelLabel}
- **Descripción de este nivel**: ${descripcionNivel}
- **Sector del emprendedor**: ${sector}

### Acciones disponibles en este nivel (${actionLimitInstruction}):
${accionesDelNivel.map((a, i) => `${i + 1}. ${a.texto} (${a.frecuencia})`).join('\n')}
`;
}

function buildYapPrompt(config, data) {
  const { selectedFunnel, selectedRuta, selectedVoz, sector } = config;
  const anguloRuta = RUTAS_ANGULO_YAP[selectedRuta] || selectedRuta;
  const comboKey = `${selectedVoz}:${selectedFunnel}`;
  const combo = YAP_CTA_RULES[comboKey] || {
    wordBudget: selectedFunnel === 'TOFU'
      ? '85 a 115 palabras totales en el guion hablado (40–45 segundos reales)'
      : '110 a 140 palabras totales en el guion hablado (48–58 segundos reales)',
    ctaTipo: 'freemium',
    mencionaDiagnostico: selectedFunnel === 'MOFU-A' || selectedFunnel === 'BOFU',
    puenteRule: selectedVoz === 'WALA'
      ? '`puente_autoridad` debe ser "" (string vacío).'
      : 'Incluye `puente_autoridad` con Espejo Temático del indicador.',
    ctaRule: 'Sigue estrictamente la separación de voz y funnel definida en la sección 2 del sistema.'
  };

  const contextoMetodologico = buildIndicatorContext({
    ...data,
    sector,
    actionLimitInstruction: 'usa máximo 1 acción como base natural'
  });

  const instruccionYap = `
## CONTROL DE GENERACIÓN — MODO YAP V11

- **Etapa de funnel**: ${selectedFunnel}
- **Ruta maestra**: ${selectedRuta} (Ángulo: ${anguloRuta})
- **Voz narrativa**: ${selectedVoz}
- **Sector**: ${sector}
- **Presupuesto de palabras obligatorio**: ${combo.wordBudget}

### Reglas estrictas para ${selectedVoz} en ${selectedFunnel}:
- **Puente de autoridad**: ${combo.puenteRule}
- **CTA y cierre único**: ${combo.ctaRule}
- **Valores esperados en \`cta\`**: \`cta.tipo = "${combo.ctaTipo}"\`, \`cta.menciona_diagnostico = ${combo.mencionaDiagnostico}\`
- **Idioma**: Español neutral / peruano en tuteo. Prohibido el voseo argentino y frases de manual.
- **Precio**: Prohibido mencionar el precio del programa o suscripción en el guion.

Devuelve ÚNICAMENTE el objeto JSON válido definido en la sección 3 del sistema (sin markdown ni texto extra).
`;

  return {
    system: getPromptYap(),
    context: '',
    user: contextoMetodologico + instruccionYap
  };
}

export function buildPrompt(config) {
  const {
    scriptMode = 'yap',
    selectedArea, selectedIndicador, selectedNivel,
    selectedFunnel, selectedRuta, selectedVoz, sector
  } = config;

  const bancos = getAllBancos();
  const bancoArea = bancos[selectedArea];
  const indicador = bancoArea?.indicadores.find(i => i.id === selectedIndicador);
  const nivel = indicador?.niveles[selectedNivel];

  const accionesDelNivel = nivel?.acciones || [];
  const descripcionNivel = nivel?.descripcion || '';
  const nivelLabel = selectedNivel ? selectedNivel.replace('_', ' → ') : '';

  if (scriptMode === 'yap') {
    return buildYapPrompt(config, {
      selectedArea,
      bancoArea,
      selectedIndicador,
      indicador,
      nivelLabel,
      descripcionNivel,
      accionesDelNivel
    });
  }

  const hormozi = HORMOZI_REQUERIDO[selectedFunnel] || { over_delivery: false, costo_inaccion: false, garantia: false, urgencia: false };
  const ctaInstructionsMap = {
    'TOFU': 'freemium (WALA lo resuelve gratis. Acción concreta dentro de WALA. Link en mi perfil. Es gratis)',
    'MOFU-A': 'CTA principal: Diagnóstico gratuito + Urgencia. ' +
              'CTA secundario al final: WALA Pro como opción para quien no está listo para la llamada. ' +
              'El diagnóstico siempre va primero. WALA Pro nunca va antes del diagnóstico.',
    'MOFU-B': 'wala_pro (WALA Pro 7 días gratis. Link en mi perfil. Sin compromisos. Diagnóstico gratuito como segunda opción)',
    'BOFU': 'diagnostico_gratuito + garantia + urgencia'
  };
  const ctaInstruccion = ctaInstructionsMap[selectedFunnel] || '';

  const overDeliveryInstruction = hormozi.over_delivery ? `
### INSTRUCCIÓN DE OVER-DELIVERY:
El campo over_delivery.texto es la versión de referencia — 
la idea central, el dato o la revelación que debe impactar.

Dentro del campo guion, en el timestamp indicado, escribe 
una PARÁFRASIS de esa misma idea: misma revelación, 
lenguaje adaptado al flujo narrativo del guion para que 
suene natural en ese momento específico.

Reglas de la paráfrasis:
- Misma revelación o consecuencia central
- Mismo sector y elemento concreto (no generalizar)
- Puede cambiar la estructura de la frase
- No puede diluir el impacto ni hacerla más técnica
- No puede agregar información nueva que no esté en over_delivery.texto

El resultado: dos versiones del mismo golpe. 
Una para el JSON (referencia), una en el guion (producción).
` : '';

  const contextoMetodologico = buildIndicatorContext({
    selectedArea,
    bancoArea,
    selectedIndicador,
    indicador,
    nivelLabel,
    descripcionNivel,
    sector,
    accionesDelNivel,
    actionLimitInstruction: 'máximo usa 1-2 como referencia para el caso'
  });

  // Instrucción operativa específica para esta combinación
  const instruccionOperativa = `
## INSTRUCCIÓN DE GENERACIÓN

Genera un guion para:
- **Etapa de funnel**: ${selectedFunnel}
- **Ruta maestra**: ${selectedRuta}
- **Voz narrative**: ${selectedVoz}
- **Sector**: ${sector}

### Elementos obligatorios para ${selectedFunnel}:
- Over-delivery: ${hormozi.over_delivery ? 'OBLIGATORIO — regla de oro en el desarrollo. Revisa la instrucción específica abajo.' : 'No requerido'}
- Costo de inacción: ${hormozi.costo_inaccion ? 'OBLIGATORIO — bloque propio de costo' : 'No requerido'}
- Garantía: ${hormozi.garantia ? 'OBLIGATORIO — una frase al final del CTA ("Y si en 2 meses no tienes más claridad sobre tu negocio que hoy, no te cobro. Así de simple.")' : 'NO incluir'}
- Urgencia: ${hormozi.urgencia ? 'OBLIGATORIO — una frase ("Los cupos para este mes son limitados. Si esto resuena con lo que estás viviendo, escríbeme hoy."), después del CTA' : 'NO incluir'}

${overDeliveryInstruction}

### CTA para esta etapa:
${ctaInstruccion}

### Restricciones absolutas:
- NO mencionar precio del programa en el video en ningún momento
- NO mencionar diagnóstico en TOFU
${selectedFunnel === 'BOFU' ? '- Voz B (WALA) está prohibida en BOFU' : ''}
- El sector del emprendedor (${sector}) debe aparecer en el over-delivery

Devuelve el resultado ÚNICAMENTE en el formato JSON definido en la sección 17 del Prompt Maestro.
`;

  return {
    system: getPromptMaestro(),
    context: getRutasMaestras(),
    user: contextoMetodologico + instruccionOperativa
  };
}
