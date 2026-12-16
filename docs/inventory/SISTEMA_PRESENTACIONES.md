# 📦 Sistema de Presentaciones, Venta a Granel, Costo Promedio y Descuentos

**Última actualización:** Diciembre 2026  
**Módulos vinculados:** Inventario (`ProductDetails`, `EditProductGeneralInfo`, `EditProductEconomicInfo`, `PresentationsEditor`, `ProductForm`), Compras (`AddStock`, `StepAddExpenseDetails`, `SearchProductForExpenseAsync`), Ventas (`StepAddIncomeDetails`), Detalles de Gastos (`ExpenseDetails`), Costeo y Reversión Atómica (`deleteSale`).

---

## 🎯 1. Visión General y Filosofía de Diseño

El sistema de **Presentaciones y Multi-Empaque** de Wala resuelve la dualidad entre **cómo se almacena físicamente la mercadería** y **cómo se comercializa** (mayorista, minorista, por bultos o a granel).

### La Regla de Diseño Central
Para mantener la integridad contable, el inventario y la compatibilidad con más de 20 módulos existentes:

| Dimensión | Unidad de Medida | Campos en Base de Datos |
| :--- | :--- | :--- |
| **Inventario Físico** (Stock, Kardex, Recetas, CPP) | **Unidad Mínima Indivisible (UMI)** | `product.stock`, `product.cost`, `stockLog.quantity`, `stockLog.quantityDeducted` |
| **Dinero en la Transacción** (Precio, Costo, Totales) | **Por Presentación Comercial** | `item.quantity`, `item.price` (neto), `item.cost`, `item.costStructure`, `material.cost` |
| **Puente y Auditoría** | Ambas | `conversionFactor`, `baseQuantity`, `baseUnitCost`, `presentationId`, `presentationName`, `listPrice` |

---

## 🏗️ 2. Modelo de Datos en Firestore

### 2.1 Producto (`businesses/{businessId}/products/{productId}`)

```javascript
{
  description: "ARROZ EXTRA SUPERIOR",
  unit: "kg",                         // UNIDAD BASE (la más pequeña en que se vende)
  stock: 162.5,                       // Stock físico en almacén (en kg)
  cost: 3.60,                         // Costo Promedio Ponderado (CPP) por kg
  price: 4.50,                        // Precio de la presentación base (x1 kg)
  trackStock: true,
  costMethod: "weighted_average",

  hasPresentations: true,
  presentations: [
    {
      id: "pres_base",
      name: "KILO",
      factor: 1,                      // 1 kg (admite decimales > 0, ej. 0.25, 0.5, 3.785)
      price: 4.50,                    // S/ 4.50 / kg (0 si es RAW_MATERIAL)
      minMarginPct: null,             // Hereda el margen del negocio
      usage: ["buy", "sell"],         // En RAW_MATERIAL suele ser ["buy"]
      isBase: true,
      isActive: true,
      allowSellByAmount: true         // Permite venta a granel por dinero ("S/ 5 de arroz")
    },
    {
      id: "pres_saco",
      name: "SACO X 50 KG",
      factor: 50,                     // 50 kg
      price: 200.00,                  // S/ 4.00 / kg (descuento por volumen)
      minMarginPct: 5,                // Margen mínimo mayorista (5%)
      usage: ["buy", "sell"],
      isBase: false,
      isActive: true,
      sku: "7751234567890"
    }
  ]
}
```

### 2.3 Catálogo Único de Unidades y Presets (`constants/presentations.js`)

Para evitar inconsistencias entre Compras, Creación y Edición de Inventario, todas las vistas consumen un catálogo centralizado:

| Exportación | Propósito |
| :--- | :--- |
| `BASE_UNITS` | Unidades mínimas oficiales: `uni` (Unidad), `kg` (Kilogramo), `lt` (Litro), `m` (Metro), `porcion` (Porción / Uso). |
| `FRACTIONAL_UNITS` | `['kg', 'lt', 'm']` — Unidades que admiten decimales en su presentación base (`factor === 1`). |
| `PURCHASE_PACKAGE_PRESETS` | Presets contextuales de compra comercial (*"La Casera"*) por unidad base: `Paquete`, `Docena (x12)`, `Caja (x24)`, `Plancha (x30)`, `Ciento (x100)`, `Bolsita 250 g (0.25 kg)`, `Medio kilo (0.5 kg)`, `Saco 25/50 kg`, `Botella 250/500 ml`, `Galón (3.785 lt)`, `Bidón (20 lt)`, `Frasco rendidor`. |
| `getAvailableUnitsForProductType(type, currentUnit?)` | Retorna opciones válidas por tipo (`SERVICE` → `service`; resto → `BASE_UNITS` + respaldo legacy si el producto ya traía `g`/`ml`/`cm`). |
| `getUnitLabel(unit)` / `getUnitShortLabel(unit)` | Etiquetas unificadas con soporte retrocompatible para códigos históricos (`l`, `g`, `ml`, `cm`, `caja`, `paquete`). |

### 2.2 Política de Precios del Negocio (`businesses/{businessId}/settings/config`)

```javascript
pricing: {
  minMarginPct: 20,              // Margen bruto mínimo objetivo
  belowFloorAction: "warn",      // 'warn' (aviso) | 'require_manager' (candado gerente) | 'block'
  allowBelowCost: false          // Bloquea ventas con precio inferior al costo
}
```

---

## 🧮 3. Lógica Matemática y Financiera (`presentationMath.js`)

Todas las operaciones críticas se encapsulan en funciones puras testeables (`src/utils/presentationMath.test.js`):

* **`normalizePresentationFactor(factor)`:** Normaliza factores positivos hasta 3 decimales (`0.25`, `0.5`, `3.785`, `16`, `50`), evitando truncar empaques menores a 1 unidad base.
* **`validateQuantity({ qty, presentation, unit })`:** Exige cantidades enteras para cualquier empaque cerrado (`factor !== 1`, sea `x16` o `0.25 kg`) y para unidades base no fraccionables (`uni`, `porcion`); permite decimales solo en `factor === 1` cuando la unidad está en `FRACTIONAL_UNITS`.
* **`describeStockInPresentations(baseStock, presentations, baseUnit)`:** Desglosa el stock físico en bultos mayores (`factor > 1`), ignorando presentaciones fraccionarias (`factor < 1`).

### 3.1 Costo Promedio Ponderado (CPP)
$$\text{Nuevo Costo} = \frac{(\text{Stock Actual} \times \text{Costo Actual}) + (\text{Cantidad Entrante UMI} \times \text{Costo Unitario Entrante})}{\text{Stock Actual} + \text{Cantidad Entrante UMI}}$$
* Si `Stock Actual <= 0` o el costo era nulo, se adopta directamente el costo entrante.
* Las devoluciones (`return`) y conteos de ajuste (`count`) no alteran el CPP.

### 3.2 Venta a Granel por Dinero ("S/ 5 de arroz")
$$\text{Cantidad} = \text{roundStock}\left(\frac{\text{Monto}}{\text{Precio Unitario}}\right)$$
$$\text{Precio Ajustado} = \frac{\text{Monto}}{\text{Cantidad}}$$
Garantiza que $\text{Cantidad} \times \text{Precio Ajustado}$ cuadre al centavo exacto con el dinero recibido.

### 3.3 Precio Piso y Evaluación de Margen
$$\text{Costo Presentación} = \text{Costo Base} \times \text{Factor}$$
$$\text{Precio Piso} = \frac{\text{Costo Presentación}}{1 - \frac{\text{Margen Mínimo}}{100}}$$

* **Verde (Saludable):** $\text{Precio} \ge \text{Precio Piso}$.
* **Ámbar (Bajo Piso):** $\text{Costo Presentación} \le \text{Precio} < \text{Precio Piso}$.
* **Rojo (Bajo Costo):** $\text{Precio} < \text{Costo Presentación}$.

---

## 🔄 4. Ciclo de Operaciones y UX

### 4.1 Compras Directas de Inventario (`AddStock.vue`, `StepAddStockQuantity.vue` & `AddStockFlow.js`)
1. El usuario selecciona la presentación comprada (ej: 2 Sacos x 50 kg a S/ 180 c/u).
2. Se muestra en vivo el equivalente base: $+100 \text{ kg}$ a $\text{S/ } 3.60/\text{kg}$.
3. El previsualizador calcula el nuevo CPP proyectado en vivo antes de confirmar.
4. **Sincronización Determinista, Cache & Toast UX:**
   - Al confirmar, `transactionStore.addTransaction({ awaitRemote: true })` espera la escritura atómica de inventario y transacción en Firestore mediante `useOptimisticSync`.
   - Se invalida el caché en memoria vía `useProductCache().removeFromCache(productId)` tanto al confirmar como al recargar `ProductDetails.vue`.
   - Se emite notificación visual inmediata con `useToast().success(...)` renderizada por `ToastNotification.vue`.
   - Al navegar a `ProductDetails.vue`, el stock y CPP actualizados se muestran al instante sin necesidad de recarga manual (F5).

### 4.2 Compras de Materiales desde Flujo de Egresos — Lógica "La Casera" (`StepAddExpenseDetails.vue`, `SearchProductForExpenseAsync.vue`, `StepAddExpensePreview.vue` & `ExpenseDetails.vue`)

Permite registrar compras tal como el emprendedor compra en el mercado (por paquete, caja, saco o unidad suelta), manteniendo la coherencia entre **Insumos (`RAW_MATERIAL`)** y **Mercadería (`MERCH`)**:

1. **Ítem nuevo (`oldOrNewProduct === 'new'`):**
   - **Botones visuales de tipo de producto:** En negocios con producción/servicios/mixtos (`capabilities.enableRawMaterials === true`) muestra 2 botones seleccionables (`Insumo / Materia Prima` por defecto y `Mercadería`); en negocios `RETAIL` muestra 1 único botón seleccionado (`Mercadería`).
   - **Unidad mínima en almacén:** `<select>` alimentado por `BASE_UNITS` (`uni`, `kg`, `lt`, `m`, `porcion`).
   - **Selector "¿Cómo lo compraste?":** Alterna entre compra por unidad suelta (`x1`) o en empaque (`Paquete`, `Docena`, `Caja`, `Saco`, `Bolsita 250g`, `Galón`, o personalizado con nombre y contenido en unidad mínima).
   - **Persistencia limpia (`inventoryStore.addMaterialItemsToInventoryForPurchase`):** Crea el producto en Firestore con `stock: 0`, `cost: 0`, `price: 0` (no copia el costo al precio de venta), `type` real (`RAW_MATERIAL` o `MERCH`) y la presentación comprada (`usage: ['buy']` para insumos, `['buy', 'sell']` para mercadería). Luego el `stockLog` de tipo `buy` suma `baseQuantity` una sola vez (evitando doble stock) y calcula el CPP inicial.
2. **Ítem existente (`oldOrNewProduct === 'old'`):**
   - `SearchProductForExpenseAsync.vue` extrae `type`, `hasPresentations` y `presentations`.
   - `StepAddExpenseDetails.vue` despliega las presentaciones con `usage` habilitado para compra (`buy`) más el botón **`+ Otro empaque`**.
   - Si se compra en un empaque nuevo no registrado todavía (`isNewPresentationOnTheFly: true`), al confirmar la transacción se guarda automáticamente en el array `presentations` del producto para compras futuras.
3. **Comprobación didáctica en vivo:** Muestra cuántas unidades mínimas ingresarán al almacén (`baseQuantity`), el costo unitario resultante (`baseUnitCost`) y la comprobación inversa (`cantidad × costo empaque = total`).
4. **Previsualización, Historial y Reversión:** `StepAddExpensePreview.vue`, `ExpenseDetails.vue` y `PaymentDetails.vue` muestran nombre de presentación, equivalencia (`conversionFactor !== 1`, incluyendo factores `< 1`) y costo base. Al eliminar el egreso (`deleteMaterialExpenseTransaction`), revierte exactamente `baseQuantity`.

### 4.3 Ventas (`StepAddIncomeDetails.vue`, `SearchProductAsync.vue` & `transactionStore.js`)
1. **Si el ítem es nuevo (`oldOrNewProduct === 'new'`):**
   - `SearchProductAsync.vue` inicializa `type: 'MERCH'`, `trackStock: true` y `unit: 'uni'`.
   - `StepAddIncomeDetails.vue` muestra botones seleccionables para elegir el tipo (**Mercadería** por defecto, **Producto Elaborado** si `capabilities.enableProduction` está activo, y **Servicio**), un `<select>` de unidad (`BASE_UNITS`) para `MERCH`/`PRODUCT` (con opción de controlar stock en `PRODUCT`), y fijación automática de `unit: 'service'` y `trackStock: false` para `SERVICE`.
   - `transactionStore.addTransaction()` envía `productType: item.type || 'MERCH'` (y ya no fuerza `'MERCH'`) para que `useInventory.createStockLog()` cree el producto con su `type`, `unit` y `trackStock` reales.
2. **Si el producto ya existe:** Al seleccionarlo, se despliegan sus presentaciones disponibles y el stock se desglosa amigablemente (ej: *"Quedan 3 Sacos + 12.5 kg"*).
3. **Precio Inalterable y Botón Sutil `"Dscto %"`:**
   - Para productos existentes del catálogo, el campo principal de **Precio (S/)** permanece en modo `readonly` con indicador visual de bloqueo (`🔒`), evitando ediciones accidentales por teclado.
   - Mediante el botón sutil **`Dscto %`**, el usuario despliega el panel de **Descuento de Línea / Precio Negociado**, pudiendo aplicar descuento por porcentaje (`%`), monto fijo (`S/`) o precio pactado directo.
   - Incluye acceso rápido para **Quitar** el descuento y restablecer al precio de lista oficial.
4. **Semáforo de Margen (`MarginGuard.vue`):** Audita en caliente si el precio resultante respeta el margen mínimo configurado.
5. Al agregar el ítem:
   - `quantity` guarda las unidades de presentación vendidas.
   - `baseQuantity` guarda las unidades base reales a descontar.
   - `quantityForStock` deduce en unidades base considerando disponibilidad física.
   - Las recetas de productos elaborados (`processCompositionStockLogs`) consumen insumos proporcionales a `baseQuantity`.

### 4.4 CRUD en Ficha y Edición de Producto (`ProductDetails.vue`, `EditProductGeneralInfo.vue`, `EditProductEconomicInfo.vue`, `PresentationsEditor.vue` & `ProductForm.vue`)
* **Lectura en Ficha (`ProductDetails.vue`, `ProductHeader.vue`, `ProductEconomicInfo.vue`):** `ProductDetails.vue` pasa `:product-data="product"` y `:product-id="product.uuid"` para mostrar el desglose de stock en empaques (`describeStockInPresentations`) y la lista de presentaciones. Para `RAW_MATERIAL` (o presentaciones `Solo compra`) muestra el **costo referencial del empaque** en lugar de PVP.
* **Información General (`EditProductGeneralInfo.vue`):** Etiqueta explícita *"Unidad mínima de control (Almacén)"* usando el catálogo unificado `getAvailableUnitsForProductType`, aviso inline si se cambia la unidad con stock > 0, sincronización automática de `pres_base` en `useInventory.updateProduct`, tarjeta resumen de empaques y enlace directo a *Información Económica*.
* **Editor Polimórfico (`EditProductEconomicInfo.vue`, `ProductForm.vue` & `PresentationsEditor.vue`):**
  - Recibe `:productType`. Si es `RAW_MATERIAL`, oculta PVP, margen mínimo y descuentos de volumen, etiquetando los empaques como `Solo compra` con su costo referencial.
  - Si es `MERCH` o `PRODUCT`, permite elegir uso por empaque (`Compra y venta`, `Solo compra`, `Solo venta`) y agregar desde presets rápidos (`addFromPreset`).
  - Admite factores decimales (`min="0.001"`, `step="any"`) y unicidad por nombre en `normalizePresentations`.
  - **Eliminación limpia:** Al borrar todos los empaques adicionales dejando solo la unidad mínima, guarda `hasPresentations: false` y `presentations: []`.

### 4.5 Reversión Atómica de Ventas (`deleteSale.js`)
* Al anular una venta o emitir nota de devolución (`refund`), la Cloud Function `deleteSale` restaura el inventario basándose en `quantityDeducted` (que ya está registrado en unidades base) o en el respaldo defensivo `matchedItem.baseQuantity`.

---

## 📋 5. Pendientes Registrados para Siguientes Iteraciones

| Código | Descripción |
| :--- | :--- |
| **TODO(D7)** | Descuento global sobre el total de la venta (prorrateo sobre `itemsTotal` y afectación de `dailySummaries`). |
| **P3** | Precisión de stock a 3 decimales en `roundStock` (`mathUtils.js`) si se requiere gramaje fino en almacén (actualmente `toBaseQuantity` conserva 3 decimales). |
| **P4** | Reporte de merma de fraccionamiento (diferencia entre compra por sacos y venta al menudeo). |
| **P5** | Combos y kits de productos mixtos (Bill of Materials comercial). |
| **P6** | Alineación de `CostsMaterials.vue` con `INFORME_TECNICO_METODOLOGICO_UX_COSTEO.md`: conversión automática `kg↔g` / `lt↔ml` en recetas, cálculo por tanda ($S_{\text{batch}}$) y prorrateo de flete en compras mayoristas. |

---

## 📝 Changelog

### [Diciembre 2026 - Flujo "La Casera", Coherencia RAW_MATERIAL/MERCH y CRUD Unificado]
- Centralizado catálogo único de unidades y presets comerciales en `src/constants/presentations.js`.
- Soportados factores de conversión decimales (`0.25`, `0.5`, `3.785`) en `presentationMath.js`, `useInventory.js` y `AddStockFlow.js`.
- Corregido bug de doble conteo de stock y contaminación de `price` con `cost` en `inventoryStore.addMaterialItemsToInventoryForPurchase` + `useInventory.createItem`.
- Implementado en `StepAddExpenseDetails.vue` selector visual `Insumo` vs `Mercadería` (polimórfico según `businessCapabilities`), modo empaque para productos nuevos y guardado automático de empaques nuevos al vuelo para productos existentes, con comprobación didáctica en vivo.
- Reparado renderizado de presentaciones en `ProductDetails.vue` (`ProductHeader.vue` y `ProductEconomicInfo.vue`) y adaptado `PresentationsEditor.vue` por `productType` y `usage`.
- Añadido selector visual de tipo (`Mercadería` por defecto, `Producto Elaborado` según `enableProduction` y `Servicio`) y selector de unidad para ítems nuevos en `StepAddIncomeDetails.vue`, respetando `item.type` al persistir en `transactionStore.js` y `useInventory.js`.
