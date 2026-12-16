# `transactionStore.js` — Documentación del Store de Transacciones

**Última actualización:** 2026-12-16
**Archivo:** `apps/web/src/stores/transaction/transactionStore.js` (3,874 líneas)
**Tipo:** Composable Store (no Pinia, exportado como `useTransactionStore()`)
**Módulo:** Core — Transacciones, Ingresos, Gastos, Transferencias, Pagos, Cotizaciones y Pedidos
**Estado:** ✅ Activo

---

## ⚠️ Nota Importante

Este store es un **composable-style store** (no usa `defineStore` de Pinia). Define variables **module-level** (`ref` globales compartidos) accesibles vía `useTransactionStore()`, e instancia `const expensesStore = useExpensesStore()` al momento de importar el módulo (L27).

Es el **store más usado en toda la aplicación** (referenciado en 63 archivos bajo `apps/web/src/`).

---

## Dependencias

### Imports estáticos

- `useTransaccion` (`@/composables/useTransaction`) — CRUD de transacciones en Firestore (`createTransaction`, `updateTransaction`, `getAllTransactions`, `deleteTransactionByID`, `getTransactionsTodayCmps`, `getTransactionsByDay`, `getLastClosureTransactions`).
- `useInventory` (`@/composables/useInventory`) — `createStockLog`, `deleteStockLog`, `getProductById`.
- `useTraceability` (`@/composables/useTraceability`) — `logTransactionOperation`, `logInventoryOperation`, `startOperationChain`.
- `useExpenses` (`@/composables/useExpenses`) — `createExpenseWithLog`, `addLogToExpense`, `updateExpenseMetadata`, `getExpenseById`.
- `useDailySummary` (`@/composables/useDailySummary`) — importado (L16).
- `useOptimisticSync` (`@/composables/useOptimisticSync`) — `executeOptimistically` (UI optimista con cola global y reintentos).
- `useProductCache` (`@/composables/useProductCache`) — `getProductCached`, `preloadProducts`.
- `useExpensesStore` (`@/stores/expensesStore`) — instanciado a nivel de módulo (`expensesStore.resetExpenseToAdd()`).
- `useInventoryStore` (`@/stores/inventoryStore`) — `addMaterialItemsToInventoryForPurchase`.
- `mathUtils` (`@/utils/mathUtils`) — `round2`, `multiplyMoney`, `addMoney`, `parseMoneyFloat`, `roundStock`.
- `presentationMath` (`@/utils/presentationMath`) — `normalizePresentationFactor`.
- `paymentCalculator` (`@/utils/paymentCalculator`) — `calculatePaymentStatus`, `validateNewPayment`.
- `statementLineClassifier` (`@/utils/statementLineClassifier`) — `classifyStatementLine`.
- `analytics` (`@/analytics`) — `trackTransactionCreated`, `isValidTransactionForStreak`.
- `useBusinessUtils` (`@/composables/useBusinessUtils`) — `ensureBusinessId`.
- `ANONYMOUS_CLIENT_ID` (`@/types/client`).
- Nota: L26 contiene un import sin uso `import { fromJSON } from 'postcss'`.

### Imports dinámicos (en runtime)

- `@/stores/authStore`, `@/stores/useUserStore`, `@/stores/businessStore`, `@/stores/clientStore`, `@/stores/supplierStore`, `@/stores/AccountsBalanceApp/accountsBalanceStore`, `@/stores/AccountsBalanceApp/accountsBalanceFlowStore`.
- `@/composables/useSaleDeletion`, `@/composables/useAuth`, `@/utils/overheadClassifier`.

---

## State (Module-Level)

| Variable                      | Tipo                | Línea | Descripción                                                     |
| ----------------------------- | ------------------- | ----- | --------------------------------------------------------------- |
| `status`                      | `Ref<String\|null>` | L31   | Estado de la última operación (`null`, `'success'`, `'error'`)  |
| `transactionsInStore`         | `Ref<Array>`        | L32   | Lista de transacciones cargadas en memoria                      |
| `transactionToAdd`            | `Ref<Object>`       | L34   | Objeto de la transacción en construcción                        |
| `itemToAddInTransaction`      | `Ref<Object>`       | L116  | Producto/servicio siendo configurado para agregar a una venta   |
| `itemToAddInExpenseMaterial`  | `Ref<Object>`       | L136  | Material/mercadería siendo configurado para agregar a un gasto  |
| `currentStepOfAddTransaction` | `Ref<Number>`       | L164  | Paso actual del flujo legado (`getSteps()`)                     |

### Estructura completa de `transactionToAdd` (L34–114)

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

#### Discrepancias con `resetTransactionToAdd()` y campos dinámicos

- **`resetTransactionToAdd()` (L1634–1698):**
  - Resetea `amount: null` (en el estado inicial L76 es `0`).
  - **Omite** `clientRucOrDni` y `supplierRucOrDni` (quedan eliminados tras el primer reset hasta que se asignen nuevamente).
- **Campos adjuntados dinámicamente** (no están en la definición inicial L34–114, pero los flujos o el store los escriben sobre `transactionToAdd.value`):
  - `supplierId`, `supplierName`, `supplierPhone` (adjuntados por `StepAttachSupplier.vue`).
  - `acopioId` (flujos de acopio).
  - `subsubcategory` (copiado desde `expenseDocData` o clasificador overhead).
  - `paymentDecision` (asignado por `transactionFlowStore.defineDynamicSteps('income')` como `'paid'`).
  - `cost` (usado por `modifyTransactionExpenseDescriptionAndCost` / `modifyTransactionExpenseCost`).
  - `total` (leído en `operationChain.finish` L1279; en `addTransaction` se calcula `amount`).
  - `userId`, `registeredBy` (`{ uid, displayName, rol }`, estampados al inicio de `addTransaction` L345–350).
  - `expirationDays`, `client` (usados por `StepAddQuotePreview.vue` / `useQuotes.js` / `useOrders.js`).

### Estructura de `itemToAddInTransaction` (L116–134 vs `resetItemToAddInTransaction` L1902–1935)

- **Definición inicial (L116–134):** `description`, `quantity`, `price`, `oldOrNewProduct`, `selectedProductUuid`, `unit`, `stock`, `trackStock: true`, `proceedAnyway: false`, `composition`, `compositionStockValidation`, `type` (`'MERCH' | 'PRODUCT' | 'SERVICE' | 'RAW_MATERIAL'`), `hasVariants: false`, `variantId`, `variantLabel`, `variantSku`, `variantStock`.
- **Campos adicionales en `resetItemToAddInTransaction()` (L1902–1935) y `modifyItemToAddInTransaction()` (L1798–1863):**
  - `uuid` (asignado en `modifyItemToAddInTransaction` / `addItemToTransaction`).
  - `cost: 0`, `costStructure: null` (`{ materials, mod, cif }`).
  - Presentaciones: `hasPresentations: false`, `presentations: []`, `presentationId: null` (o `'pres_base'` al seleccionar producto), `presentationName: null`, `conversionFactor: 1`, `baseQuantity: null`, `baseUnitCost: null`.
  - Precios, descuentos y margen: `listPrice: null`, `discount: null`, `soldByAmount: null`, `marginCheck: null`.

### Estructura de `itemToAddInExpenseMaterial` (L136–161)

`description`, `quantity`, `cost`, `oldOrNewProduct`, `selectedProductUuid`, `productType: 'RAW_MATERIAL'` (nota: `modifyItemToAddInExpenseMaterial` L1876 usa fallback `'MERCH'`, mientras que la definición inicial y `resetItemToAddInExpenseMaterial` L1944 usan `'RAW_MATERIAL'`), `unit`, `stock`, `trackStock: true`, `hasVariants: false`, `variantId`, `variantLabel`, `variantSku`, `variantStock`, `hasPresentations: false`, `presentations: []`, `presentationId`, `presentationName`, `conversionFactor: 1`, `isNewPresentationOnTheFly: false`, `presentationUsage: ['buy']`, `baseQuantity`, `baseUnitCost`, `baseCost`. (`modifyItemToAddInExpenseMaterial` también asigna `uuid`).

---

## API Exportada (`return` L3806–3873)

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
| `addTransaction(options = {})`       | `{ awaitRemote? }`     | Crea transacción `income`, `expense` o `transfer` con UI optimista (`useOptimisticSync`), stockLogs y trazabilidad. Retorna `{ success: true, transactionId, transactionUuid }`. |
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
| `getTransactionToAddTotal()`                             | —                           | Suma `multiplyMoney(item.price, item.quantity)` de `items` (o `amount` si `items` está vacío). **No incluye** `packagingCost` ni `deliveryCost`. |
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

*(Nota: `deleteIncomeTransaction`, `deleteMaterialExpenseTransaction`, `deleteOtherExpenseTransaction`, `deleteTransferTransaction`, `deleteClosureTransaction`, `processCompositionStockLogs`, `normalizeCallableTimestamp` y `getDeleteWarningMessage` son helpers internos del módulo y no se retornan en `useTransactionStore()`).*

---

## Colecciones Firestore Escritas y Efectos Secundarios

| Operación / Flujo | Colecciones escritas desde el store | Efectos secundarios y Cloud Functions |
|---|---|---|
| `addTransaction` (`income`) | `products/{id}` + `products/{id}/stockLog/{logId}` (producto, materiales vía `processCompositionStockLogs` como `production_out`, y envases `packagingItems` como `sell`), `transactions/{uuid}`, `expenses/{expenseId}` + `transactions/{commissionExpenseUuid}` (si `DELIVERY` y `platformCommissionAmount > 0`), `expenses/{expenseId}` + `transactions/{deliveryExpenseUuid}` (si `DELIVERY` + `whatsapp` y `deliveryCost > 0`), `traceability` | `processTransactionBackground` (`clients/{id}`, `quotes/{quoteId}`, `processingStatus`), `onTransactionWrite` (`dailySummaries/{day}`, `streak`), `trackTransactionCreated` (Analytics) |
| `addTransaction` (`expense` / `materials`) | `products/{id}` + `stockLog` (vía `inventoryStore.addMaterialItemsToInventoryForPurchase`), `expenses/{uuid}`, `transactions/{uuid}`, `suppliers/{id}` (vía `updateSupplierMetadata`), `traceability` | `processTransactionBackground`, `onTransactionWrite`, `trackTransactionCreated` |
| `addTransaction` (`expense` / `labor`, `overhead`, `owner_draw`) | `expenses/{expenseId}` (crea o agrega log; pre-clasifica `overhead` nuevo con `classifyOverhead`), `transactions/{uuid}`, `suppliers/{id}`, `traceability` | `classifyExpenseOnCreate` (si `expenses/{id}` nuevo en `overhead` sin `local_rules`), `processTransactionBackground`, `onTransactionWrite` |
| `addTransaction` (`transfer`) | `transactions/{uuid}`, `traceability` | `processTransactionBackground`, `onTransactionWrite` |
| `createPaymentTransaction` | `writeBatch`: `transactions/{paymentUuid}` (`type: 'payment'`), `transactions/{relatedUuid}`, `acopios/{acopioId}` (si aplica); luego `clients/{id}` o `suppliers/{id}` | `processTransactionBackground`, `onTransactionWrite` |
| `deleteOneTransactionByID` (`income`) | Delegado a Cloud Function `deleteSale` (`useSaleDeletion().executeSaleDeletion`) | `DIRECT_DELETE` (día abierto: borra venta, pagos, gastos enlazados, stockLogs y restaura stock) o `REFUND_NOTE` (día cerrado: marca `refunded`, crea `type: 'refund'` y `stockLog` `return` hoy) |
| `deleteOneTransactionByID` (`expense` / otros) | Revierte `products` + `stockLog` (si `materials`), borra `payment` asociados, actualiza/borra `expenses/{id}` y `acopios/{id}`, borra `transactions/{uuid}`, actualiza `suppliers/{id}` | `onTransactionWrite` recalcula `dailySummaries/{day}` y `streak` |
| `addQuote` / `addOrder` | `quotes/{uuid}` / `orders/{uuid}`, y `clients/{id}` (`updateClientMetadata`) | Sin impacto en inventario ni caja |

---

## Riesgos de Concurrencia, Optimistic Sync y Casos Borde

1. **Snapshot diferido en `addTransaction()` (Crítico):** `transactionSnapshot` se captura en la línea 419 **dentro** de `remoteUpdate()`, no de forma síncrona al invocar `addTransaction()`. Si `options.awaitRemote` es `false` (comportamiento por defecto) y el llamador ejecuta `resetTransactionToAdd()` inmediatamente después de `addTransaction()`, o inicia una segunda transacción concurrente, `remoteUpdate()` puede leer un `transactionToAdd.value` ya mutado o limpiado. Además, L939–940 y L1278–1280 acceden a `transactionToAdd.value` después de `await`.
2. **Amplificación por reintentos en `useOptimisticSync`:** `useOptimisticSync` reintenta `remoteUpdate()` hasta 3 veces ante error. Dado que `remoteUpdate()` ejecuta primero `createStockLog`, `processCompositionStockLogs`, `addMaterialItemsToInventoryForPurchase` y `createExpenseWithLog` antes de `createTransaction()`, un fallo en la escritura final puede duplicar o triplicar mutaciones de stock y documentos `expenses`. El `rollback()` local (L1308–1315) solo remueve la transacción de `transactionsInStore` en memoria y no revierte escrituras ya hechas en Firestore.
3. **Estado singleton compartido:** `transactionToAdd`, `itemToAddInTransaction`, `itemToAddInExpenseMaterial`, `status` y `transactionsInStore` son refs únicos a nivel de módulo, lo que impide construir dos transacciones en paralelo (p. ej., múltiples solicitudes simultáneas en un motor de voz).
4. **Dependencia de memoria en `createPaymentTransaction()`:** Busca `originalTransaction` solo en `transactionsInStore.value` (L3319), a diferencia de `deleteOneTransactionByID` y `deletePaymentFromTransaction` que hacen fallback a Firestore si no está en memoria.
5. **Otros detalles de implementación:**
   - `getTransactionToAddTotal()` (L1767) no suma `packagingCost` ni `deliveryCost` (a diferencia de `addTransaction()` L353–361).
   - `setPaymentInfo()` (L3205–3233) no asigna `transactionToAdd.value.account = paymentMethod` en pagos parciales/crédito (solo en el objeto `payments[0].account` y en el branch de pago completo L3238).
   - `addItemToTransaction()` (L1998) calcula `baseQuantity` con redondeo a 2 decimales en lugar de 3 decimales como `toBaseQuantity()` de `presentationMath.js`.
   - `processCompositionStockLogs()` (L301) y el bloque de `packagingItems` (L589) capturan errores individuales devolviendo `null` para no abortar la venta.

---

## Changelog

### [2026-12-16 - Actualización completa contra código fuente]
- Documentado el esquema completo de `transactionToAdd`, `itemToAddInTransaction` y `itemToAddInExpenseMaterial` (3,874 líneas), incluyendo canal de venta, delivery, envases, detracciones SPOT, `expensePreset`, `statementLine`, `promisedPaymentDate`, `receivableNote`, `deliveryCheck`, `quoteId`, `recurringId`/`recurringPeriod` y campos de presentaciones/margen.
- Registradas las discrepancias con `resetTransactionToAdd()`, `resetItemToAddInTransaction()` y los campos adjuntados dinámicamente.
- Corregidas firmas y listado completo de exports (`addOrder`, `getNextOrderNumber`, `fetchPendingPayables`, `deletePaymentFromTransaction`, `setExpenseSubcategory`, `setPayLabor`, `setOverheadUsage`, `setBucket`, `setSplits`, `saveSystemTransaction`, parámetros de `addPayment`/`setPaymentInfo`/`createPaymentTransaction`/`removeItem*`).
- Añadidas secciones de colecciones Firestore escritas, integración con Cloud Functions (`deleteSale`, `processTransactionBackground`, `onTransactionWrite`, `classifyExpenseOnCreate`) y riesgos de concurrencia/optimistic sync.

### [Creado - Auditoría Marzo 2026]
- Documentación inicial creada en auditoría de código fuente.
- Store verificado como el más usado en producción (presente en 35+ componentes).
