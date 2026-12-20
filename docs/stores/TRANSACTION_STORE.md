# `transactionStore.js` — Documentación del Store de Transacciones

**Última actualización:** 2026-12-19
**Archivo:** `apps/web/src/stores/transaction/transactionStore.js` (3,046 líneas)
**Tipo:** Composable Store (no Pinia, exportado como `useTransactionStore()`)
**Módulo:** Core — Transacciones, Ingresos, Gastos, Transferencias, Pagos, Cotizaciones y Pedidos
**Estado:** ✅ Activo (integrado con motor headless Sub-fase 0C)

---

## ⚠️ Nota Importante

Este store es un **composable-style store** (no usa `defineStore` de Pinia). Define variables **module-level** (`ref` globales compartidos) accesibles vía `useTransactionStore()`, e instancia `const expensesStore = useExpensesStore()` al momento de importar el módulo (L26).

Es el **store más usado en toda la aplicación** (referenciado en 63 archivos bajo `apps/web/src/`).

---

## Dependencias

### Imports estáticos

- `useTransaccion` (`@/composables/useTransaction`) — CRUD de transacciones en Firestore (`createTransaction`, `updateTransaction`, `getAllTransactions`, `deleteTransactionByID`, `getTransactionsTodayCmps`, `getTransactionsByDay`, `getLastClosureTransactions`).
- `useTraceability` (`@/composables/useTraceability`) — `logTransactionOperation`, `logInventoryOperation`, `startOperationChain`.
- `useDailySummary` (`@/composables/useDailySummary`) — gestión de resumen diario.
- `useOptimisticSync` (`@/composables/useOptimisticSync`) — `executeOptimistically` (UI optimista con cola global, reintentos con `checkpoint` persistente y rollback local).
- `useProductCache` (`@/composables/useProductCache`) — `getProductCached`, `preloadProducts`.
- `useExpensesStore` (`@/stores/expensesStore`) — instanciado a nivel de módulo (`expensesStore.resetExpenseToAdd()`).
- `useInventoryStore` (`@/stores/inventoryStore`) — `addMaterialItemsToInventoryForPurchase`.
- `mathUtils` (`@/utils/mathUtils`) — `round2`, `multiplyMoney`, `addMoney`, `parseMoneyFloat`.
- `presentationMath` (`@/utils/presentationMath`) — `normalizePresentationFactor`, `toBaseQuantity`.
- `paymentCalculator` (`@/utils/paymentCalculator`) — `calculatePaymentStatus`, `validateNewPayment`.
- `analytics` (`@/analytics`) — `trackTransactionCreated`, `isValidTransactionForStreak`.
- `useBusinessUtils` (`@/composables/useBusinessUtils`) — `ensureBusinessId`.
- `firebase/firestore` — `serverTimestamp`, `Timestamp`, `getFirestore`, `doc`, `writeBatch`.
- `createTransactionExecutionState` (`@/domain/transactions/transactionIdempotency`) — estado de checkpoints deterministas pre-generados antes del primer intento.
- `executeTransactionPayload` (`@/services/transactions/transactionRunner`) — motor headless inmutable e idempotente que ejecuta el núcleo de `addTransaction()`.
- `createFirestoreTransactionAdapters` (`@/services/transactions/firestoreTransactionAdapters`) — adaptadores Firestore parametrizados por `businessId` inyectados en el runner.
- `ANONYMOUS_CLIENT_ID` (`@/types/client`).
- *(Limpieza 0A/0C: eliminados `fromJSON` de `postcss`, `useInventory` y `useExpenses` estáticos, `roundStock`, `classifyStatementLine`, `ensureCheckpointEntry`, `runIdempotentStep`, y `collection`/`query`/`where`/`getDocs` estáticos).*

### Imports dinámicos (en runtime)

- `@/stores/authStore`, `@/stores/useUserStore`, `@/stores/businessStore`, `@/stores/clientStore`, `@/stores/supplierStore`, `@/stores/AccountsBalanceApp/accountsBalanceStore`, `@/stores/AccountsBalanceApp/accountsBalanceFlowStore`.
- `@/composables/useSaleDeletion`, `@/composables/useAuth`, `@/composables/useExpenses` (en handlers de eliminación).

---

## State (Module-Level)

| Variable                      | Tipo                | Línea | Descripción                                                     |
| ----------------------------- | ------------------- | ----- | --------------------------------------------------------------- |
| `status`                      | `Ref<String\|null>` | L50   | Estado de la última operación (`null`, `'success'`, `'error'`)  |
| `transactionsInStore`         | `Ref<Array>`        | L51   | Lista de transacciones cargadas en memoria                      |
| `transactionToAdd`            | `Ref<Object>`       | L53   | Objeto de la transacción en construcción                        |
| `itemToAddInTransaction`      | `Ref<Object>`       | L143  | Producto/servicio siendo configurado para agregar a una venta   |
| `itemToAddInExpenseMaterial`  | `Ref<Object>`       | L163  | Material/mercadería siendo configurado para agregar a un gasto  |
| `currentStepOfAddTransaction` | `Ref<Number>`       | L191  | Paso actual del flujo legado (`getSteps()`)                     |

### Estructura completa de `transactionToAdd` (L53–141)

```javascript
{
  // Core
  uuid: null,
  type: null,                   // 'income' | 'expense' | 'transfer'
  account: null,                // 'cash' | 'bank' | 'yape' | 'plin'

  // Ingresos: ítems y logs de inventario
  items: [],                    // Productos/servicios vendidos
  itemsAndStockLogs: [],        // [{ itemUuid, stockLogUuid, materialStockLogs: [{ materialId, stockLogUuid, quantityUsed, description }] }]

  // Pagos parciales, cuentas por cobrar/pagar y contraparte
  payments: [],                 // [{ uuid, amount, isInitial, date, account, notes, registeredBy }]
  paymentStatus: 'completed',   // 'pending' | 'partial' | 'completed' | 'written_off'
  promisedPaymentDate: null,    // Fecha comprometida de pago (Date | null)
  receivableNote: null,         // Nota de cuenta por cobrar
  totalPaid: 0,
  balance: 0,
  clientId: null,               // UUID del cliente o null / ANONYMOUS_CLIENT_ID
  clientName: 'Cliente Anónimo',
  clientRucOrDni: null,         // DNI o RUC denormalizado del cliente
  supplierRucOrDni: null,       // DNI o RUC denormalizado del proveedor

  // Egresos
  description: null,
  category: null,               // 'materials' | 'labor' | 'overhead' | 'owner_draw'
  subcategory: null,            // ej. 'owner_salary' | 'family_salary' | 'personal_withdrawal' | ...
  expensePreset: null,          // ej. 'owner_salary' | 'family_salary' | 'owner_draw'
  statementLine: null,          // Línea P&L (calculada por classifyStatementLine en addTransaction)
  amount: 0,
  notes: null,
  expenseId: null,              // ID del documento en businesses/{businessId}/expenses
  oldOrNewExpense: null,        // 'new' | 'old'

  // Egresos tipo 'materials'
  materialItems: [],
  materialItemsAndStockLogs: [], // [{ itemUuid, stockLogUuid }]

  // Clasificación contable
  paylabor: null,               // 'DIRECT_SERVICE' | 'PRODUCTION_SUPPORT' | 'ADMIN_SUPPORT'
  overheadUsage: null,          // 'PRODUCE' | 'ADMIN' | 'MIXED'
  bucket: null,                 // 'DIRECT_MATERIAL' | 'COGS_RESALE' | 'DIRECT_LABOR' | 'MANUFACTURING_OH' | 'OVERHEAD'
  splits: null,                 // Array de { bucket, amount, percentage } para overhead MIXED

  // Transferencias
  fromAccount: null,            // 'cash' | 'bank'
  toAccount: null,              // 'cash' | 'bank'

  // Canal de venta, delivery y envases
  salesChannel: 'LOCAL',        // 'LOCAL' | 'TAKEAWAY' | 'DELIVERY'
  deliveryPlatform: null,       // 'rappi' | 'pedidosya' | 'ubereats' | 'glovo' | 'whatsapp' | custom
  deliveryPlatformName: null,   // Nombre visible de la plataforma
  platformCommissionPct: null,  // % comisión (ej: 30)
  platformCommissionAmount: 0,  // Metadata calculada en addTransaction sobre itemsTotal (no reduce amount)
  deliveryCost: 0,              // Costo de envío (WhatsApp Directo)
  deliveryAddress: '',          // Dirección de entrega
  isDeliveryFree: false,        // Si el envío es gratis para el cliente
  packagingItems: [],           // [{ productId, description, quantity, unit, costPerUnit, subtotal }]
  packagingCost: 0,             // Costo total de envases sumado al monto de venta
  packagingStockLogs: [],       // [{ materialId, stockLogUuid, quantityUsed, description }]

  // Detracciones SPOT SUNAT (cooperativa_agricola, ventas > S/ 700)
  isSubjectToDetraction: false,
  detractionRate: null,
  detractionAmount: 0,
  netAmount: 0,
  detractionAccount: 'detraction',

  // Trazabilidad Compras / Cotizaciones / Pagos fijos
  quoteId: null,                // UUID de cotización convertida o vinculada
  deliveryCheck: null,          // Checklist de recepción en compras { qtyMatch, qualityOk, priceMatch }
  recurringId: null,            // ID de gasto recurrente
  recurringPeriod: null,        // Periodo del gasto recurrente
}
```

#### Consistencia de `resetTransactionToAdd()` y campos dinámicos (actualizado 0A)

- **`resetTransactionToAdd()` (corregido en 0A):**
  - Unificado `amount: 0` tanto en el estado inicial como en `resetTransactionToAdd()`.
  - Incluye y resetea explícitamente `clientRucOrDni`, `supplierRucOrDni`, `supplierId`, `supplierName`, `supplierPhone`, `acopioId`, `subsubcategory`, `paymentDecision`, `expirationDays` y `orderId`.
- **Campos adjuntados dinámicamente en runtime:**
  - `total` (usado en metadata/resúmenes; en `addTransaction()` el total autoritativo se almacena en `amount`).
  - `userId`, `registeredBy` (`{ uid, displayName, rol }`, estampados síncronamente al inicio de `addTransaction()`).
  - `client` (usado por `StepAddQuotePreview.vue` / `useQuotes.js` / `useOrders.js`).

### Estructura de `itemToAddInTransaction` (L143–161)

- **Definición inicial (L143–161):** `description`, `quantity`, `price`, `oldOrNewProduct`, `selectedProductUuid`, `unit`, `stock`, `trackStock: true`, `proceedAnyway: false`, `composition`, `compositionStockValidation`, `type` (`'MERCH' | 'PRODUCT' | 'SERVICE' | 'RAW_MATERIAL'`), `hasVariants: false`, `variantId`, `variantLabel`, `variantSku`, `variantStock`.
- **Campos adicionales en `resetItemToAddInTransaction()` y `modifyItemToAddInTransaction()`:**
  - `uuid` (asignado en `modifyItemToAddInTransaction` / `addItemToTransaction`).
  - `cost: 0`, `costStructure: null` (`{ materials, mod, cif }`).
  - Presentaciones: `hasPresentations: false`, `presentations: []`, `presentationId: null` (o `'pres_base'` al seleccionar producto), `presentationName: null`, `conversionFactor: 1`, `baseQuantity: null`, `baseUnitCost: null`.
  - Precios, descuentos y margen: `listPrice: null`, `discount: null`, `soldByAmount: null`, `marginCheck: null`.

### Estructura de `itemToAddInExpenseMaterial` (L163–189)

`description`, `quantity`, `cost`, `oldOrNewProduct`, `selectedProductUuid`, `productType: 'RAW_MATERIAL'` (nota: `modifyItemToAddInExpenseMaterial` usa fallback `'MERCH'`, mientras que la definición inicial y `resetItemToAddInExpenseMaterial` usan `'RAW_MATERIAL'`), `unit`, `stock`, `trackStock: true`, `hasVariants: false`, `variantId`, `variantLabel`, `variantSku`, `variantStock`, `hasPresentations: false`, `presentations: []`, `presentationId`, `presentationName`, `conversionFactor: 1`, `isNewPresentationOnTheFly: false`, `presentationUsage: ['buy']`, `baseQuantity`, `baseUnitCost`, `baseCost`. (`modifyItemToAddInExpenseMaterial` también asigna `uuid`).

---

## API Exportada (`return` L2978–3045)

### State y Computed

| Export                        | Tipo              | Descripción                                           |
| ----------------------------- | ----------------- | ----------------------------------------------------- |
| `transactionsInStore`         | `Ref<Array>`      | Transacciones cargadas en memoria                     |
| `transactionToAdd`            | `Ref<Object>`     | Borrador de transacción actual                        |
| `currentStepOfAddTransaction` | `Ref<Number>`     | Paso actual del flujo legado                          |
| `itemToAddInTransaction`      | `Ref<Object>`     | Ítem de venta en edición                              |
| `itemToAddInExpenseMaterial`  | `Ref<Object>`     | Material de gasto en edición                          |
| `status`                      | `Ref<String\|null>` | `'success' \| 'error' \| null`                      |
| `totalSteps`                  | `ComputedRef<Number>` | `getSteps().length`                               |
| `hasCajaDiaria`               | `ComputedRef<Boolean>` | `getSteps()[0] === "CajaDiaria"`                 |

### Creación, Cotizaciones, Pedidos y Sistema

| Action                               | Firma / Parámetros     | Descripción                                                                                                     |
| ------------------------------------ | ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `addTransaction(options = {})`       | `{ awaitRemote? }`     | Estampa metadatos, captura `initialSnapshot` síncrono y `executionState` determinista (`createTransactionExecutionState`), aplica UI optimista (`useOptimisticSync`) y en `remoteUpdate(retryContext)` delega a `executeTransactionPayload()` con `createFirestoreTransactionAdapters({ businessId, user, hooks })`. Retorna `{ success: true, transactionId, transactionUuid }`. |
| `saveSystemTransaction(transaction)` | `Object` (con `uuid`)  | Guarda directamente en Firestore una transacción de sistema (`opening`, `closure`, `adjustment`) vía `createTransaction`. |
| `addQuote(expirationDays = 15)`      | `Number`               | Crea cotización `COT-YYYY-####` en `businesses/{businessId}/quotes/{uuid}` sin afectar stock ni cuentas; actualiza metadata del cliente si aplica. |
| `getNextQuoteNumber()`               | —                      | Calcula el siguiente correlativo `COT-YYYY-####` en `quotes`.                                                  |
| `addOrder()`                         | —                      | Crea pedido `ORD-YYYY-####` (`status: 'inbox'`) en `businesses/{businessId}/orders/{uuid}` copiando canal/delivery/packaging sin afectar stock ni cuentas. |
| `getNextOrderNumber()`               | —                      | Calcula el siguiente correlativo `ORD-YYYY-####` en `orders`.                                                  |

### Lectura y Filtros en Memoria

| Action                                     | Firma / Parámetros | Descripción                                                                 |
| ------------------------------------------ | ------------------ | --------------------------------------------------------------------------- |
| `getTransactions()`                        | —                  | Carga todas las transacciones en `transactionsInStore`.                     |
| `getTransactionsToday()`                   | —                  | Carga transacciones de hoy en `transactionsInStore`.                        |
| `getTransactionsByDayStore(dayString)`     | `String` (`yyyy-MM-dd`) | Carga transacciones de un día específico en `transactionsInStore`.     |
| `fetchPendingTransactions()`               | —                  | Carga en `transactionsInStore` las transacciones `income` con `balance > 0`. |
| `fetchPendingPayables()`                   | —                  | Carga en `transactionsInStore` las transacciones `expense` con `balance > 0`. |
| `getLastClosures(limit = 5)`               | `Number`           | Retorna las últimas N transacciones `closure`.                              |
| `getOneTransactionDataByID(transactionId)` | `String`           | Filtra en `transactionsInStore` por `uuid === transactionId`.               |
| `getAllIncomeTransactionsInStore()`        | —                  | Filtra `type === 'income'` en `transactionsInStore`.                        |
| `getAllExpenseTransactionsInStore()`       | —                  | Filtra `type === 'expense'` en `transactionsInStore`.                       |
| `getAllCashTransactionsInStore()`          | —                  | Filtra `account === 'cash'` en `transactionsInStore`.                       |
| `getAllBankTransactionsInStore()`          | —                  | Filtra `account === 'bank'` en `transactionsInStore`.                       |
| `isTransactionFromToday(transaction)`      | `Object`           | Verifica si `transaction.createdAt` corresponde al día de hoy.              |
| `hasClosureToday()`                        | —                  | Verifica si existe algún `type === 'closure'` de hoy en `transactionsInStore`. |

### Modificadores de `transactionToAdd` y Staging de Ítems

| Action                                                   | Parámetros                  | Descripción                                                                   |
| -------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------- |
| `resetTransactionToAdd()`                                | —                           | Resetea `transactionToAdd`, `currentStepOfAddTransaction` y `itemToAddInTransaction`. |
| `resetTransactionInStore()`                              | —                           | Vacía `transactionsInStore`.                                                  |
| `modifyTransaction(transactionId, updatedData)`          | `String, Object`            | Actualiza una transacción existente en Firestore y en `transactionsInStore`.  |
| `modifyTransactionToAddType(type)`                       | `'income' \| 'expense' \| 'transfer'` | Asigna `transactionToAdd.type`.                                      |
| `modifyTransactionExpenseDescriptionAndCost(desc, cost)` | `String, Number`            | Asigna `description` y `cost` (legacy).                                       |
| `modifyTransactionExpenseDescription(description)`       | `String`                    | Asigna `transactionToAdd.description`.                                        |
| `modifyTransactionExpenseCost(cost)`                     | `Number`                    | Asigna `transactionToAdd.cost` (legacy).                                      |
| `getTransactionToAddTotal()`                             | —                           | Suma `multiplyMoney(item.price, item.quantity)` de `items` + `packagingCost` + `deliveryCost` (cuando `salesChannel === 'DELIVERY' && deliveryPlatform === 'whatsapp' && !isDeliveryFree`), y `materialItems` en `expense/materials` (con `round2`/`addMoney`). |
| `modifyTransactionToAddAccount(account)`                 | `String`                    | Asigna `transactionToAdd.account`.                                            |
| `setExpenseDescription(description)`                     | `String`                    | Asigna `transactionToAdd.description`.                                        |
| `setExpenseAmount(amount)`                               | `Number \| String`          | Asigna `amount = parseMoneyFloat(amount)`.                                    |
| `setExpenseCategory(category)`                           | `String`                    | Asigna `transactionToAdd.category` (`'materials' \| 'labor' \| 'overhead' \| 'owner_draw'`). |
| `setExpenseSubcategory(subcategory)`                     | `String`                    | Asigna `transactionToAdd.subcategory`.                                        |
| `setTransferFromAccount(fromAccount)`                    | `'cash' \| 'bank'`          | Asigna `transactionToAdd.fromAccount`.                                        |
| `setTransferToAccount(toAccount)`                        | `'cash' \| 'bank'`          | Asigna `transactionToAdd.toAccount`.                                          |
| `setPayLabor(role)`                                      | `String`                    | Asigna `transactionToAdd.paylabor` (`'DIRECT_SERVICE' \| 'PRODUCTION_SUPPORT' \| 'ADMIN_SUPPORT'`). |
| `setOverheadUsage(usage)`                                | `String`                    | Asigna `transactionToAdd.overheadUsage` (`'PRODUCE' \| 'ADMIN' \| 'MIXED'`).  |
| `setBucket(bucket)`                                      | `String`                    | Asigna `transactionToAdd.bucket`.                                             |
| `setSplits(splits)`                                      | `Array`                     | Asigna `transactionToAdd.splits` para overhead `'MIXED'`.                     |
| `modifyItemToAddInTransaction(product)`                  | `Object`                    | Carga producto/servicio en `itemToAddInTransaction`, calcula presentación por defecto y resetea descuento/margen. |
| `modifyItemToAddInExpenseMaterial(material)`             | `Object`                    | Carga material en `itemToAddInExpenseMaterial` con campos de variante y presentación. |
| `resetItemToAddInTransaction()`                          | —                           | Resetea `itemToAddInTransaction`.                                             |
| `resetItemToAddInExpenseMaterial()`                      | —                           | Resetea `itemToAddInExpenseMaterial`.                                         |
| `addItemToTransaction()`                                 | —                           | Calcula `baseQuantity`, capea stock si `trackStock && proceedAnyway`, congela `cost`/`costStructure` por presentación, calcula `discount.total`, agrega a `items` y resetea `itemToAddInTransaction`. |
| `addMaterialItemToExpense()`                             | —                           | Normaliza presentación/factor/costo base, agrega objeto a `materialItems` y resetea `itemToAddInExpenseMaterial`. |
| `removeItemToTransaction(uuid)`                          | `String` (UUID del ítem)    | Elimina el ítem de `transactionToAdd.items` buscando por `uuid`.              |
| `removeMaterialItemFromExpense(uuid)`                    | `String` (UUID del ítem)    | Elimina el material de `transactionToAdd.materialItems` buscando por `uuid`.  |

> **Nota sobre ausencia de setters:** No existen setters dedicados para `supplierId`/`supplierName`, `salesChannel`, `deliveryPlatform`, `deliveryCost`, `deliveryAddress`, `isDeliveryFree`, `packagingItems`, `packagingCost`, `quoteId`, `deliveryCheck` ni `recurringId`/`recurringPeriod`. Los componentes mutan `transactionToAdd.value` directamente.

### Navegación Legacy del Store

| Action                       | Descripción                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `getSteps()`                 | Retorna `["CajaDiaria", ...baseSteps]` si `transactionsInStore.length === 0`, o `baseSteps` (sistema legado previo a `transactionFlowStore`). |
| `nextStepToAddTransaction()` | Avanza `currentStepOfAddTransaction` hasta `totalSteps - 1`.                  |
| `prevStepToAddTransaction()` | Retrocede `currentStepOfAddTransaction` hasta `0`.                            |

### Pagos, Clientes y Eliminación

| Action                                                         | Firma / Parámetros                                                   | Descripción                                                                                                     |
| -------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `setClientInfo(clientId, clientName, clientRucOrDni = null)`   | `String, String, String?`                                            | Asigna `clientId`, `clientName` y `clientRucOrDni` en `transactionToAdd`.                                       |
| `setPaymentInfo(paymentMethod, isPartialPayment, partialAmount = null, detractionData = null)` | `String, Boolean, Number?, Object?` | Configura detracción SPOT (`isSubjectToDetraction`, `detractionRate`, `detractionAmount`, `netAmount`, `detractionAccount`), y pagos parciales/crédito (`payments[]`, `paymentStatus`, `totalPaid`, `balance`) o pago completo (`payments = []`, `paymentStatus = 'completed'`, `account = paymentMethod`). |
| `addPayment(transactionId, paymentData)`                       | `String, Object`                                                     | Agrega un pago al array `payments[]` de una transacción en `transactionsInStore` y la actualiza en Firestore.   |
| `createPaymentTransaction(paymentData)`                        | `{ relatedTransactionId, amount, account, notes? }`                  | Verifica apertura de caja, valida monto con `validateNewPayment`, ejecuta `writeBatch` creando documento `type: 'payment'`, actualizando transacción original y documento `acopios/{acopioId}` (si aplica), y sincroniza metadata de cliente o proveedor. |
| `deletePaymentFromTransaction(paymentUuid, relatedTransactionId)` | `String, String`                                                  | Elimina el pago de `payments[]` y borra la transacción `payment` de Firestore; recalcula estado, restaura estado del `acopio` si aplica y actualiza metadata de cliente/proveedor. |
| `deletePaymentFromIncomeTransaction(paymentUuid, incomeTransactionId)` | `String, String`                                             | Alias de compatibilidad hacia atrás que delega a `deletePaymentFromTransaction`.                                |
| `deletePaymentTransaction(transactionToDelete)`                | `Object`                                                             | Delega a `deletePaymentFromTransaction(transactionToDelete.uuid, transactionToDelete.relatedTransactionId)`.    |
| `deleteOneTransactionByID(transactionID, confirmCallback = null, options = {})` | `String, Function?, Object?`                           | Despachador principal de eliminación con integridad referencial según `type`: rechaza `opening` y `closure` de días pasados; en `income` llama internamente a `deleteIncomeTransaction` (vía `useSaleDeletion().executeSaleDeletion` → Cloud Function `deleteSale`); en `expense` llama a `deleteMaterialExpenseTransaction` o `deleteOtherExpenseTransaction`; en `payment`/`transfer`/`closure` ejecuta sus handlers internos; luego refresca `getTransactionsToday()` y resetea `accountsBalanceFlowStore`. |

*(Nota: `processCompositionStockLogs` fue **eliminada** en Sub-fase 0C al delegarse al motor headless `transactionRunner.js`. `deleteIncomeTransaction`, `deleteMaterialExpenseTransaction`, `deleteOtherExpenseTransaction`, `deleteTransferTransaction`, `deleteClosureTransaction`, `normalizeCallableTimestamp` y `getDeleteWarningMessage` siguen siendo helpers internos del módulo y no se retornan en `useTransactionStore()`).*

---

## Colecciones Firestore Escritas y Efectos Secundarios

| Operación / Flujo | Colecciones escritas desde el store | Efectos secundarios y Cloud Functions |
|---|---|---|
| `addTransaction` (`income`) | `products/{id}` + `products/{id}/stockLog/{logId}` (producto, materiales de composición como `production_out` vía `transactionRunner.js`, y envases `packagingItems` como `sell`), `transactions/{uuid}`, `expenses/{expenseId}` + `transactions/{commissionExpenseUuid}` (si `DELIVERY` y `platformCommissionAmount > 0`), `expenses/{expenseId}` + `transactions/{deliveryExpenseUuid}` (si `DELIVERY` + `whatsapp` y `deliveryCost > 0`, incluso si `isDeliveryFree === true`), `traceability` | `processTransactionBackground` (`clients/{id}`, `quotes/{quoteId}`, `processingStatus`), `onTransactionWrite` (`dailySummaries/{day}`, `streak`), `trackTransactionCreated` (Analytics) |
| `addTransaction` (`expense` / `materials`) | `products/{id}` + `stockLog` (vía `inventoryStore.addMaterialItemsToInventoryForPurchase`), `expenses/{uuid}`, `transactions/{uuid}`, `suppliers/{id}` (vía `updateSupplierMetadata`), `traceability` | `processTransactionBackground`, `onTransactionWrite`, `trackTransactionCreated` |
| `addTransaction` (`expense` / `labor`, `overhead`, `owner_draw`) | `expenses/{expenseId}` (crea o agrega log; pre-clasifica `overhead` nuevo con `classifyOverhead`), `transactions/{uuid}`, `suppliers/{id}`, `traceability` | `classifyExpenseOnCreate` (si `expenses/{id}` nuevo en `overhead` sin `local_rules`), `processTransactionBackground`, `onTransactionWrite` |
| `addTransaction` (`transfer`) | `transactions/{uuid}`, `traceability` | `processTransactionBackground`, `onTransactionWrite` |
| `createPaymentTransaction` | `writeBatch`: `transactions/{paymentUuid}` (`type: 'payment'`), `transactions/{relatedUuid}`, `acopios/{acopioId}` (si aplica); luego `clients/{id}` o `suppliers/{id}` | `processTransactionBackground`, `onTransactionWrite` |
| `deleteOneTransactionByID` (`income`) | Delegado a Cloud Function `deleteSale` (`useSaleDeletion().executeSaleDeletion`) | `DIRECT_DELETE` (día abierto: borra venta, pagos, gastos enlazados, stockLogs y restaura stock) o `REFUND_NOTE` (día cerrado: marca `refunded`, crea `type: 'refund'` y `stockLog` `return` hoy) |
| `deleteOneTransactionByID` (`expense` / otros) | Revierte `products` + `stockLog` (si `materials`), borra `payment` asociados, actualiza/borra `expenses/{id}` y `acopios/{id}`, borra `transactions/{uuid}`, actualiza `suppliers/{id}` | `onTransactionWrite` recalcula `dailySummaries/{day}` y `streak` |
| `addQuote` / `addOrder` | `quotes/{uuid}` / `orders/{uuid}`, y `clients/{id}` (`updateClientMetadata`) | Sin impacto en inventario ni caja |

---

## Arquitectura de Delegación al Motor Headless (`addTransaction`, Sub-fase 0C)

Dentro de `addTransaction(options = {})`, `remoteUpdate(retryContext = {})` ya no ejecuta directamente escrituras de Firestore ni composición; delega todo el pipeline idempotente al motor headless:

1. Resuelve `checkpoint = retryContext?.checkpoint || executionState`, `businessId = ensureBusinessId()` y `user = { uid, displayName, rol }` desde `initialSnapshot`.
2. Construye `adapters = createFirestoreTransactionAdapters({ businessId, user, hooks })` con los hooks de integración UI/store:
   - `processMaterialPurchases`: delega en `useInventoryStore().addMaterialItemsToInventoryForPurchase(pending, txId)`.
   - `startOperationChain`: `startOperationChain` de `useTraceability`.
   - `logTransactionOperation`: wrapper que captura `traceId` (en `'create'`) y marca `runnerErrorLogged = true` (en `'error'`) para evitar doble log en `catch`.
   - `updateSupplierMetadata`: dynamic import de `@/stores/supplierStore`.
   - `trackTransactionCreated`: filtra con `isValidTransactionForStreak(ev?.transactionType)` y garantiza `businessId` y `dayId` local (`YYYY-MM-DD`).
   - `onExpenseStoreReset`: `() => expensesStore.resetExpenseToAdd()`.
3. Ejecuta `executeTransactionPayload(initialSnapshot, { businessId, user, adapters }, { checkpoint, validate: false, skipHydration: true, idGenerator: uuidv4 })`.
4. Confirma el item optimista en `transactionsInStore.value` usando `runnerResult.transaction` (`isOptimistic: false`) y fija `status.value = 'success'`.

## Riesgos de Concurrencia, Optimistic Sync y Casos Borde (Estado 2026-12-19)

1. **Snapshot diferido en `addTransaction()` — ✅ Resuelto en 0A/0C:** `initialSnapshot` se captura de forma **síncrona** al inicio de `addTransaction()` y se entrega clonado/inmutable a `executeTransactionPayload()`. Cero lecturas/mutaciones post-`await` sobre `transactionToAdd.value`.
2. **Amplificación por reintentos en `useOptimisticSync` — ✅ Resuelto en 0A/0C:** `executionState` (`createTransactionExecutionState`) persiste vía `retryContext.checkpoint` entre intentos. `stockLogUuid`, `logId`, `expenseId`, `commissionExpenseUuid` y `deliveryExpenseUuid` son deterministas y cada paso está protegido por flags (`runIdempotentStep`), evitando duplicaciones de stock, gastos o transacciones enlazadas.
3. **Estado singleton compartido en wizard UI — ⚠️ Mitigado para voz/lotes:** los refs de `transactionStore.js` se mantienen para compatibilidad del wizard UI, mientras que voz y multisolicitudes usan directamente `executeTransactionPayload()` / `executeTransactionBatch()` de `transactionRunner.js` (100% libres de refs globales).
4. **Dependencia de memoria en `createPaymentTransaction()` — ✅ Resuelto en 0A:** si no encuentra la transacción en `transactionsInStore.value`, hace fallback a `await getTransactionByID()`.
5. **Otros detalles corregidos en 0A:**
   - `getTransactionToAddTotal()` ahora suma `items` + `packagingCost` + `deliveryCost` (WhatsApp no gratis) y `materialItems` en `expense/materials` con `round2`/`addMoney`.
   - `setPaymentInfo()` ahora sincroniza `transactionToAdd.value.account = paymentMethod` también en pagos parciales/crédito.
   - `addItemToTransaction()` usa `toBaseQuantity()` (3 decimales en `item.baseQuantity`, mientras `createStockLog` continúa aplicando `roundStock()` a 2 decimales).
   - *(Comportamiento intencional)* `transactionRunner.js` captura errores individuales en composición (`production_out`) y envases (`packagingItems`) devolviendo `null` para no abortar la venta.

---

## Changelog

### [2026-12-19 - Sub-fase 0C: integración con motor headless]
- `transactionStore.js` reducido de **4,188 → 3,046 líneas** (**-1,142 líneas netas**, +62/-1,204).
- `addTransaction()` delega `remoteUpdate(retryContext)` a `executeTransactionPayload()` + `createFirestoreTransactionAdapters({ businessId, user, hooks })`.
- Eliminada `processCompositionStockLogs()` (0 referencias restantes) e imports sin uso (`useInventory`, `useExpenses` estático, `roundStock`, `collection`/`query`/`where`/`getDocs` estáticos, `classifyStatementLine`, `ensureCheckpointEntry`, `runIdempotentStep`).
- Documentados los bugs y riesgos resueltos en 0A/0B/0C (`initialSnapshot` síncrono, idempotencia por checkpoint, `resetTransactionToAdd`, `amount: 0`, `getTransactionToAddTotal`, `setPaymentInfo`, `baseQuantity` a 3 decimales vs `roundStock` a 2 decimales, fallback Firestore en `createPaymentTransaction`).

### [2026-12-16 - Actualización completa contra código fuente]
- Documentado el esquema completo de `transactionToAdd`, `itemToAddInTransaction` y `itemToAddInExpenseMaterial` (3,874 líneas), incluyendo canal de venta, delivery, envases, detracciones SPOT, `expensePreset`, `statementLine`, `promisedPaymentDate`, `receivableNote`, `deliveryCheck`, `quoteId`, `recurringId`/`recurringPeriod` y campos de presentaciones/margen.
- Registradas las discrepancias con `resetTransactionToAdd()`, `resetItemToAddInTransaction()` y los campos adjuntados dinámicamente.
- Corregidas firmas y listado completo de exports (`addOrder`, `getNextOrderNumber`, `fetchPendingPayables`, `deletePaymentFromTransaction`, `setExpenseSubcategory`, `setPayLabor`, `setOverheadUsage`, `setBucket`, `setSplits`, `saveSystemTransaction`, parámetros de `addPayment`/`setPaymentInfo`/`createPaymentTransaction`/`removeItem*`).
- Añadidas secciones de colecciones Firestore escritas, integración con Cloud Functions (`deleteSale`, `processTransactionBackground`, `onTransactionWrite`, `classifyExpenseOnCreate`) y riesgos de concurrencia/optimistic sync.

### [Creado - Auditoría Marzo 2026]
- Documentación inicial creada en auditoría de código fuente.
- Store verificado como el más usado en producción (presente en 35+ componentes).
