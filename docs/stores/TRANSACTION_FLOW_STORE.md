# `transactionFlowStore.js` — Documentación del Store de Flujo de Transacción

**Última actualización:** 2026-12-16
**Archivo:** `apps/web/src/stores/transaction/transactionFlowStore.js` (149 líneas)
**Store ID:** `transactionFlow`
**Tipo:** Pinia Store (Options API)
**Módulo:** Wizard de Creación de Transacciones
**Estado:** ✅ Activo

---

## Descripción General

El `useTransactionFlowStore` gestiona la navegación tipo wizard del flujo de creación de transacciones. Controla qué componente de paso renderizar en cada índice de `steps` y define dinámicamente los pasos según el tipo de transacción.

**Importante:** Este store **no** procesa inventario ni escribe en Firestore (ver comentario en `nextStep()` L63–65). Esa responsabilidad pertenece exclusivamente a `transactionStore.addTransaction()`.

---

## State (L28–37)

| Propiedad            | Tipo           | Valor inicial                                                                                                | Descripción                         |
| -------------------- | -------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------- |
| `currentStep`        | `Number`       | `0`                                                                                                          | Índice del paso actual (0-based)    |
| `steps`              | `Array<Object>` | `[{ label: 'Tipo de transacción', component: StepIncomeOrExpense }, { label: 'Cuenta', component: StepCashOrBank }]` | Lista de pasos `{ label, component }` |
| `transactionLoading` | `Boolean`      | `false`                                                                                                      | Indicador de carga                  |
| `transactionError`   | `String\|null` | `null`                                                                                                       | Último error                        |

> **Nota sobre estado inicial vs `resetFlow()`:** El estado inicial incluye `StepCashOrBank` en el índice 1 (usado por flujos independientes como `AddStock` o `RemoveStock`), mientras que `resetFlow()` y `defineDynamicSteps()` dejan únicamente `StepIncomeOrExpense` como paso 0 y **no** incluyen `StepCashOrBank` en los flujos dinámicos de `income`, `expense` o `transfer`.

---

## Getters (L38–54)

| Getter              | Retorna   | Implementación / Descripción                                                                 |
| ------------------- | --------- | -------------------------------------------------------------------------------------------- |
| `currentStepConfig` | `Object`  | `{ ...state.steps[state.currentStep], allSteps: state.steps }`                               |
| `isFirstStep`       | `Boolean` | `state.currentStep === 0`                                                                    |
| `isLastStep`        | `Boolean` | Si `currentStep === 0 && steps.length <= 1` retorna `false`; si no, `currentStep === steps.length - 1 && steps.length > 1` |

---

## Actions (L55–148)

### `async nextStep()` (L56–74)

Avanza `this.currentStep++` si `this.currentStep < this.steps.length - 1`. No ejecuta validaciones ni toca inventario.

### `prevStep()` (L75–77)

Retrocede `this.currentStep--` si `this.currentStep > 0`.

### `resetFlow()` (L78–84)

Resetea `this.currentStep = 0` y deja `this.steps = [{ label: 'Tipo de transacción', component: StepIncomeOrExpense }]`.

### `defineDynamicSteps(transactionType)` (L85–144)

Reemplaza `this.steps` comenzando con `StepIncomeOrExpense` y añade los pasos según `transactionType`:

| `transactionType` | Condición | Pasos resultantes (índice 0 → N) |
|---|---|---|
| `'income'` (general) | `industry !== 'cooperativa_agricola'` | `0: StepIncomeOrExpense` → `1: StepAddIncomeDetails` → `2: StepSalesChannel` → `3: StepPaymentMethod` → `4: StepAttachClient` → `5: StepAddIncomePreview` |
| `'income'` (cooperativa) | `industry === 'cooperativa_agricola'` | `0: StepIncomeOrExpense` → `1: StepAddIncomeDetails` → `2: StepPaymentMethod` → `3: StepAttachClient` → `4: StepAddIncomePreview` *(omite `StepSalesChannel`)* |
| `'expense'` | — | `0: StepIncomeOrExpense` → `1: StepExpenseType` → `2: StepAddExpenseDetails` → `3: StepPaymentMethodExpense` → `4: StepAttachSupplier` → `5: StepAddExpensePreview` |
| `'transfer'` | — | `0: StepIncomeOrExpense` → `1: StepTransferDetails` → `2: StepTransferPreview` |
| `'quote'` / `'order'` / otros | No ramificado | Queda únicamente `[StepIncomeOrExpense]` |

#### Efectos secundarios y particularidades de `defineDynamicSteps`

1. **Mutación de defaults en `'income'` (L102–106):** Al llamar `defineDynamicSteps('income')`, si `transactionStore.transactionToAdd?.value` existe, muta directamente:
   - `transactionToAdd.value.salesChannel = 'LOCAL'`
   - `transactionToAdd.value.paymentDecision = 'paid'`
   - `transactionToAdd.value.type = 'income'`
2. **Detección de industria (L98–99):** Evalúa `businessStore.business?.industry || userStore.currentBusiness?.industry === 'cooperativa_agricola'`.
3. **Ausencia de `StepCashOrBank`:** Ninguno de los flujos dinámicos (`income`, `expense`, `transfer`) incluye `StepCashOrBank`; la cuenta de pago se elige dentro de `StepPaymentMethod`, `StepPaymentMethodExpense` o `StepTransferDetails`.
4. **Ausencia de ramas `'quote'` y `'order'`:** Aunque `StepOrderPreview.vue` está importado (L15) y `StepAddQuotePreview.vue` y `StepSummary.vue` están comentados (L14, L16), `defineDynamicSteps` no define flujos separados para `'quote'` ni `'order'`. Para cobrar pedidos o cotizaciones existentes, `useOrders.js` y `useQuotes.js` llaman `defineDynamicSteps('income')` y posicionan `currentStep` en `StepPaymentMethod`.

### `insertPaymentSteps(decision)` (L145–147)

**Estado:** Deprecado (no-op). Solo imprime un `console.log` y no modifica `steps`. Sigue siendo invocado por `useOrders.js` (L246) por compatibilidad.

---

## Uso en Componentes y Composables

Verificado en código fuente:

- `apps/web/src/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue` — inicializa por query params (`?type=`, `?category=`, `?preset=`), llama `defineDynamicSteps(qType)` y posiciona `currentStep`.
- `apps/web/src/components/basicAccountingRecordsBook/NavigationBtnBARB.vue` — evalúa `flow.currentStepConfig`, `flow.isFirstStep`, `flow.isLastStep` y navega con `nextStep()` / `prevStep()` / `resetFlow()`.
- `apps/web/src/components/transactionFlow/StepIncomeOrExpense.vue` — llama `flow.defineDynamicSteps(type)` y `flow.nextStep()`.
- `apps/web/src/components/transactionFlow/StepCashOrBank.vue` — usa `flow` en los flujos de stock (`AddStock` / `RemoveStock`).
- `apps/web/src/components/transactionFlow/StepAddExpenseDetails.vue` — lee estado del flujo actual.
- `apps/web/src/components/LayoutCmpts/Header.vue` — lee estado del flujo en el encabezado.
- `apps/web/src/composables/useOrders.js` — usa `resetFlow()`, `defineDynamicSteps('income')`, `insertPaymentSteps('paid')` y ajusta `currentStep` a `'Método de pago'`.
- `apps/web/src/composables/useQuotes.js` — usa `resetFlow()`, `defineDynamicSteps('income')` y ajusta `currentStep = 2` (`StepPaymentMethod`).

---

## Changelog

### [2026-12-16 - Actualización completa contra código fuente]
- Corregido el listado de actions: reemplazada la referencia inexistente a `setStepsForType` por `defineDynamicSteps(transactionType)` y documentado `insertPaymentSteps(decision)` como no-op deprecado.
- Documentado el estado inicial exacto (`[StepIncomeOrExpense, StepCashOrBank]`) frente a `resetFlow()`, la omisión de `StepCashOrBank` en los flujos dinámicos, la omisión de `StepSalesChannel` para `cooperativa_agricola`, la mutación de defaults en `transactionToAdd` para `'income'`, y la ausencia de ramas `'quote'`/`'order'` en `defineDynamicSteps`.
- Actualizada la lista de consumidores reales verificados en `apps/web/src/`.

### [Creado - Auditoría Marzo 2026]
- Documentación inicial creada en auditoría de código fuente.
