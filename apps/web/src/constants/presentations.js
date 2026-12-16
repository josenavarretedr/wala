/**
 * Constantes y utilidades del catálogo único de unidades, presentaciones y presets de empaque
 */

// Unidades que admiten venta/compra fraccionable (con decimales) en su unidad mínima
export const FRACTIONAL_UNITS = ['kg', 'lt', 'm'];

// Catálogo único de unidades mínimas de inventario
export const BASE_UNITS = [
  { value: 'uni', label: 'Unidad (uni)', shortLabel: 'Unidad', fractional: false },
  { value: 'kg', label: 'Kilogramo (kg)', shortLabel: 'Kg', fractional: true },
  { value: 'lt', label: 'Litro (lt)', shortLabel: 'Litros', fractional: true },
  { value: 'm', label: 'Metro (m)', shortLabel: 'Metros', fractional: true },
  { value: 'porcion', label: 'Porción / Uso', shortLabel: 'Porción', fractional: false },
];

export const SERVICE_UNIT = {
  value: 'service',
  label: 'Servicio',
  shortLabel: 'Servicio',
  fractional: false,
};

// Mapa extendido para compatibilidad con datos históricos en Firestore
const LEGACY_UNIT_LABELS = {
  uni: { label: 'Unidad (uni)', shortLabel: 'Unidad' },
  kg: { label: 'Kilogramo (kg)', shortLabel: 'Kg' },
  g: { label: 'Gramo (g)', shortLabel: 'Gramos' },
  lt: { label: 'Litro (lt)', shortLabel: 'Litros' },
  l: { label: 'Litro (lt)', shortLabel: 'Litros' },
  ml: { label: 'Mililitro (ml)', shortLabel: 'Mililitro' },
  m: { label: 'Metro (m)', shortLabel: 'Metros' },
  cm: { label: 'Centímetro (cm)', shortLabel: 'cm' },
  porcion: { label: 'Porción / Uso', shortLabel: 'Porción' },
  service: { label: 'Servicio', shortLabel: 'Servicio' },
  caja: { label: 'Caja', shortLabel: 'Caja' },
  paquete: { label: 'Paquete', shortLabel: 'Paquete' },
};

/**
 * Retorna las opciones de unidad mínima disponibles según el tipo de producto.
 * Si el producto tiene una unidad legacy no estándar (ej. 'g', 'ml'), la conserva como opción visible.
 */
export const getAvailableUnitsForProductType = (productType = 'MERCH', currentUnit = null) => {
  if (productType === 'SERVICE') {
    return [SERVICE_UNIT];
  }

  const options = BASE_UNITS.map(({ value, label }) => ({ value, label }));
  if (currentUnit && currentUnit !== 'service' && !options.some((opt) => opt.value === currentUnit)) {
    const legacy = LEGACY_UNIT_LABELS[currentUnit];
    options.push({
      value: currentUnit,
      label: legacy ? `${legacy.label} (legacy)` : currentUnit,
    });
  }
  return options;
};

export const getUnitLabel = (unit) => {
  if (!unit) return 'Unidad (uni)';
  return LEGACY_UNIT_LABELS[unit]?.label || unit;
};

export const getUnitShortLabel = (unit) => {
  if (!unit) return 'Unidad';
  return LEGACY_UNIT_LABELS[unit]?.shortLabel || unit;
};

// Presets contextuales de compra comercial ("La Casera" / "El Mayorista") por unidad mínima
export const PURCHASE_PACKAGE_PRESETS = {
  uni: [
    { id: 'preset_pack', label: 'Paquete / Bolsa', name: 'Paquete', factor: null, placeholderFactor: 16 },
    { id: 'preset_docena', label: 'Docena (12 u.)', name: 'Docena', factor: 12 },
    { id: 'preset_caja24', label: 'Caja (24 u.)', name: 'Caja x24', factor: 24 },
    { id: 'preset_plancha30', label: 'Plancha (30 u.)', name: 'Plancha x30', factor: 30 },
    { id: 'preset_ciento', label: 'Ciento (100 u.)', name: 'Ciento', factor: 100 },
    { id: 'preset_custom', label: 'Otro empaque...', name: '', factor: null, placeholderFactor: 10 },
  ],
  kg: [
    { id: 'preset_bolsa250g', label: 'Bolsita 250 g (0.25 kg)', name: 'Bolsita 250g', factor: 0.25 },
    { id: 'preset_medio_kg', label: 'Medio kilo (0.5 kg)', name: 'Bolsa 500g', factor: 0.5 },
    { id: 'preset_bolsa5', label: 'Bolsa 5 kg', name: 'Bolsa 5kg', factor: 5 },
    { id: 'preset_saco25', label: 'Saco 25 kg', name: 'Saco 25kg', factor: 25 },
    { id: 'preset_saco50', label: 'Saco 50 kg', name: 'Saco 50kg', factor: 50 },
    { id: 'preset_custom', label: 'Otro peso...', name: '', factor: null, placeholderFactor: 10 },
  ],
  lt: [
    { id: 'preset_bot250ml', label: 'Botellita 250 ml (0.25 lt)', name: 'Botella 250ml', factor: 0.25 },
    { id: 'preset_bot500ml', label: 'Botella 500 ml (0.5 lt)', name: 'Botella 500ml', factor: 0.5 },
    { id: 'preset_galon', label: 'Galón (3.785 lt)', name: 'Galón', factor: 3.785 },
    { id: 'preset_bidon20', label: 'Bidón (20 lt)', name: 'Bidón 20L', factor: 20 },
    { id: 'preset_custom', label: 'Otro envase...', name: '', factor: null, placeholderFactor: 5 },
  ],
  m: [
    { id: 'preset_rollo10', label: 'Rollo 10 m', name: 'Rollo 10m', factor: 10 },
    { id: 'preset_rollo50', label: 'Rollo 50 m', name: 'Rollo 50m', factor: 50 },
    { id: 'preset_custom', label: 'Otro rollo / pieza...', name: '', factor: null, placeholderFactor: 20 },
  ],
  porcion: [
    { id: 'preset_frasco', label: 'Frasco / Envase rendidor', name: 'Frasco', factor: null, placeholderFactor: 40 },
    { id: 'preset_caja100', label: 'Caja descartable (100 usos)', name: 'Caja x100', factor: 100 },
    { id: 'preset_custom', label: 'Otro empaque...', name: '', factor: null, placeholderFactor: 20 },
  ],
};

export const getPurchasePresetsForUnit = (unit = 'uni') => {
  return PURCHASE_PACKAGE_PRESETS[unit] || PURCHASE_PACKAGE_PRESETS.uni;
};

// Estructura por defecto de una presentación
export const DEFAULT_PRESENTATION_USAGE = ['buy', 'sell'];

// Estructura de política de precios por defecto en negocio
export const DEFAULT_PRICING_POLICY = {
  minMarginPct: 20,
  belowFloorAction: 'warn', // 'warn' | 'require_manager' | 'block'
  allowBelowCost: false,
};
