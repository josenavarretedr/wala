# 📘 Blueprint Maestro del Flujo de Transacciones (WALA)

**Última actualización:** 19 de diciembre de 2026  
**Versión:** 1.1.0  
**Estado:** ✅ Activo (Fase 0A/0B/0C completada)

---

## Descripción General y Alcance

Este documento constituye la fuente única de verdad técnica del flujo completo de transacciones de WALA: desde la entrada en el wizard UI (`BasicAccountingRecordsWrapper.vue` y `transactionFlowStore.js`), pasando por el estado de staging y orquestación en `transactionStore.js`, las mutaciones de inventario (`useInventory.js`, `inventoryStore.js`) y gastos (`useExpenses.js`), la persistencia en Firestore, y las Cloud Functions post-escritura (`processTransactionBackground.js`, `onTransactionWrite.js`, `sharedComputed.js`, `classifyExpenseOnCreate.js`).

Adicionalmente, incluye una **auditoría exhaustiva de desacoplamiento** diseñada específicamente para habilitar un futuro motor **headless por voz (Whisper + LLM + multisolicitudes)** sin romper la paridad contable, de inventario ni de caja.

### Mapa Rápido de Archivos Clave

| Capa | Archivo | Rol Principal |
|------|---------|---------------|
| Entrada y Navegación Wizard | `apps/web/src/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue` | Inicialización por query params y contenedor del stepper |
| Navegación y Validación UI | `apps/web/src/components/basicAccountingRecordsBook/NavigationBtnBARB.vue` | Gates por paso (`validateStep`) y disparo de `finalizarRegistro()` |
| Store de Flujo Wizard | `apps/web/src/stores/transaction/transactionFlowStore.js` | Enrutamiento dinámico (`defineDynamicSteps`) |
| Dominio Puro (0A/0B) | `apps/web/src/domain/transactions/{index,transactionIdempotency,incomeDomain,expenseDomain,transferAndEntityDomain,validateTransactionDraft}.js` | Reglas 100% puras Node ESM (sin Vue, Pinia, Router, DOM ni Firebase) |
| Motor Headless y Adapters (0C) | `apps/web/src/services/transactions/{transactionRunner,firestoreTransactionAdapters}.js` | Hidratación, validación estricta, ejecución idempotente por checkpoint y lotes secuenciales |
| Store Core de Transacciones | `apps/web/src/stores/transaction/transactionStore.js` | Estado staging (`transactionToAdd`), `addTransaction()` (delega `remoteUpdate` a `executeTransactionPayload`), `addQuote()`, `addOrder()`, `createPaymentTransaction()` |
| Sincronización Optimista | `apps/web/src/composables/useOptimisticSync.js` | Cola FIFO (`syncQueue`), reintentos x3 con `checkpoint` persistente y rollback local |
| CRUD Firestore Transacciones | `apps/web/src/composables/useTransaction.js` | `useTransaccion({ businessId })` con `resolveBusinessId` en `businesses/{businessId}/transactions` |
| Inventario y Kardex | `apps/web/src/composables/useInventory.js`, `apps/web/src/stores/inventoryStore.js` | `useInventory({ businessId })`, `createStockLog` idempotente (`stockLogUuid`), `updateStock` (CPP), variantes, compras `addMaterialItemsToInventoryForPurchase` |
| Gastos y Compras | `apps/web/src/composables/useExpenses.js` | `useExpenses({ businessId })`, `createExpenseWithLog` / `addLogToExpense` idempotentes (`logId`), `createPurchaseLogs` |
| Matemáticas y Clasificadores | `apps/web/src/utils/{mathUtils,presentationMath,paymentCalculator,expenseBucketClassifier,overheadClassifier,statementLineClassifier,businessCapabilities}.js` | Redondeo, presentaciones, pagos, buckets contables y líneas P&L (imports relativos `.js` Node ESM) |
| Cloud Functions | `apps/functions/src/Transaction/processTransactionBackground.js`, `apps/functions/src/AccountsBalance/{onTransactionWrite,sharedComputed}.js`, `apps/functions/src/Expense/classifyExpenseOnCreate.js` | Metadatos cliente/proveedor, `dailySummaries`, racha (`streak`), clasificación IA de overhead |

---

## 1. Diagramas End-to-End (Mermaid)

### 1.1 Arquitectura General y Flujo de Datos

```mermaid
flowchart TD
  UI["Wizard UI (BasicAccountingRecordsWrapper.vue + Step*.vue)"] -->|"Configura ruta"| FLOW["transactionFlowStore (defineDynamicSteps)"]
  UI -->|"Muta refs compartidos"| STORE["transactionStore.js (transactionToAdd, items, materialItems)"]
  NAV["NavigationBtnBARB.vue (isNextButtonEnabled + finalizarRegistro)"] -->|"type = quote"| QUOTE["addQuote() -> businesses/{id}/quotes/{uuid}"]
  NAV -->|"type = order"| ORDER["addOrder() -> businesses/{id}/orders/{uuid}"]
  NAV -->|"type = income / expense / transfer"| ADD["addTransaction()"]

  ADD -->|"localUpdate()"| UI_LIST["transactionsInStore (optimista)"]
  ADD -->|"Cola FIFO x3 intentos"| SYNC["useOptimisticSync (remoteUpdate)"]

  SYNC -->|"Income: items + composicion + envases"| INV["useInventory.createStockLog() -> products + stockLog"]
  SYNC -->|"Expense materials: compra + CPP"| INV_MAT["inventoryStore.addMaterialItemsToInventoryForPurchase() -> products + stockLog"]
  SYNC -->|"Expense: nuevo o log"| EXP["useExpenses.createExpenseWithLog / addLogToExpense -> expenses + purchaseLogs"]
  SYNC -->|"Trazabilidad (buffer)"| TRACE["traceabilityCore -> businesses/{id}/traceability_logs"]
  SYNC -->|"Escritura principal"| TX_DOC["useTransaction.createTransaction() -> businesses/{id}/transactions/{uuid}"]
  SYNC -->|"Income DELIVERY con comision o WhatsApp"| LINKED_EXP["Gastos enlazados: isDeliveryCommission / isDeliveryCostExpense"]

  TX_DOC -->|"onDocumentCreated (southamerica-east1)"| CF_BG["processTransactionBackground"]
  TX_DOC -->|"onWrite (us-central1)"| CF_BAL["onTransactionWrite + sharedComputed"]
  EXP -->|"onCreate (southamerica-east1)"| CF_EXP["classifyExpenseOnCreate (solo overhead)"]

  CF_BG -->|"Actualiza"| CLI["businesses/{id}/clients/{clientId}"]
  CF_BG -->|"Actualiza"| SUP["businesses/{id}/suppliers/{supplierId}"]
  CF_BG -->|"Marca converted"| QUOTE
  CF_BG -->|"Escribe processingStatus en tx (re-dispara onTransactionWrite)"| TX_DOC

  CF_BAL -->|"getDayAggregates + upsertDailySummary"| DS["businesses/{id}/dailySummaries/{day}"]
  CF_BAL -->|"updateStreakContextualizada"| STRK["businesses/{id}.streak -> onStreakUpdated -> analyticsEvents"]
  CF_EXP -->|"Grok grok-3-mini si pending_ai"| EXP
```

### 1.2 Secuencia de Escritura Optimista, Inventario y Cloud Functions

```mermaid
sequenceDiagram
  autonumber
  participant U as Usuario / Wizard
  participant N as NavigationBtnBARB.vue
  participant S as transactionStore.js
  participant O as useOptimisticSync.js
  participant I as useInventory / inventoryStore
  participant E as useExpenses
  participant F as Firestore
  participant CF1 as processTransactionBackground
  participant CF2 as onTransactionWrite + sharedComputed
  participant CF3 as classifyExpenseOnCreate

  U->>N: Clic en Finalizar
  N->>S: addTransaction(options)
  S->>S: Estampa userId, registeredBy, pre-calcula amount/payments, asigna uuid
  S->>O: executeOptimistically(localUpdate, remoteUpdate, rollback)
  O->>S: localUpdate() -> unshift(optimisticTransaction) en transactionsInStore
  O-->>N: Retorna inmediatamente si awaitRemote es false

  Note over O,S: Inicio asincrono de remoteUpdate()
  S->>S: Captura transactionSnapshot = JSON.parse(JSON.stringify(transactionToAdd.value))

  alt type === "income"
    par Por cada item en paralelo
      S->>I: createStockLog(itemBase, "sell") -> products/{id}/stockLog + stock
      S->>I: processCompositionStockLogs() -> production_out si deficit o !trackStock
    end
    opt DELIVERY o TAKEAWAY con packagingItems
      S->>I: createStockLog(pkg, "sell") -> packagingStockLogs
    end
  else type === "expense" y category === "materials"
    S->>I: addMaterialItemsToInventoryForPurchase() -> products + stockLog + CPP
    S->>E: createExpenseWithLog() -> expenses/{id} + purchaseLogs
  else type === "expense" (labor / overhead / owner_draw)
    alt oldOrNewExpense === "old"
      S->>E: addLogToExpense() + updateExpenseMetadata() + getExpenseById()
    else Nuevo expense
      S->>S: classifyOverhead() si category === "overhead"
      S->>E: createExpenseWithLog() -> expenses/{id}
      E-->>CF3: Trigger onCreate (si category === "overhead" y pending_ai)
    end
  end

  S->>S: Asigna processingStatus = "pending" y statementLine = classifyStatementLine()
  S->>F: setDoc(businesses/{id}/transactions/{uuid}) con createdAt = serverTimestamp()

  opt DELIVERY con platformCommissionAmount > 0 o WhatsApp deliveryCost > 0
    S->>E: Busca o crea expense "Comision ..." / "Pago de Delivery (Logistica)"
    S->>F: setDoc(transactions/{linkedUuid}) con isDeliveryCommission / isDeliveryCostExpense
  end

  par Triggers Firestore post-escritura
    F-->>CF1: onDocumentCreated(transactions/{uuid})
    CF1->>F: Actualiza clients / suppliers / quotes (Promise.allSettled)
    CF1->>F: update(tx.ref, { processingStatus: "completed" })
    F-->>CF2: onWrite(transactions/{uuid}) [create + update por processingStatus]
    CF2->>F: Recalcula dia completo -> upsertDailySummary(dailySummaries/{day})
    CF2->>F: updateStreakContextualizada(businesses/{id})
  end
```

### 1.3 Enrutamiento Dinámico del Wizard (`transactionFlowStore.js`)

```mermaid
flowchart LR
  START["BasicAccountingRecordsWrapper.vue (query ?type=...)"] --> STEP0["Step 0: StepIncomeOrExpense.vue"]
  STEP0 -->|"type = income"| INC1["Step 1: StepAddIncomeDetails.vue"]
  INC1 -->|"business.industry === cooperativa_agricola"| INC3["Step 2: StepPaymentMethod.vue"]
  INC1 -->|"Otros rubros"| INC2["Step 2: StepSalesChannel.vue"]
  INC2 --> INC3
  INC3 --> INC4["Step 3/4: StepAttachClient.vue"]
  INC4 --> INC5["Step 4/5: StepAddIncomePreview.vue"]

  STEP0 -->|"type = expense"| EXP1["Step 1: StepExpenseType.vue"]
  EXP1 --> EXP2["Step 2: StepAddExpenseDetails.vue"]
  EXP2 --> EXP3["Step 3: StepPaymentMethodExpense.vue"]
  EXP3 --> EXP4["Step 4: StepAttachSupplier.vue"]
  EXP4 --> EXP5["Step 5: StepAddExpensePreview.vue"]

  STEP0 -->|"type = transfer"| TRF1["Step 1: StepTransferDetails.vue"]
  TRF1 --> TRF2["Step 2: StepTransferPreview.vue"]

  NOTE_QO["Nota: quote y order NO tienen rama en defineDynamicSteps(); se disparan desde el flujo income segun transactionToAdd.type"]
```

---

## 2. Esquema Completo de Estado y Documentos Firestore

### 2.1 Estado a Nivel de Módulo (`transactionStore.js`)

En `apps/web/src/stores/transaction/transactionStore.js`:
- **L27**: `const expensesStore = useExpensesStore()` se instancia **al importar el módulo** (efecto colateral global).
- **L31**: `status = ref(null)` (`'success' | 'error' | null`).
- **L32**: `transactionsInStore = ref([])` (lista en memoria usada por UI, `createPaymentTransaction` y rollback optimista).
- **L164**: `currentStepOfAddTransaction = ref(0)` (usado por el stepper legacy `useTransactionFlow.js`).

### 2.2 Esquema `transactionToAdd` (`transactionStore.js:34-114` vs `resetTransactionToAdd` `L1634-1692`)

| Campo | Tipo | Valor Inicial (`L34-114`) | Valor en `resetTransactionToAdd` (`L1634-1692`) | Notas / Inconsistencias y Mutaciones Dinámicas |
|---|---|---|---|---|
| `uuid` | `string \| null` | `null` | `null` | Asignado en `addTransaction` (`L394-395`) con `uuidv4()` |
| `type` | `string \| null` | `null` | `null` | `'income' \| 'expense' \| 'transfer' \| 'quote' \| 'order'` |
| `account` | `string \| null` | `null` | `null` | `'cash' \| 'bank' \| 'yape' \| 'plin'`. Queda `null` en `transfer` y en `setPaymentInfo` modo parcial/crédito |
| `items` | `Array<Object>` | `[]` | `[]` | Ítems de venta (`income`, `quote`, `order`) |
| `itemsAndStockLogs` | `Array<Object>` | `[]` | `[]` | `[{ itemUuid, stockLogUuid, materialStockLogs: [{ materialId, stockLogUuid, quantityUsed, description }] }]` |
| `payments` | `Array<Payment>` | `[]` | `[]` | `[{ uuid, amount, isInitial, date, account, notes, registeredBy }]` |
| `paymentStatus` | `string` | `'completed'` | `'completed'` | `'pending' \| 'partial' \| 'completed' \| 'refunded' \| 'written_off'` |
| `promisedPaymentDate` | `Date \| null` | `null` | `null` | `StepPaymentMethod.vue` asigna `new Date(date + 'T23:59:59')` |
| `receivableNote` | `string \| null` | `null` | `null` | Nota de cobranza opcional |
| `totalPaid` | `number` | `0` | `0` | Calculado vía `calculatePaymentStatus()` |
| `balance` | `number` | `0` | `0` | Saldo pendiente (`total - totalPaid`) |
| `clientId` | `string \| null` | `null` | `null` | En `StepAttachClient` o `addTransaction` cae a `ANONYMOUS_CLIENT_ID` (`'anonymous-client'`) si opcional |
| `clientName` | `string` | `'Cliente Anónimo'` | `'Cliente Anónimo'` | Nombre denormalizado |
| `clientRucOrDni` | `string \| null` | `null` | `null` | ✅ Corregido en 0A (`resetTransactionToAdd()` ahora resetea `clientRucOrDni`) |
| `supplierRucOrDni` | `string \| null` | `null` | `null` | ✅ Corregido en 0A (`resetTransactionToAdd()` ahora resetea `supplierRucOrDni`) |
| `description` | `string \| null` | `null` | `null` | Descripción del gasto (`labor`/`overhead`/`owner_draw`/`materials`) |
| `category` | `string \| null` | `null` | `null` | `'materials' \| 'labor' \| 'overhead' \| 'owner_draw'` |
| `subcategory` | `string \| null` | `null` | `null` | Ej: `'owner_salary'`, `'family_salary'`, `'personal_withdrawal'`, o taxonomía overhead |
| `expensePreset` | `string \| null` | `null` | `null` | `'owner_salary' \| 'family_salary' \| 'owner_draw' \| null` |
| `statementLine` | `string \| null` | `null` | `null` | Sobrescrito en `addTransaction` (`L1054`) por `classifyStatementLine(cleanTransaction)` |
| `amount` | `number \| null` | `0` | `0` | ✅ Unificado a `0` en 0A. En `income`/`materials` se recalcula antes de guardar |
| `notes` | `string \| null` | `null` | `null` | Notas adicionales |
| `expenseId` | `string \| null` | `null` | `null` | UUID en `expenses/{expenseId}` |
| `oldOrNewExpense` | `string \| null` | `null` | `null` | `'new' \| 'old'` |
| `materialItems` | `Array<Object>` | `[]` | `[]` | Ítems comprados en `category === 'materials'` |
| `materialItemsAndStockLogs` | `Array<Object>` | `[]` | `[]` | `[{ itemUuid, stockLogUuid }]` |
| `paylabor` | `string \| null` | `null` | `null` | `'DIRECT_SERVICE' \| 'PRODUCTION_SUPPORT' \| 'ADMIN_SUPPORT'` |
| `overheadUsage` | `string \| null` | `null` | `null` | `'PRODUCE' \| 'ADMIN' \| 'MIXED' \| 'LOGISTICS'` |
| `bucket` | `string \| null` | `null` | `null` | `'DIRECT_MATERIAL' \| 'COGS_RESALE' \| 'DIRECT_LABOR' \| 'MANUFACTURING_OH' \| 'OVERHEAD' \| null` |
| `splits` | `Array \| null` | `null` | `null` | `[{ bucket, amount, percentage }]` para `overheadUsage === 'MIXED'` |
| `fromAccount` | `string \| null` | `null` | `null` | `'cash' \| 'bank'` en `transfer` |
| `toAccount` | `string \| null` | `null` | `null` | `'cash' \| 'bank'` en `transfer` |
| `salesChannel` | `string` | `'LOCAL'` | `'LOCAL'` | `'LOCAL' \| 'TAKEAWAY' \| 'DELIVERY'` |
| `deliveryPlatform` | `string \| null` | `null` | `null` | `'rappi' \| 'pedidosya' \| 'ubereats' \| 'glovo' \| 'whatsapp' \| custom` |
| `deliveryPlatformName` | `string \| null` | `null` | `null` | Nombre display |
| `platformCommissionPct` | `number \| null` | `null` | `null` | Porcentaje `0..100` |
| `platformCommissionAmount` | `number` | `0` | `0` | `round2(itemsTotal * pct / 100)` |
| `deliveryCost` | `number` | `0` | `0` | Monto delivery WhatsApp Directo |
| `deliveryAddress` | `string` | `''` | `''` | Obligatorio en `DELIVERY` |
| `isDeliveryFree` | `boolean` | `false` | `false` | Si `true`, no se suma al `amount` cobrado al cliente |
| `packagingItems` | `Array<Object>` | `[]` | `[]` | `[{ productId, description, quantity, unit, costPerUnit, subtotal }]` |
| `packagingCost` | `number` | `0` | `0` | Suma de `packagingItems[].subtotal` |
| `packagingStockLogs` | `Array<Object>` | `[]` | `[]` | `[{ materialId, stockLogUuid, quantityUsed, description }]` |
| `isSubjectToDetraction` | `boolean` | `false` | `false` | Activo en `cooperativa_agricola` con `total > 700` |
| `detractionRate` | `number \| null` | `null` | `null` | Por defecto `1.5` (%) en UI |
| `detractionAmount` | `number` | `0` | `0` | `round2(totalAmount * rate / 100)` |
| `netAmount` | `number` | `0` | `0` | `round2(Math.max(0, totalAmount - detractionAmount))` |
| `detractionAccount` | `string` | `'detraction'` | `'detraction'` | Cuenta de detracción SPOT |
| `quoteId` | `string \| null` | `null` | `null` | Trazabilidad a cotización convertida |
| `deliveryCheck` | `Object \| null` | `null` | `null` | `{ qtyMatch, qualityOk, priceMatch }` en compras de materiales |
| `recurringId` | `string \| null` | `null` | `null` | ID de gasto recurrente (BA) |
| `recurringPeriod` | `string \| null` | `null` | `null` | Periodo del gasto recurrente |

**Campos adheridos dinámicamente (NO declarados en el estado inicial ni reseteados explícitamente en `resetTransactionToAdd`):**
- `supplierId`, `supplierName`, `supplierPhone` (mutados por `StepAttachSupplier.vue:313-341`).
- `acopioId` (flujo de acopios).
- `subsubcategory` (copiado desde `expenses/{id}` o calculado por `classifyOverhead()` en `transactionStore.js:741, 771`).
- `paymentDecision` (asignado a `'paid'` por `transactionFlowStore.js:104`).
- `cost`, `total` (leídos/escritos en helpers o en `transactionStore.js:1279`).
- `userId`, `registeredBy` (estampados en `addTransaction` `L345-350`).
- `expirationDays` (asignado por `StepAddQuotePreview.vue:215-226` para cotizaciones).

### 2.3 Esquema `itemToAddInTransaction` (`L116-134` vs `resetItemToAddInTransaction` `L1902-1935`)

- **Campos iniciales (`L116-134`)**: `description`, `quantity`, `price`, `oldOrNewProduct`, `selectedProductUuid`, `unit`, `stock`, `trackStock` (`true`), `proceedAnyway` (`false`), `composition`, `compositionStockValidation`, `type`, `hasVariants` (`false`), `variantId`, `variantLabel`, `variantSku`, `variantStock`.
- **Campos añadidos por `resetItemToAddInTransaction()` (`L1902-1935`) y `modifyItemToAddInTransaction()` (`L1798-1863`)**: `uuid`, `cost` (`0`), `costStructure` (`{ materials, mod, cif }`), `hasPresentations` (`false`), `presentations` (`[]`), `presentationId` (`null`), `presentationName` (`null`), `conversionFactor` (`1`), `baseQuantity` (`null`), `baseUnitCost` (`null`), `listPrice` (`null`), `discount` (`null`), `soldByAmount` (`null`), `marginCheck` (`null`).
- **Campos adicionales estampados al empujar a `transactionToAdd.items` en `addItemToTransaction()` (`L1985-2054`)**:
  - `baseQuantity`: `Math.round((presQty * factor + Number.EPSILON) * 100) / 100`
  - `quantityForStock`: si `trackStock && proceedAnyway`, `Math.min(baseQuantity, availableStock)`; si `trackStock`, `baseQuantity`.
  - `requestedQuantity`, `actualQuantity`: solo presentes cuando `trackStock && proceedAnyway`.
  - `cost`: congelado como `round2(baseUnitCost * factor)`, y `costStructure` escalado por `factor`.
  - `discount.total`: `round2(discount.amountPerUnit * presQty)` si existe `discount.amountPerUnit`.

### 2.4 Esquema `itemToAddInExpenseMaterial` (`L136-161` vs `resetItemToAddInExpenseMaterial` `L1937-1964`)

- **Estado inicial y reset (`L136-161`, `L1937-1964`)**: `description`, `quantity`, `cost`, `oldOrNewProduct`, `selectedProductUuid`, `productType` (`'RAW_MATERIAL'` en estado inicial y reset; ojo: `modifyItemToAddInExpenseMaterial` `L1876` usa fallback `'MERCH'`), `unit`, `stock`, `trackStock` (`true`), `hasVariants`, `variantId`, `variantLabel`, `variantSku`, `variantStock`, `hasPresentations`, `presentations`, `presentationId`, `presentationName`, `conversionFactor` (`1`), `isNewPresentationOnTheFly` (`false`), `presentationUsage` (`['buy']`), `baseQuantity`, `baseUnitCost`, `baseCost`.
- **Objeto normalizado en `transactionToAdd.materialItems[]` (`addMaterialItemToExpense` `L2073-2096`)**:
  `{ uuid, productId, description, quantity, unit, cost, totalCost, oldOrNewProduct, productType, variantId, variantLabel, variantSku, presentationId, presentationName, conversionFactor, isNewPresentationOnTheFly, presentationUsage, baseQuantity, baseUnitCost, stockLogId }`.

### 2.5 Enums en `apps/web/src/types/transaction.js` (`L1-101`)

- `PaymentMethods`: `CASH ('cash')`, `BANK ('bank')`, `YAPE ('yape')`, `PLIN ('plin')` (`L81-86`).
- `PaymentStatuses`: `PENDING ('pending')`, `PARTIAL ('partial')`, `COMPLETED ('completed')`, `REFUNDED ('refunded')` (`L88-93`). *(Nota: el JSDoc de `transactionStore.js:61` menciona `'written_off'` además de estos estados).*
- `TransactionTypes`: `INCOME ('income')`, `EXPENSE ('expense')`, `TRANSFER ('transfer')`, `PAYMENT ('payment')`, `REFUND ('refund')` (`L95-101`).

### 2.6 Documentos Resultantes en Firestore por Tipo

Todos los documentos en `businesses/{businessId}/transactions/{uuid}` creados vía `useTransaction.createTransaction()` (`useTransaction.js:12-38`) reciben `id: transaction.uuid` y `createdAt: serverTimestamp()`. Posteriormente `processTransactionBackground` añade `processingStatus` (`'completed' | 'partial_success' | 'failed'`) y `processingCompletedAt`.

| Tipo (`type`) | Colección Destino | Campos Clave Específicos del Documento | Origen / Función |
|---|---|---|---|
| `income` | `transactions/{uuid}` | `account`, `amount`, `items[]` (con `cost`, `costStructure`, `marginCheck`, `baseQuantity`), `itemsAndStockLogs[]`, `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `promisedPaymentDate`, `clientId`, `clientName`, `clientRucOrDni`, `salesChannel`, `deliveryPlatform`, `deliveryPlatformName`, `platformCommissionPct`, `platformCommissionAmount`, `deliveryCost`, `deliveryAddress`, `isDeliveryFree`, `packagingItems[]`, `packagingCost`, `packagingStockLogs[]`, `isSubjectToDetraction`, `detractionRate`, `detractionAmount`, `netAmount`, `detractionAccount`, `quoteId`, `statementLine: 'sales_revenue'`, `userId`, `registeredBy`, `processingStatus` | `addTransaction()` (`transactionStore.js:438-617, 822-1057`) |
| `expense` (`materials`) | `transactions/{uuid}` | `category: 'materials'`, `bucket` (`DIRECT_MATERIAL \| COGS_RESALE`), `amount`, `account`, `expenseId`, `oldOrNewExpense: 'new'`, `materialItems[]`, `materialItemsAndStockLogs[]`, `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `supplierId`, `supplierName`, `supplierRucOrDni`, `deliveryCheck`, `quoteId`, `statementLine: 'cogs_materials'` | `addTransaction()` (`L630-709, 877-1057`) |
| `expense` (`labor` / `overhead` / `owner_draw`) | `transactions/{uuid}` | `category` (`'labor' \| 'overhead' \| 'owner_draw'`), `subcategory`, `subsubcategory`, `expensePreset`, `description`, `amount`, `account`, `expenseId`, `oldOrNewExpense`, `paylabor`, `overheadUsage`, `bucket`, `splits`, `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `supplierId` (opcional en sueldos internos/retiro), `recurringId`, `recurringPeriod`, `statementLine` (clasificado por `classifyStatementLine`) | `addTransaction()` (`L710-800, 877-1057`) |
| `expense` (enlazado delivery) | `transactions/{uuid}` | `type: 'expense'`, `category: 'overhead'`, `subcategory` (`'platform_commission' \| 'delivery_cost'`), `bucket: 'OVERHEAD'`, `overheadUsage` (`'LOGISTICS'` en delivery propio; omitido en tx comisión), `amount`, `account`, `relatedTransactionId`, `isDeliveryCommission: true` o `isDeliveryCostExpense: true`, `expenseId`, `statementLine: 'opex_sales'`, `processingStatus: 'pending'` | `addTransaction()` (`L1080-1234`) |
| `transfer` | `transactions/{uuid}` | `type: 'transfer'`, `fromAccount` (`'cash' \| 'bank'`), `toAccount` (`'cash' \| 'bank'`), `amount`, `account: null`, `statementLine: 'other'`, `processingStatus: 'pending'` | `addTransaction()` (`L917-1058`) |
| `payment` | `transactions/{uuid}` | `uuid`, `type: 'payment'`, `amount`, `account`, `createdAt`, `relatedTransactionId`, `relatedTransactionTotal`, (`clientId`, `clientName` si `income`) o (`supplierId`, `supplierName` si `expense`), `previousBalance`, `newBalance`, `notes`, `registeredBy`, `businessId`, `userId` | `createPaymentTransaction()` (`L3365-3425`) |
| `refund` | `transactions/{uuid}` | `uuid`, `id`, `type: 'refund'`, `category: 'sale_refund'`, `subcategory: 'closed_day_reversal'`, `relatedTransactionId`, `relatedTransactionNumber`, `originalSaleDay`, `originalSaleAmount`, `amount`, `cashOut`, `bankOut`, `detractionOut`, `isSubjectToDetraction`, `cancelledBalance`, `account`, `clientId`, `clientName`, `items[]`, `returnStockLogs[]`, `reason`, `createdBy`, `createdAt`, `updatedAt` | CF `deleteSale` (Modo B `REFUND_NOTE`, `deleteSale.js`) |
| `opening` | `transactions/{uuid}` | `uuid`, `id`, `type: 'opening'`, `source`, `copilotMode`, `expectedCashBalance`, `expectedBankBalance`, `realCashBalance`, `realBankBalance`, `cashDifference`, `bankDifference`, `totalCash`, `totalBank`, `totalBalance`, `items: []`, `amount: 0`, `metadata: { day, triggerType }` | Apertura manual o automática |
| `closure` | `transactions/{uuid}` | `uuid`, `type: 'closure'`, `source`, `copilotMode`, `openingReference`, `initialCashBalance`, `initialBankBalance`, `totalIngresos`, `totalEgresos`, `ingresosCash/Bank`, `egresosCash/Bank`, `transferencias`, `ajustesApertura/Cierre`, `expectedCashBalance`, `expectedBankBalance`, `realCashBalance`, `realBankBalance`, `cashDifference`, `bankDifference`, `resultadoOperacional*`, `flujoNeto*`, `totalCash`, `totalBank`, `metadata` | Cierre manual, `scheduledAutoClose` o `lazyCloseIfNeeded` |
| `quote` | `quotes/{uuid}` | `uuid`, `quoteNumber` (`COT-YYYY-####`), `type: 'quote'`, `status: 'pending'`, `createdAt`, `expiresAt`, `year`, `expirationDays`, `clientId`, `clientName`, `items[]`, `total`, `amount`, `itemsCount`, `businessId`, `userId`, `convertedToTransactionId: null`, `convertedAt: null`, `notes` | `addQuote()` (`L3549-3651`) |
| `order` | `orders/{uuid}` | `uuid`, `orderNumber` (`ORD-YYYY-####`), `type: 'order'`, `status: 'inbox'`, `createdAt`, `year`, `salesChannel`, `deliveryAddress`, `deliveryPlatform*`, `deliveryCost`, `platformCommission*`, `isDeliveryFree`, `packagingCost`, `packagingItems[]`, `clientId`, `clientName`, `items[]`, `total`, `amount`, `itemsCount`, `businessId`, `userId`, `notes` | `addOrder()` (`L3699-3804`) |

### 2.7 Colecciones Secundarias en Firestore

Todas las rutas residen bajo `businesses/{businessId}/...` (salvo el log global de creación de negocio en `traceability_logs`):

| Colección / Subcolección | Ruta | Escritores | Campos Clave |
|---|---|---|---|
| **Transacciones** | `businesses/{id}/transactions/{uuid}` | `useTransaction.js`, `createPaymentTransaction`, CF `deleteSale`, CF `processTransactionBackground` (`processingStatus`, `processingCompletedAt`, `processingErrors`) | Documento principal de operación |
| **Gastos** | `businesses/{id}/expenses/{expenseId}` | `useExpenses.js`, CF `classifyExpenseOnCreate` | **Materials**: `uuid`, `description`, `category: 'materials'`, `bucket`, `amount`, `date`, `account`, `transactionRef`, `materialItems[]`, `productIds[]`, `metadata: { totalItems, uniqueProducts }`. **Labor/Overhead**: `uuid`, `description`, `category`, `subcategory`, `subsubcategory`, `bucket`, `paylabor`, `overheadUsage`, `splits`, `logs[]`, `metadata: { totalSpent, occurrences, lastUsedAt, averageAmount }`, `classificationSource` (`'local_rules' \| 'pending_ai' \| 'ai'`) |
| **Productos** | `businesses/{id}/products/{productId}` | `useInventory.js`, `inventoryStore.js` | `description`, `price`, `cost`, `costMethod: 'weighted_average'`, `costStructure: { materials, mod, cif, updatedAt }`, `stock`, `unit`, `type` (`MERCH \| PRODUCT \| RAW_MATERIAL \| SERVICE`), `trackStock`, `variantCombos[]`, `stockSummary`, `presentations[]`, `composition[]`, `deliveryConfig: { packaging, packagingTotalCost }`, `lastSaleAt` |
| **Kardex (StockLog)** | `businesses/{id}/products/{productId}/stockLog/{logId}` | `useInventory.createStockLog` | `uuid`, `quantity` (en unidad base), `quantityDeducted` (capped a stock real en salidas), `type` (`sell \| buy \| production_out \| production_in \| return \| waste \| usage \| count \| return_to_supplier`), `variantId`, `variantLabel`, `variantSku`, `presentationId`, `presentationName`, `presentationQty`, `conversionFactor`, `cost`, `price`, `transactionId`, `supplierId`, `supplierName`, `isAcopio`, `acopioId`, `createdAt` |
| **PurchaseLogs** | `businesses/{id}/products/{productId}/purchaseLogs/{logId}` | `useExpenses.createPurchaseLogs` | `uuid`, `date`, `quantity`, `cost`, `unit`, `total`, `expenseRef`, `account`, `transactionRef`, `businessId`, `createdAt` |
| **Clientes** | `businesses/{id}/clients/{clientId}` | `clientStore.js`, CF `processTransactionBackground` | `totalPurchases`, `pendingBalance`, `transactionCount`, `lastPurchase`, `updatedAt` (excluye ventas `status === 'refunded'`) |
| **Proveedores** | `businesses/{id}/suppliers/{supplierId}` | `supplierStore.js`, `useSupplierStore().updateSupplierMetadata`, CF `processTransactionBackground` | `totalExpenses`, `pendingBalance`, `transactionCount`, `lastExpense`, `updatedAt` (nota: CF solo consulta `type == 'expense'`, no `payment`) |
| **Resúmenes Diarios** | `businesses/{id}/dailySummaries/{day}` | CF `onTransactionWrite` (`sharedComputed.upsertDailySummary`) | `day`, `hasOpening`, `hasClosure`, `hasTxn`, `openingData`, `totals: { income, expense, net, transfers, adjustments, refunds }`, `refunds: { total, cash, bank, detraction, count }`, `byAccount: { cash, bank }`, `transfers: { cash, bank }`, `adjustments: { opening, closure, total }`, `balances: { initial, expected, actual }`, `operational: { result, resultCash, resultBank, flowCash, flowBank }`, `lastUpdated` |
| **Trazabilidad** | `businesses/{id}/traceability_logs/{autoId}` | `traceabilityCore.js` (`L690`) | `traceId`, `sessionId`, `timestamp`, `userId`, `businessId`, `operation`, `entityType`, `entityId`, `previousState`, `newState`, `changes`, `technicalContext`, `operationChain`, `relationships`, `metadata`, `aiAnalysis`, `technical` |
| **Eventos Analytics** | `businesses/{id}/analyticsEvents/{businessId}:{dayId}:{eventName}:automatic` | CF `onStreakUpdated` (`analyticsHelper.js:41-67`) | `eventName` (`'streak_extended' \| 'streak_broken'`), `params`, `sentAt`, `eventId` (solo producción, no emulador) |

---

## 3. Paso a Paso 1-2-3 Exacto por Flujo

### 3.0 Matriz Maestra de Validación (`NavigationBtnBARB.vue:95-419`)

`isNextButtonEnabled` evalúa `flow.currentStepConfig?.label` (`NavigationBtnBARB.vue:95-328`):

| Step Label | Componente | Condición Exacta para Habilitar Siguiente / Finalizar |
|---|---|---|
| `Tipo de transacción` | `StepIncomeOrExpense.vue` | `transactionData.type !== null && transactionData.type !== undefined` (`L108-112`) |
| `Tipo Egreso` | `StepExpenseType.vue` | `transactionData.category !== null && transactionData.category !== undefined` (`L114-118`) |
| `Cuenta` | `StepCashOrBank.vue` | `transactionData.account !== null && transactionData.account !== undefined` (`L120-125`). En ruta `AddStock`, `StepCashOrBank.vue:198-228` además bloquea botones si `expectedBalance < quantity * cost` |
| `Detalles ingreso` / `Detalles pedido` / `Detalles cotización` | `StepAddIncomeDetails.vue` | `transactionData.items?.length > 0` (`L127-139`). Guardas por ítem en `StepAddIncomeDetails.canAddProduct` (`L934-941`): `description`, `quantity > 0`, `price \|\| cost`, `!isBlockedByPolicy` (MarginGuard), y `(!hasStockWarning \|\| proceedAnyway)` |
| `Detalles egreso` (`materials`) | `StepAddExpenseDetails.vue` | `materialItems?.length > 0 && amount > 0` (`L143-148`) |
| `Detalles egreso` (`labor` / `overhead` / `owner_draw`) | `StepAddExpenseDetails.vue` | `baseValid` (`description.trim() !== ""`, `amount > 0`, `category != null`). En `labor` si `oldOrNewExpense === 'new'` o `subcategory` en `['owner_salary','family_salary']`: exige `paylabor != null`. En `overhead` si `oldOrNewExpense === 'new'`: exige `overheadUsage != null` (y si `'MIXED'`, `splits?.length > 0`). (`L150-194`) |
| `Detalles transferencia` | `StepTransferDetails.vue` | `fromAccount && toAccount && amount != null && amount > 0 && fromAccount !== toAccount` (`L197-205`). El tope por saldo vive en `StepTransferDetails.vue:237-277` |
| `Canal de venta` | `StepSalesChannel.vue` | `LOCAL` o `TAKEAWAY`: `true`. `DELIVERY`: `deliveryPlatform !== null && platformCommissionPct !== null && platformCommissionPct >= 0` (`L295-305`) |
| `Método de pago` (Income y Expense) | `StepPaymentMethod.vue` / `StepPaymentMethodExpense.vue` | Si `paymentStatus === 'completed'`: `account != null \|\| payments?.length > 0`. Si `'pending'` o `'partial'`: `payments?.length > 0 && totalPaid >= 0 && totalPaid < getTransactionToAddTotal()` (`L217-242`) |
| `Adjuntar cliente` | `StepAttachClient.vue` | Si `salesChannel === 'DELIVERY'`: `clientId != null && clientId !== 'anonymous-client' && deliveryAddress.trim() !== ""`. Si `paymentStatus === 'pending' \|\| 'partial'`: `clientId != null`. Otro caso: `true` (`L244-271`) |
| `Adjuntar proveedor` | `StepAttachSupplier.vue` | Si `route.name !== 'AddStock'` y (`category === 'owner_draw'` o `subcategory` en `['owner_salary','family_salary','personal_withdrawal']`): `true`. Otro caso: `supplierId != null` (`L273-293`) |
| `Preview ingreso` / `Preview pedido` / `Preview cotización` / `Preview egreso` / `Preview transferencia` | `Step*Preview.vue` | Siempre `true` (`L210-215, L307-315`) |

> [!NOTE]
> **Actualización Fase 0A:**
> 1. `getTransactionToAddTotal()` ahora suma `items` + `packagingCost` + `deliveryCost` (WhatsApp no gratis) y `materialItems` en `expense/materials` con `round2`/`addMoney`.
> 2. `setPaymentInfo()` sincroniza `account = paymentMethod` también en pagos parciales/crédito.
> 3. `StepAddIncomePreview.vue` corrige `'credit'` → `'pending'` y aplica `round2` en `getItemsSubtotal()` y `getTotal()`.
> 4. `addItemToTransaction()` y `transactionRunner.js` conservan `item.baseQuantity` a **3 decimales** (`toBaseQuantity`), mientras Kardex (`createStockLog`) continúa usando `roundStock()` (**2 decimales**).
> 5. `createPaymentTransaction()` hace fallback a `getTransactionByID()` en Firestore cuando la transacción no está en memoria.
> *(Sigue pendiente: el caso huérfano `'Decisión de pago'` y las ramas `'quote'`/`'order'` en `defineDynamicSteps()`).*

---

### 3.1 Flujo A: Venta / Ingreso (`income`)

1. **Entrada (`BasicAccountingRecordsWrapper.vue:19-50` y `StepIncomeOrExpense.vue:124-128`)**:
   - Si viene `?type=income`, resetea `transactionToAdd`, asigna `type = 'income'`, ejecuta `flow.defineDynamicSteps('income')` y salta directo al Paso 1.
   - `defineDynamicSteps('income')` (`transactionFlowStore.js:93-124`) muta `transactionToAdd`: `salesChannel = 'LOCAL'`, `paymentDecision = 'paid'`, `type = 'income'`. Omite `StepSalesChannel` si `business.industry === 'cooperativa_agricola'`.
2. **Paso 1 — Productos (`StepAddIncomeDetails.vue` + `SearchProductAsync.vue`)**:
   - Selección existente (`SearchProductAsync.vue:309-332` -> `modifyItemToAddInTransaction`, `transactionStore.js:1798-1863`): carga `uuid`, `cost`, `costStructure`, `stock`/`variantStock`, `composition`, `presentations`, eligiendo presentación por defecto (`isBase` o primera `'sell'`).
   - Producto nuevo (`SearchProductAsync.vue:272-286` y `selectNewIncomeItemType` `L688-708`): `oldOrNewProduct = 'new'`, `type` (`MERCH | PRODUCT | SERVICE`), `unit`, `trackStock`.
   - Presentación, granel (`onMontoTargetInput`), descuentos (`applyDiscount`), validación de margen (`MarginGuard.vue` / `evaluateMargin`) y stock/composición (`useCompositionStockValidation` + `proceedAnyway`).
   - `handleAddProduct` (`L978-995`) -> `addItemToTransaction()` (`transactionStore.js:1985-2054`) congela `cost`, escala `costStructure`, calcula `baseQuantity` y `quantityForStock`, agrega a `transactionToAdd.items` y resetea `itemToAddInTransaction`.
3. **Paso 2 — Canal de Venta y Empaques (`StepSalesChannel.vue`)** *(omitido en `cooperativa_agricola`)*:
   - `syncToStore()` (`L431-449`) muta `salesChannel`, `deliveryPlatform`, `deliveryPlatformName`, `platformCommissionPct`, `platformCommissionAmount`, `deliveryCost`, `isDeliveryFree`, `packagingItems`, `packagingCost`.
   - Para `TAKEAWAY` o `DELIVERY`, `calculatePackaging()` (`L451-501`) consulta cada producto en Firestore para agregar sus envases (`deliveryConfig.packaging`).
4. **Paso 3 — Método de Pago y Detracción (`StepPaymentMethod.vue:447-676`)**:
   - Calcula `totalAmount = round2(itemsSum + packagingCost + (!isDeliveryFree && whatsapp ? deliveryCost : 0))`.
   - Evalúa SPOT (`isSubjectToDetraction` si `cooperativa_agricola` y `totalAmount > 700`).
   - Llama `setPaymentInfo(selectedMethod, isPartial, amount, detractionData)` (`transactionStore.js:3181-3248`) y asigna `promisedPaymentDate` si parcial/crédito (`isPremium`).
5. **Paso 4 — Cliente (`StepAttachClient.vue:396-584`)**:
   - Obligatorio no-anónimo si `DELIVERY` (con `deliveryAddress` no vacío); obligatorio (cualquier `clientId != null`) si pago parcial/crédito; auto-asigna `ANONYMOUS_CLIENT_ID` (`'anonymous-client'`) en otro caso.
   - `setClientInfo` muta `clientId`, `clientName`, `clientRucOrDni`; `deliveryAddress` sincroniza con `clientStore.updateClient` (debounce 1s).
6. **Paso 5 — Preview y Finalización (`StepAddIncomePreview.vue` + `NavigationBtnBARB.finalizarRegistro()`)**:
   - Preview de solo lectura *(bug UI en `L57-62`: compara `getPaymentStatus() === 'credit'` en vez de `'pending'`, mostrando "Pago Parcial" en crédito total; `L440-446` `getTotal()` no aplica `round2`)*.
   - `NavigationBtnBARB.finalizarRegistro()` (`L421-566`) llama `transactionStore.addTransaction()` (o `addOrder`/`addQuote`), y si había `orderId` o `recurringId`, marca pedido completado o gasto recurrente pagado.
7. **Ejecución Interna de `addTransaction()` (`transactionStore.js:337-617, 822-1283`)**:
   - Estampa `userId`, `registeredBy`, recalcula `amount`, crea `payments[0]` si vacío, calcula `paymentStatus`/`totalPaid`/`balance`, asigna `uuid` y empuja `optimisticTransaction` a `transactionsInStore` (`localUpdate`).
   - Dentro de `remoteUpdate()`:
     1. Clona `transactionSnapshot` (`L419`).
     2. Ejecuta `Promise.all` por cada ítem (`L462-547`): en paralelo corre `createStockLog(itemBase, 'sell')` y `processCompositionStockLogs(...)`. Guarda `itemsAndStockLogs`.
     3. Si `DELIVERY` o `TAKEAWAY` con `packagingItems.length > 0` (`L551-599`): `createStockLog(pkg, 'sell')` por cada envase. Guarda `packagingStockLogs`.
     4. Calcula `platformCommissionAmount` (`L602-617`).
     5. Normaliza `payments`, `paymentStatus`, `clientId` (`L822-874`), limpia `undefined -> null`, asegura `costStructure`, asigna `processingStatus = 'pending'` y `statementLine = classifyStatementLine(...)` (`L1051-1054`).
     6. Escribe `businesses/{businessId}/transactions/{uuid}` vía `createTransaction` (`L1057`).
     7. Si `DELIVERY && platformCommissionAmount > 0` (`L1080-1155`): crea/reutiliza expense `"Comisión <Plataforma>"` y crea segunda transacción `expense` (`isDeliveryCommission: true`, `statementLine: 'opex_sales'`).
     8. Si `DELIVERY && deliveryPlatform === 'whatsapp' && deliveryCost > 0` (`L1158-1234`): crea/reutiliza expense `"Pago de Delivery (Logística)"` y crea transacción `expense` (`isDeliveryCostExpense: true`, `overheadUsage: 'LOGISTICS'`, `statementLine: 'opex_sales'`).
8. **Cloud Functions Post-Escritura**:
   - `processTransactionBackground` (`processTransactionBackground.js`): actualiza `clients/{clientId}` (si `clientId !== 'anonymous'`), marca `quotes/{quoteId}` como `'converted'` si existe `quoteId`, y escribe `processingStatus: 'completed' | 'partial_success'` en la transacción.
   - `onTransactionWrite` (`onTransactionWrite.js`): se ejecuta al crear y nuevamente al actualizar `processingStatus`; recalcula el día completo vía `sharedComputed.getDayAggregates` -> `dailySummaries/{day}` y actualiza `streak` si `agg.hasOpening && agg.hasTxn`.

---

### 3.2 Flujo B: Gasto Materiales / Insumos (`expense` / `materials`)

1. **Paso 0 y 1 (`StepIncomeOrExpense.vue` -> `StepExpenseType.vue:195-211`)**:
   - `type = 'expense'`, `setExpenseCategory('materials')`, resetea `subcategory`, `expensePreset`, `statementLine`.
2. **Paso 2 — Detalles de Compra (`StepAddExpenseDetails.vue` + `SearchProductForExpenseAsync.vue`)**:
   - `watch(category)` (`L2329-2353`) asigna `transactionToAdd.bucket = classifyMaterials(businessType)` (`'COGS_RESALE'` para `RETAIL`, `'DIRECT_MATERIAL'` para el resto).
   - `SearchProductForExpenseAsync.vue` (`L163-237`) busca ítems con `trackStock === true` (desplegando `variantCombos` activos) y muta `itemToAddInExpenseMaterial` directamente (`oldOrNewProduct: 'new' | 'old'`, `productType: 'RAW_MATERIAL' | 'MERCH'`).
   - Selección de presentación o empaque "La Casera" (`PURCHASE_PACKAGE_PRESETS` o `+ Otro empaque`), cálculo de `baseQuantity` y `baseUnitCost`, alerta de variación de costo `>= 5%` y umbral `purchaseQuoteThreshold` (`businessProfile`).
   - `handleAddMaterial` (`L1972-2033`) llama `addMaterialItemToExpense()` (`transactionStore.js:2056-2117`), empuja a `materialItems[]` y `watch(getMaterialsTotal)` actualiza `transactionToAdd.amount`. Opcionalmente registra `quoteId`, `deliveryCheck` y `notes`.
3. **Paso 3 — Método de Pago (`StepPaymentMethodExpense.vue:339-496`)**:
   - Calcula `totalAmount` desde `materialItems`. Permite `'complete'` (si saldo alcanza), `'partial'` (si `0 < partialAmount <= activeBalance`) o `'credit'` (`paid = 0`). Llama `setPaymentInfo(selectedMethod, isPartial, paid)`.
4. **Paso 4 — Proveedor (`StepAttachSupplier.vue:313-341`)**:
   - **Obligatorio** (`supplierId != null`). Asigna `supplierId`, `supplierName`, `supplierPhone`, `supplierRucOrDni`.
5. **Paso 5 — Preview y `addTransaction()` (`transactionStore.js:630-709, 877-1069`)**:
   - Pre-calcula `amount` y asigna `uuid`.
   - En `remoteUpdate()`:
     1. Llama `inventoryStore.addMaterialItemsToInventoryForPurchase(materialItems, transactionId)` (`inventoryStore.js:163-390`): crea productos nuevos (con `stock: 0` previo) o agrega presentaciones on-the-fly, crea `stockLog` tipo `'buy'` y recalcula `stock` y `cost` por **CPP**.
     2. Mapea `productId` y `stockLogId` en `materialItems[]` y construye `materialItemsAndStockLogs[]`.
     3. Crea documento `expenses/{uuid}` vía `useExpenses.createExpenseWithLog` (`useExpenses.js:111-169`, `category: 'materials'`, `bucket`) + subcolección `products/{productId}/purchaseLogs/{logId}`.
     4. Sincroniza `transactionToAdd.value.expenseId` y `oldOrNewExpense = 'new'` (`L939-940`), genera `payments[0]` si vacío, asigna `statementLine = 'cogs_materials'` y escribe `transactions/{uuid}` (`L1057`).
     5. Fire-and-forget `useSupplierStore().updateSupplierMetadata(supplierId)` (`L1061-1069`).
6. **Cloud Functions Post-Escritura**:
   - `processTransactionBackground`: recalcula `suppliers/{supplierId}` (`totalExpenses`, `pendingBalance`, `transactionCount`, `lastExpense`) y escribe `processingStatus`.
   - `onTransactionWrite`: actualiza `dailySummaries/{day}` (`amountPaid` por `payments[0]` dentro de 15 min o `amount` si contado; `0` si `pending`).
   - `classifyExpenseOnCreate`: se dispara en `expenses/{expenseId}`, pero **salta inmediatamente** porque `category !== 'overhead'`.

---

### 3.3 Flujo C: Gasto Labor / Sueldos (`expense` / `labor`)

1. **Paso 1 (`StepExpenseType.vue`)**: `type = 'expense'`, `category = 'labor'`.
2. **Paso 2 (`StepAddExpenseDetails.vue:2120-2221, 1585-1660`)**:
   - Subflujos vía `selectLaborRecipient(recipient)`:
     - **`owner_salary`**: `subcategory = 'owner_salary'`, `expensePreset = 'owner_salary'`, `oldOrNewExpense = 'new'`, `description = 'Salario del dueño'`, pre-llena `amount` desde `settings/businessProfile.ownerSalaryAmount` si existe.
     - **`family_salary`**: `subcategory = 'family_salary'`, `expensePreset = 'family_salary'`, `oldOrNewExpense = 'new'`, `description = 'Salario familiar: <nombre>'` o `'Salario de los familiares'`.
     - **`other`**: limpia `subcategory`/`expensePreset`; usa `SearchExpenseAsync` (`category='labor'`, `excludeSubcategories=['owner_salary','family_salary']`). Si es `'old'`, `handleExpenseSelected` copia `category`, `subcategory`, `subsubcategory`, `paylabor`, `overheadUsage`, `statementLine`, `bucket`, `splits`.
   - Rol de planilla (`selectPayLaborRole`, `L2120-2128`): asigna `paylabor` (`DIRECT_SERVICE | PRODUCTION_SUPPORT | ADMIN_SUPPORT`) y `bucket = classifyPayroll(businessType, role)`. En `RETAIL`, `applySingleVisiblePayLaborIfApplicable` (`L2130-2136`) auto-asigna `ADMIN_SUPPORT -> OVERHEAD`.
3. **Paso 3 (`StepPaymentMethodExpense.vue`)**: pago completo, parcial o crédito (devengado permitido sin saldo).
4. **Paso 4 (`StepAttachSupplier.vue:221-228`)**:
   - `owner_salary` y `family_salary`: proveedor **opcional** (`isInternalOwnerOrFamilyTx = true`).
   - `other`: proveedor **obligatorio** (`supplierId != null`).
5. **Paso 5 y `addTransaction()` (`transactionStore.js:710-819, 877-1069`)**:
   - Si `oldOrNewExpense === 'old'`: agrega nuevo log a `expenses/{expenseId}`, actualiza metadata y copia clasificación faltante desde `getExpenseById(expenseId)`.
   - Si `'new'`: crea `expenses/{expenseId}` vía `createExpenseWithLog` con `bucket`, `paylabor`, `logs: [firstLog]`.
   - `classifyStatementLine` asigna `'opex_fixed'` para `owner_salary`/`family_salary`/`ADMIN_SUPPORT`, o `'cogs_labor'` para `DIRECT_SERVICE`/`PRODUCTION_SUPPORT`.
   - Escribe `transactions/{uuid}` y dispara `processTransactionBackground` + `onTransactionWrite`.

---

### 3.4 Flujo D: Gasto Overhead / Generales (`expense` / `overhead`) y Retiro del Dueño (`owner_draw`)

#### Variante D1: Overhead / Generales (`category = 'overhead'`)
1. **Paso 1 (`StepExpenseType.vue`)**: `category = 'overhead'`.
2. **Paso 2 (`StepAddExpenseDetails.vue:1227-1296, 1585-1660, 2227-2326`)**:
   - Usa `SearchExpenseAsync` (`category='overhead'`). Si elige existente (`oldOrNewExpense === 'old'`), hereda clasificación contable de `expenses/{expenseId}`.
   - Si es nuevo (`oldOrNewExpense === 'new'` y `amount > 0`), `selectOverheadUsage(usage)` asigna:
     - `'PRODUCE'` *(oculto si `businessType === 'RETAIL'`)* -> `bucket = 'MANUFACTURING_OH'`, `splits = null`.
     - `'ADMIN'` -> `bucket = 'OVERHEAD'`, `splits = null`.
     - `'MIXED'` -> `bucket = null`, `splits = [{ bucket: 'MANUFACTURING_OH', amount, percentage }, { bucket: 'OVERHEAD', amount, percentage }]` inicializado con `suggestSplit(businessType, description)`.
   - **Hallazgo crítico UI**: En `StepAddExpenseDetails.vue:1241-1296` solo existen botones para `'PRODUCE'` y `'ADMIN'` en el `<template>`; el botón `'MIXED'` no está renderizado, por lo que `splits` es inalcanzable desde la UI para gastos nuevos de overhead aunque el handler y validador (`L2587-2590`) existen en el script.
3. **Paso 3 y 4**: Pago (`StepPaymentMethodExpense`) y Proveedor **obligatorio** (`StepAttachSupplier`).
4. **Paso 5, `addTransaction()` y Clasificación Híbrida (Local + IA)**:
   - En `addTransaction` (`L765-776`), si `oldOrNewExpense !== 'old'`, ejecuta `classifyOverhead(description)`: si hace match con las 17 reglas regex de `overheadTaxonomy.js`, estampa `subcategory` y `subsubcategory` en `transactionSnapshot`.
   - Luego `createExpenseWithLog` (`useExpenses.js:208-235`) vuelve a ejecutar `classifyOverhead(description)` sobre el documento `expenses/{expenseId}`: si hace match marca `classificationSource: 'local_rules'`; si no, marca `classificationSource: 'pending_ai'`.
   - `classifyStatementLine` asigna `statementLine` en `transactions/{uuid}` (prioridad: `loan_principal` > `capex` > `depreciation` > `tax` > `financial` > `opex_sales` > `cogs_cif` > `mixed` > `opex_fixed`).
   - En Firestore, si `expenses/{expenseId}` quedó con `classificationSource: 'pending_ai'`, **Cloud Function `classifyExpenseOnCreate`** llama a Grok (`grok-3-mini`, confianza `>= 0.70`) y actualiza `expenses/{expenseId}` (nota: **no** actualiza retrospectivamente la transacción en `transactions/{uuid}`).

#### Variante D2: Retiro del Dueño (`category = 'owner_draw'`)
1. **Paso 1 (`StepExpenseType.vue:214-234`)**: `selectOwnerFamilyPreset('owner_draw')` fija `expensePreset = 'owner_draw'`, `category = 'owner_draw'`, `subcategory = 'personal_withdrawal'`, `statementLine = 'owner_draw'`.
2. **Paso 2 (`StepAddExpenseDetails.vue:2441-2449, 1493-1500`)**: `onMounted` fuerza `oldOrNewExpense = 'new'`, descripción por defecto `'Retiro personal del dueño'` (o `'Retiro personal: <razón>'`). `bucket`, `paylabor` y `overheadUsage` permanecen `null`.
3. **Paso 3 y 4**: `StepPaymentMethodExpense` y `StepAttachSupplier` (proveedor **opcional**).
4. **Paso 5 y `addTransaction()`**: Ejecuta el mismo bloque `else` de `expense` (`L710-800`), crea `expenses/{id}` nuevo con `category: 'owner_draw'`, `subcategory: 'personal_withdrawal'`, y guarda `transactions/{uuid}` con `statementLine: 'owner_draw'`.

---

### 3.5 Flujo E: Transferencia (`transfer`)

1. **Entrada y Paso 0 (`StepIncomeOrExpense.vue`)**: `type = 'transfer'`. `defineDynamicSteps('transfer')` carga `[StepIncomeOrExpense, StepTransferDetails, StepTransferPreview]`.
2. **Paso 1 (`StepTransferDetails.vue:237-321`)**:
   - Carga `accountsBalanceStore.loadFromDailySummary()`. Por defecto `fromAccount = 'cash'`, `toAccount = 'bank'`.
   - `watch(amount)` limita `amount <= maxAmount` (`expectedFinalCash` o `expectedFinalBank`).
   - `watch(fromAccount)` / `watch(toAccount)` invierte automáticamente la cuenta opuesta si coinciden. **Nota**: `transactionToAdd.account` permanece `null`.
3. **Paso 2 (`StepTransferPreview.vue:150-159`) + `addTransaction()`**:
   - Preview valida `isTransferValid`. `addTransaction()` salta los bloques `income`, `expense` y `payments`, asigna `statementLine: 'other'` y `processingStatus: 'pending'`, y escribe `businesses/{businessId}/transactions/{uuid}` (`L917-1058`).
4. **Cloud Functions**:
   - `onTransactionWrite` -> `sharedComputed.js:352-369, 399-400`: suma `totalTransferencias`, calcula `efectoTransferenciasEnCash` / `Bank` (solo mapea strings exactos `'cash'` y `'bank'`) y actualiza `balances.expected` en `dailySummaries/{day}`. `hasTxn` no cambia por transferencias.

---

### 3.6 Flujos Complementarios: `payment`, `quote` y `order`

- **Cobro/Pago posterior (`type: 'payment'`, `transactionStore.createPaymentTransaction` `L3258-3455`)**: Verifica apertura de caja, busca `originalTransaction` **solo en `transactionsInStore`**, valida con `validateNewPayment`, y ejecuta un `writeBatch` atómico creando `transactions/{paymentUuid}` (`type: 'payment'`), actualizando `payments[]`/`paymentStatus`/`totalPaid`/`balance` en la transacción original, y actualizando `acopios/{acopioId}` si aplica. En `onTransactionWrite`, el update de `payments[]` en el `income` original es ignorado (`isPaymentArrayUpdate`), mientras que el nuevo doc `type: 'payment'` impacta caja hoy (como ingreso si no tiene `supplierId`, o como egreso si tiene `supplierId`).
- **Cotización (`quote`) y Pedido (`order`)**: Se construyen usando los pasos de `income`. `NavigationBtnBARB.finalizarRegistro()` invoca `addQuote(expirationDays || 15)` o `addOrder()`, escribiendo en `quotes/{uuid}` u `orders/{uuid}` sin mover caja ni stock. Cuando un pedido o gasto recurrente se convierte a transacción real, `NavigationBtnBARB` (`L511-535`) llama a `useOrders().updateOrderStatus(orderId, 'completed')` o `usePlanning().markRecurringPaid(recurringId, recurringPeriod)`.

---

## 4. Empaques, Presentaciones, Canal de Venta y Paquetería/Delivery

### 4.1 Presentaciones y Multi-Empaque

#### En Ventas (`StepAddIncomeDetails.vue` y `transactionStore.js`)
- **Selección y factor**: `sellPresentations` filtra `presentations` con `isActive !== false && (!p.usage || p.usage.includes('sell'))` (`StepAddIncomeDetails.vue:727-733`). Al elegir una presentación (`selectPresentation` `L840-851`), se asignan `presentationId`, `presentationName`, `conversionFactor = Number(pres.factor || 1)`, `price = listPrice = Number(pres.price || item.price || 0)`, y se limpia cualquier descuento previo.
- **Venta a granel por monto (`allowSellByAmount`)**: Permitida cuando `currentPresentation.allowSellByAmount` es `true` (en fallback `pres_base`, equivale a `isFractionalUnit(item.unit)` para `'kg' | 'lt' | 'm'`). `onMontoTargetInput()` (`L861-868`) llama a `quantityFromAmount({ amount, unitPrice })` (`presentationMath.js:152-171`):
  - `target = round2(amount)`
  - `quantity = roundStock(target / unitPrice)` *(2 decimales)*
  - `adjustedPrice = quantity > 0 ? round2(target / quantity) : 0` (reajusta precio unitario para que `quantity * adjustedPrice` cuadre con el monto objetivo)
  - Mutación: `item.quantity = quantity`, `item.price = adjustedPrice`, `item.soldByAmount = target`.
- **Costo congelado y descuentos**: `addItemToTransaction()` (`transactionStore.js:2017-2039`) congela `cost = round2(baseUnitCost * factor)`, escala `costStructure.{materials, mod, cif}` por `factor`, y calcula `discount.total = round2(discount.amountPerUnit * presQty)`.
- **Discrepancia 2 vs 3 decimales en `baseQuantity`**:
  - En UI (`StepAddIncomeDetails.vue:780, 958` y `StepAddExpenseDetails.vue`), `toBaseQuantity(qty, factor)` (`presentationMath.js:115-119`) usa **`roundToDecimals(qty * f, 3)` (3 decimales)** (p. ej. `0.125 kg` o factores fraccionarios de 3 decimales).
  - En `addItemToTransaction()` (`transactionStore.js:1998`), `item.baseQuantity` se calcula con `Math.round((presQty * factor + Number.EPSILON) * 100) / 100` **(2 decimales)** sin llamar a `toBaseQuantity`. Luego `createStockLog` aplica `roundStock()` (también 2 decimales). Si se vende una cantidad con 3 decimales en unidad base, la UI valida a 3 decimales pero el store y el `stockLog` redondean a 2.

#### En Compras ("La Casera" — `StepAddExpenseDetails.vue` e `inventoryStore.js`)
- Para ítems nuevos: permite `purchaseMode = 'unit'` (`factor = 1`) o `'package'` con presets (`PURCHASE_PACKAGE_PRESETS` en `presentations.js:71-105`, nombre personalizado y `factor > 0 && factor !== 1`).
- Para ítems existentes: filtra presentaciones por `!p.usage || p.usage.includes('buy')` o permite `+ Otro empaque` (`isNewPresentationOnTheFly = true`). Al cambiar de presentación, recalcula `cost = round2(baseCost * factor)` (`StepAddExpenseDetails.vue:1909-1912`).
- `handleAddMaterial` y `addMaterialItemToExpense` (`transactionStore.js:2056-2117`) calculan `baseQuantity = toBaseQuantity(qty, factor)` y `baseUnitCost = toBaseUnitCost(cost, factor) = round2(cost / factor)`.
- En `addMaterialItemsToInventoryForPurchase()` (`inventoryStore.js:163-390`), si `isNewPresentationOnTheFly && isPres` sobre un producto `'old'`, la nueva presentación se agrega permanentemente a `products/{productId}.presentations` vía `updateProduct`.

### 4.2 Envases y Empaques (`TAKEAWAY` y `DELIVERY`)

- **Configuración por producto**: Cada producto en `products/{id}` puede almacenar `deliveryConfig.packaging` (array de `{ productId, description, quantity, unit, costPerUnit }`) y `deliveryConfig.packagingTotalCost` (`useInventory.js:1246-1260`).
- **Cálculo en UI (`StepSalesChannel.vue:451-501`)**: Al seleccionar `'TAKEAWAY'` o `'DELIVERY'`, `calculatePackaging()` recorre `transactionToAdd.items` (ignorando `oldOrNewProduct === 'new'`), consulta `getProductById(item.uuid || item.selectedProductUuid)`, acumula cada envase multiplicado por `item.quantity` (`round2(pkg.quantity * item.quantity)`), y escribe `packagingItems[]` y `packagingCost = round2(sum(subtotal))` en `transactionToAdd`. Si cambia a `'LOCAL'`, limpia ambos campos (`L504-529`).
- **Descuento en Inventario (`transactionStore.js:550-599`)**: En `addTransaction()` (`remoteUpdate`), después de procesar `items[]` y antes de `createTransaction`, si `(salesChannel === 'DELIVERY' || salesChannel === 'TAKEAWAY') && packagingItems.length > 0`, busca cada envase en `products/{pkg.productId}` y crea un `stockLog` tipo `'sell'` con `quantity: roundStock(pkg.quantity)` y **`trackStock: true` forzado** (registrado en `packagingStockLogs`). Si el envase no existe en inventario o falla individualmente, captura el error y continúa sin abortar la venta.

### 4.3 Plataformas de Delivery, Comisiones, Envío Propio y Egresos Enlazados

- **Configuración (`useBusinessSettings.js:295-319`)**: `getDeliveryPlatforms(businessId)` lee `businesses/{businessId}/settings/config.deliveryPlatforms`. Si no existe o está vacío, usa el fallback por defecto: `rappi` (`30%`), `pedidosya` (`25%`), `ubereats` (`30%`), `glovo` (`28%`) y `whatsapp` (`0%`).
- **Fórmula de Comisión de Plataforma (`transactionStore.js:602-617`)**:
  `platformCommissionAmount = round2(itemsTotal * platformCommissionPct / 100)`
  - Se calcula **únicamente sobre `itemsTotal`** (excluye `packagingCost` y `deliveryCost`).
  - Es metadata informativa en la venta: **NO reduce `transactionToAdd.amount`** (el ingreso bruto permanece intacto; el gasto real se contabiliza aparte).
- **WhatsApp Directo (`deliveryPlatform === 'whatsapp'`)**:
  - Fuerza `platformCommissionPct = 0` y `platformCommissionAmount = 0`.
  - Habilita `deliveryCost` y el toggle `isDeliveryFree`.
  - Si `isDeliveryFree === false`, `deliveryCost` se suma al `amount` cobrado al cliente (`addTransaction` `L359-360`). Si `isDeliveryFree === true`, no se cobra al cliente.
- **Generación Automática de Transacciones de Egreso Enlazadas (`transactionStore.js:1080-1234`)**:
  Inmediatamente después de `createTransaction(cleanTransaction)`:
  1. **Comisión por plataforma** (`salesChannel === 'DELIVERY' && platformCommissionAmount > 0`):
     - Busca o crea un documento en `expenses` con `description == "Comisión <deliveryPlatformName>"` (`category: 'overhead'`, `subcategory: 'platform_commission'`, `bucket: 'OVERHEAD'`, `overheadUsage: 'ADMIN'`).
     - Crea un segundo documento en `transactions` (`type: 'expense'`, `isDeliveryCommission: true`, `relatedTransactionId: cleanTransaction.uuid`, `account: cleanTransaction.account || 'bank'`, `statementLine: 'opex_sales'`, `processingStatus: 'pending'`).
  2. **Delivery propio logística** (`salesChannel === 'DELIVERY' && deliveryPlatform === 'whatsapp' && deliveryCost > 0`):
     - Busca o crea `expenses` con `description == "Pago de Delivery (Logística)"` (`category: 'overhead'`, `subcategory: 'delivery_cost'`, `bucket: 'OVERHEAD'`, `overheadUsage: 'LOGISTICS'`).
     - Crea un documento en `transactions` (`type: 'expense'`, `isDeliveryCostExpense: true`, `relatedTransactionId: cleanTransaction.uuid`, `account: cleanTransaction.account || 'cash'`, `overheadUsage: 'LOGISTICS'`, `statementLine: 'opex_sales'`, `processingStatus: 'pending'`).
     - **Caso borde importante**: El egreso de logística se crea **siempre que `deliveryCost > 0`**, incluso cuando `isDeliveryFree === true` (reflejando que el negocio asumió el costo del motorizado aunque no se lo cobró al cliente).

---

## 5. Matemáticas, Conversiones y Momento Exacto de Actualización de Stock

### 5.1 Catálogo Exacto de Helpers Matemáticos y Clasificadores

#### `apps/web/src/utils/mathUtils.js` (`L1-111`)
| Función | Implementación Exacta | Dónde se Aplica |
|---|---|---|
| `round2(value)` | `Math.round((value + Number.EPSILON) * 100) / 100` (o `0` si inválido/NaN) | `presentationMath.js`, `transactionStore.js`, `useInventory.js`, `accountsBalanceStore.js`, `StepPaymentMethod*.vue`, `StepSalesChannel.vue` |
| `addMoney(...values)` | `round2(values.reduce((acc, v) => acc + (v || 0), 0))` | Totales en `transactionStore.js`, composición+MOD en `useInventory.js:2148`, balances |
| `subtractMoney(a, b)` | `round2((a || 0) - (b || 0))` | `accountsBalanceStore.js`, `cashClosureStore.js`, `sharedComputed.js` |
| `multiplyMoney(a, b)` | `round2((a || 0) * (b || 0))` | `item.price * item.quantity` en `transactionStore.js:355, 442, 1775` |
| `parseMoneyFloat(value)` | `parseFloat(value)` -> `round2(parsed)` (`0` si NaN) | `setExpenseAmount` en `transactionStore.js` |
| `roundToDecimals(value, decimals = 2)` | `Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals)` | `presentationMath.js` (`L17, L118`) |
| `roundStock(value)` | `roundToDecimals(value, 2)` | `useInventory.js`, `inventoryStore.js`, `transactionStore.js`, `presentationMath.js` |
| `addStock(...values)` / `subtractStock(a, b)` | `roundStock(suma)` / `roundStock((a || 0) - (b || 0))` | `useInventory.js` (`L684, L688, L929, L935`) |

#### `apps/web/src/utils/presentationMath.js` (`L1-376`) y `presentations.js` (`L1-119`)
- `FRACTIONAL_UNITS = ['kg', 'lt', 'm']` (`presentations.js:6`); `DEFAULT_PRICING_POLICY = { minMarginPct: 20, belowFloorAction: 'warn', allowBelowCost: false }` (`L115-119`).
- `normalizePresentationFactor(factor = 1)`: finito `> 0` -> `roundToDecimals(n, 3) || 1`, si no `1`.
- `validateQuantity({ qty, presentation, unit })`: rechaza `<= 0` o NaN; rechaza decimales si `factor !== 1` (paquetes cerrados) o si `factor === 1 && !isFractionalUnit(unit)`.
- `toBaseQuantity(qty, factor = 1)`: `roundToDecimals(qty * f, 3)`.
- `fromBaseQuantity(baseQty, factor = 1)`: `roundStock(b / f)`.
- `toBaseUnitCost(presentationCost, factor = 1)`: `round2(c / f)`.
- `computeWeightedAverageCost({ currentStock, currentCost, inQty, inUnitCost })` (`L182-207`):
  - Si `inQty <= 0`: retorna `round2(currentCost)`.
  - Si `currentStock <= 0 || currentCost <= 0`: retorna `round2(inUnitCost)`.
  - En otro caso: `round2((currentStock * currentCost + inQty * inUnitCost) / (currentStock + inQty))`.
- `computeFloorPrice({ baseCost, factor = 1, minMarginPct = 20 })` (`L245-251`): fija `margin` en `[0, 99]` y retorna `round2((baseCost * f) / (1 - margin / 100))`.
- `applyDiscount({ listPrice, type, value })` (`L261-284`): `'percent'` topado a `100%` -> `amountPerUnit = round2(price * pct / 100)`, `netPrice = round2(price - amountPerUnit)`; `'amount'` topado a `price` -> `discountPct = price > 0 ? round2((amountPerUnit / price) * 100) : 0`.
- `evaluateMargin({ netPrice, baseCost, factor = 1, minMarginPct = 20, allowBelowCost = false })` (`L296-337`): `presentationCost = round2(baseCost * f)`, `marginPct = price > 0 ? round2(((price - presentationCost) / price) * 100) : 0`; retorna `status: 'below_cost' | 'below_floor' | 'ok'` e `isBlocked: !allowBelowCost` cuando `price < presentationCost`.

#### Clasificadores y Calculadora de Pagos
- `expenseBucketClassifier.js`: `classifyMaterials`, `classifyPayroll`, `classifyOperations`, `suggestSplit`, `getVisiblePayLaborRoles`.
- `overheadClassifier.js` + `overheadTaxonomy.js`: `classifyOverhead(description)` (13 categorías, 33 marcas, 17 reglas regex; confianza fija `0.85`).
- `statementLineClassifier.js`: `classifyStatementLine(tx)` asigna `'sales_revenue' | 'cogs_materials' | 'cogs_labor' | 'cogs_cif' | 'opex_sales' | 'opex_fixed' | 'opex_bad_debt' | 'inventory_shrinkage' | 'loan_principal' | 'capex' | 'depreciation' | 'tax' | 'financial' | 'mixed' | 'owner_draw' | 'other'`.
- `paymentCalculator.js`: `calculatePaymentStatus`, `isInitialPayment` (ventana `< 900000` ms = 15 min), `getInitialPaymentAmount`, `validateNewPayment`.

---

### 5.2 Momento y Orden Exacto de Actualización de Stock

> [!IMPORTANT]
> **Regla arquitectónica clave:** En WALA, **toda actualización de inventario (`products` y `stockLog`) ocurre ANTES de escribir la transacción en `businesses/{businessId}/transactions/{uuid}`**, dentro de `remoteUpdate()` de `addTransaction()`. Si `createTransaction()` falla después, **no existe rollback compensatorio en Firestore**.

#### Orden exacto en `income` (`transactionStore.js:462-599, 1057`)
1. **Ítems vendidos (`Promise.all` sobre `items[]`, `L462-547`)**: por cada ítem se ejecutan **en paralelo** (`L529-532`):
   - `createStockLog(itemWithTransaction, 'sell')` (con `quantity = baseQty`, `cost = baseUnitCost`, `price = baseUnitPrice`).
   - `processCompositionStockLogs(itemUuid, baseQty, transactionId, item.variantId)` (`L182-321`).
2. **Envases (`Promise.all` sobre `packagingItems[]`, `L551-599`)**: solo después de resolver el paso 1, deduce stock de cada envase con `createStockLog(packagingItem, 'sell')` (`trackStock: true`).
3. **Escritura principal (`L1057`)**: solo cuando 1 y 2 completaron se llama `createTransaction(cleanTransaction)`.

#### Comportamiento por Tipo de Producto (`useInventory.js:576-596`, `transactionStore.js:478-503`)
- **`MERCH`**: `trackStock = true` siempre. Descuenta stock del producto (o variante) en unidad base; en compras `'buy'` actualiza `cost` y `costStructure.materials` por CPP.
- **`RAW_MATERIAL`**: `trackStock = true` siempre. En compras `'buy'` exige `cost > 0` en creación y actualiza `cost` y `costStructure.materials` por CPP.
- **`SERVICE`**: `trackStock = false` siempre y `unit` forzado a `'service'`. `createStockLog` crea el log (si se invoca) sin descontar stock positivo (o con `trackStock: false`).
- **`PRODUCT`**: `trackStock` opcional (`false` por defecto al crear). Puede tener `composition[]` y `costStructure.{materials, mod, cif}`.

#### Manejo de Variantes (`variantId` / `variantCombos`) (`useInventory.js:50-61, 639-736`)
- ID determinista: `buildDeterministicVariantId(optionIds)` genera `var_<base36Hash>`.
- Si `item.variantId` está presente en `createStockLog`:
  - Cap de `quantityDeducted` se calcula contra `matchedVariant.stock`.
  - Actualiza `variantCombos[variantIndex].stock`, recalcula el stock total del producto como suma de variantes (`computeTotalStockFromVariants`) y reconstruye `stockSummary`.
  - En `'buy'`, el CPP se recalcula a nivel de producto usando `productData.stock` total (`L712-725`).
  - *Limitación conocida*: `deleteStockLog` (`useInventory.js:764-806`) llama a `updateStock` directamente y **no actualiza `variantCombos`**.

#### `processCompositionStockLogs` (`transactionStore.js:182-321`) — Cuándo Produce y Descuenta Materiales
1. Lee `getProductById(productId)` y verifica que tenga `composition[]` no vacío.
2. Calcula el **déficit a producir**:
   - Si `product.trackStock === true`: toma `productStock` (de `variantCombos` si hay `variantId`, si no `product.stock ?? 0`). Calcula `quantityToProduce = quantitySold - productStock`. Si `quantitySold <= productStock`, entonces `quantityToProduce = 0` y **no descuenta materiales**.
   - Si `product.trackStock === false`: `quantityToProduce = quantitySold` (produce y descuenta materiales por el **100%** vendido).
3. Si `quantityToProduce > 0`: por cada ingrediente en `product.composition` ejecuta en paralelo:
   - `grossQuantityPerUnit = quantityPerUnit / (material.yieldFactor ? material.yieldFactor / 100 : 1)`
   - `totalQuantityNeeded = roundStock(grossQuantityPerUnit * quantityToProduce)`
   - Omite si `!materialProduct.trackStock` o si el material no existe.
   - Llama `createStockLog(materialItem, 'production_out')`. *(No crea `production_in` del producto terminado; la producción en lote explícita vive en `inventoryStore.produceBatch` `L742-801`).*

#### Compras de Materiales (`addMaterialItemsToInventoryForPurchase`, `inventoryStore.js:163-390`)
1. Si `oldOrNewProduct === 'old'` pero `getProductById(productId)` devuelve `null`, auto-convierte a `'new'`.
2. Si `'new'`: crea el producto con `stock: 0`, `cost: 0`, `price: 0`, `trackStock: material.trackStock ?? true` y `initialPresentations` si compró en empaque.
3. Si `'old'` y `isNewPresentationOnTheFly`: agrega la nueva presentación al array `presentations` del producto.
4. Llama `addStockLogInInventory(stockLogData, 'buy')` -> `createStockLog(..., 'buy')` -> `updateStock`: suma `baseQty` al stock (`addStock`) y recalcula `cost` con `computeWeightedAverageCost` (salvo `isAcopio === true`).

---

### 5.3 Casos Borde Críticos

1. **Stock insuficiente (`proceedAnyway` y doble capping)**:
   - UI (`StepAddIncomeDetails.vue:482-501, 920-941`): si `hasProductStockWarning || hasCompositionStockWarning`, bloquea `canAddProduct` hasta marcar el checkbox `proceedAnyway`.
   - `addItemToTransaction()` (`transactionStore.js:2002-2015`): si `trackStock && proceedAnyway`, guarda `requestedQuantity` y `actualQuantity` y capa `item.quantityForStock = Math.min(baseQuantity, availableStock)`.
   - `createStockLog` (`useInventory.js:633-651, 916-930`): persiste `stockLog.quantity = baseQty`, pero calcula `stockLog.quantityDeducted = Math.min(Math.max(0, availableStock), Math.max(0, requestedForStock))` y deja el stock mínimo en `0` (nunca negativo). Así `deleteSale` sabe exactamente cuánto stock devolver sin inflar el inventario.
2. **Políticas de margen (`MarginGuard.vue`, `settings.config.pricing`)**:
   - Lee `business.settings.config.pricing` (`minMarginPct` default `20`, `belowFloorAction` `'warn' | 'require_manager' | 'block'`, `allowBelowCost` default `false`).
   - `canBypassMargin`: `isCurrentUserManager || hasPermission('manage_pricing')`.
   - Se aplica **exclusivamente en `StepAddIncomeDetails.vue:784-831`**; ni `addItemToTransaction()` ni `addTransaction()` validan márgenes.
3. **Pagos parciales, crédito y regla de `< 15 minutos` (`paymentCalculator.js`, `sharedComputed.js`)**:
   - `sharedComputed.js:19-46` y `paymentCalculator.js:68-107` consideran un pago en `payments[0]` como pago inicial del día si `payment.isInitial === true`, `payment.amount === 0` o `Math.abs(paymentTime - txTime) < 900000` (15 min). Si falla esa ventana y no tiene `isInitial`, `amountReceived` en `dailySummary` cae a `0`.
   - En `addTransaction()` si `payments[]` está vacío y `paymentStatus !== 'pending'`, usa `amount` completo.
   - **Bug de `account` en `setPaymentInfo` (`transactionStore.js:3205-3247`)**: en pagos parciales o a crédito (`isPartialPayment === true`), `setPaymentInfo` escribe `account` dentro de `payments[0].account`, pero **no** actualiza `transactionToAdd.value.account`, que puede quedar en `null` o con un método previo.
4. **Detracciones SPOT (`cooperativa_agricola`)**:
   - Activo solo en UI (`StepPaymentMethod.vue:467-485`) cuando `business.industry === 'cooperativa_agricola'` y `totalAmount > 700`. Por defecto `detractionRate = 1.5%`, `detractionAmount = round2(totalAmount * rate / 100)`, `netAmount = round2(Math.max(0, totalAmount - detractionAmount))`, `detractionAccount = 'detraction'`.
   - En `sharedComputed.js:201-205`: `totals.income` suma el monto bruto (`amountReceived`), mientras que `byAccount.cash`/`bank` y `balances` suman solo `netAmount` (el efectivo/banco neto recibido).
5. **Obligatoriedad de `clientId` / `supplierId`**:
   - En ventas: obligatorio real en `DELIVERY`; obligatorio (puede ser anónimo si tiene ID) en parcial/crédito; anónimo en contado local/takeaway. `processTransactionBackground` ignora `clientId === 'anonymous'` (`ANONYMOUS_CLIENT_ID`).
   - En gastos: obligatorio `supplierId` salvo `owner_draw`, `owner_salary`, `family_salary` y `personal_withdrawal`.
6. **Riesgo de reintentos x3 en `useOptimisticSync.js` (`L91-169`)**:
   - Si `remoteUpdate()` falla (p. ej. error transitorio al ejecutar `createTransaction()` en `L1057` **después** de haber creado los `stockLog`s y el documento `expenses`), `useOptimisticSync` reintenta `remoteUpdate()` hasta **3 veces** (`2s` y `4s` de backoff).
   - Al re-ejecutar `remoteUpdate()` completo con nuevos `uuidv4()` para cada `stockLog` y `expense`, un fallo tardío puede generar **duplicación o triplicación de descuentos de stock, compras CPP y documentos en `expenses`**.
   - Además, `rollback()` (`L1308-1315`) solo remueve la transacción de `transactionsInStore.value` en memoria; no revierte nada en Firestore.

---

## 6. Auditoría de Desacoplamiento y Preparación para Voz (Whisper + LLM + Multisolicitudes)

### 6.1 Lista A: Lógica Desacoplada / Reutilizable en Modo Headless

| Archivo | Símbolos Clave | Dependencias | Estado Headless |
|---|---|---|---|
| `apps/web/src/utils/mathUtils.js` | `round2`, `addMoney`, `subtractMoney`, `multiplyMoney`, `parseMoneyFloat`, `roundStock`, `addStock`, `subtractStock` | Ninguna (JS puro) | ✅ 100% reutilizable |
| `apps/web/src/constants/presentations.js` | `FRACTIONAL_UNITS`, `BASE_UNITS`, `SERVICE_UNIT`, `PURCHASE_PACKAGE_PRESETS`, `DEFAULT_PRICING_POLICY`, `getAvailableUnitsForProductType`, `getPurchasePresetsForUnit` | Ninguna (JS puro) | ✅ 100% reutilizable |
| `apps/web/src/utils/presentationMath.js` | `normalizePresentationFactor`, `isFractionalUnit`, `getPresentations`, `getBasePresentation`, `validateQuantity`, `toBaseQuantity`, `fromBaseQuantity`, `toBaseUnitCost`, `quantityFromAmount`, `computeWeightedAverageCost`, `resolveMinMargin`, `computeFloorPrice`, `applyDiscount`, `evaluateMargin` | `mathUtils.js`, `presentations.js` | ✅ 100% reutilizable |
| `apps/web/src/utils/expenseBucketClassifier.js` | `Bucket`, `PayLaborRole`, `OverheadUsage`, `BusinessType`, `classifyMaterials`, `classifyPayroll`, `classifyOperations`, `suggestSplit`, `getVisiblePayLaborRoles` | Ninguna (JS puro) | ✅ 100% reutilizable |
| `apps/web/src/constants/overheadTaxonomy.js` | `OVERHEAD_TAXONOMY` (13 categorías, 33 marcas, 17 reglas) | Ninguna (JS puro) | ✅ 100% reutilizable |
| `apps/web/src/utils/overheadClassifier.js` | `classifyOverhead`, `getAllPossibleMatches` | `../constants/overheadTaxonomy.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/utils/statementLineClassifier.js` | `classifyStatementLine`, `isCashAdjustmentTransaction`, `isActiveIncomeSale`, `isStatementExpense` | Ninguna (JS puro) | ✅ 100% reutilizable |
| `apps/web/src/utils/businessCapabilities.js` | `getBusinessCapabilities` | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/utils/paymentCalculator.js` | `calculatePaymentStatus`, `isInitialPayment`, `getInitialPaymentAmount`, `validateNewPayment`, `calculateDailyReceivedAmount` | `../types/transaction.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/domain/transactions/transactionIdempotency.js` | `buildDeterministicId`, `ensureCheckpointEntry`, `createTransactionExecutionState`, `runIdempotentStep` | Ninguna (JS puro) | ✅ 100% Node ESM (0A) |
| `apps/web/src/domain/transactions/incomeDomain.js` | `DEFAULT_DELIVERY_PLATFORMS`, `computeIncomeTotals`, `resolveSellPresentations`, `resolveDefaultSellPresentation`, `evaluateSaleItemMargin`, `validateProductAndCompositionStockPure`, `buildSaleLineItem`, `calculatePackagingForItems`, `resolveSalesChannelAndPackaging`, `resolveIncomePaymentAndDetraction` | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/domain/transactions/expenseDomain.js` | `applyExpenseTypePreset`, `computeMaterialsTotal`, `getExpenseTotal`, `buildMaterialPurchaseItem`, `configureMaterialsExpense`, `configureLaborExpense`, `configureOverheadExpense`, `configureOwnerDrawExpense`, `applyExpenseTemplate`, `resolveExpensePayment` | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/domain/transactions/transferAndEntityDomain.js` | `normalizeSearchText`, `buildSearchTokens`, `getTransferMaxAmount`, `resolveTransferAccounts`, `validateTransferDraft`, `isClientRequiredForIncome`, `resolveIncomeClient`, `isSupplierRequiredForExpense`, `getInternalOwnerOrFamilyLabel`, `buildProductSearchIndex`, `searchProductsByTokens`, `buildExpenseSearchIndex`, `searchExpensesByTokens`, `searchEntitiesByTokens` | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/domain/transactions/validateTransactionDraft.js` | `getRequiredStepsForDraft`, `validateStep`, `validateTransactionDraft` | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/domain/transactions/index.js` | Barrel export de toda la capa de dominio | Imports relativos `.js` | ✅ 100% Node ESM (0B) |
| `apps/web/src/services/transactions/transactionRunner.js` | `TransactionValidationError`, `hydrateTransactionPayload`, `executeTransactionPayload`, `executeTransactionBatch` | Solo `../../utils/*`, `../../types/*`, `../../domain/transactions/index.js` | ✅ 100% Node ESM headless (0C) |
| `apps/web/src/services/transactions/firestoreTransactionAdapters.js` | `createFirestoreTransactionAdapters({ businessId, user, db, hooks, composables })` | Firebase Web SDK + composables parametrizados | ✅ Adapter cliente Web SDK (0C); inyectable vía `context.adapters` |
| `apps/web/src/composables/useTransaction.js` | `useTransaccion({ businessId })` — 9 métodos con `explicitBusinessId` opcional | `firebase/firestore`, `resolveBusinessId` | ✅ Parametrizado (0C) |
| `apps/web/src/composables/useInventory.js` | `useInventory({ businessId })` — 16 métodos + 4 taxonomía con `resolveBusinessId`; `getBusinessStoreSafe()` | `firebase/firestore`, `resolveBusinessId` | ✅ Parametrizado y seguro sin Pinia (0C) |
| `apps/web/src/composables/useExpenses.js` | `useExpenses({ businessId })` — 12 métodos con `explicitBusinessId` opcional | `firebase/firestore`, `resolveBusinessId` | ✅ Parametrizado (0C) |
| `apps/web/src/composables/useBusinessSettings.js` | `getDeliveryPlatforms`, `getBusinessConfig`, etc. | `firebase/firestore`, `@/firebaseInit` (sin Vue/Pinia) | ⚠️ Reutilizable en cliente Web SDK (requiere adapter Admin SDK si corre en Node/Cloud Functions) |

### 6.2 Lista B: Estado de Extracción de `.vue` y Composables/Stores

| Archivo | Símbolo / Líneas | Estado Tras Fase 0A/0B/0C |
|---|---|---|
| `BasicAccountingRecordsWrapper.vue` | `onMounted` (`L19-50`) | ℹ️ Solo router/wizard UI; el flujo headless llama directamente a `transactionRunner.js` |
| `NavigationBtnBARB.vue` | `isNextButtonEnabled`, `getValidationMessage`, `finalizarRegistro` | ✅ Extraído en 0B → consume `validateStep` de `domain/transactions/validateTransactionDraft.js` |
| `StepAddIncomeDetails.vue` | Presentaciones, granel, descuentos, MarginGuard, stock/composición | ✅ Extraído en 0B → consume `incomeDomain.js` |
| `SearchProductAsync.vue` | Indexación tokenizada y búsqueda de productos/variantes | ✅ Extraído en 0B → consume `buildProductSearchIndex` / `searchProductsByTokens` |
| `StepSalesChannel.vue` | Plataformas delivery, `calculatePackaging`, `syncToStore` | ✅ Extraído en 0B → consume `calculatePackagingForItems` / `resolveSalesChannelAndPackaging` |
| `StepPaymentMethod.vue` | Total autoritativo, SPOT (> S/ 700, 1.5%), pago parcial/crédito | ✅ Extraído en 0B → consume `computeIncomeTotals` / `resolveIncomePaymentAndDetraction` |
| `StepAttachClient.vue` | Obligatoriedad de cliente/dirección, `ANONYMOUS_CLIENT_ID` | ✅ Extraído en 0B → consume `isClientRequiredForIncome` / `resolveIncomeClient` |
| `StepTransferDetails.vue` | Validación de saldo disponible y cuentas distintas | ✅ Extraído en 0B → consume `validateTransferDraft` / `resolveTransferAccounts` |
| `StepExpenseType.vue` | Presets `owner_draw`, `owner_salary`, `family_salary` | ✅ Extraído en 0B → consume `applyExpenseTypePreset` |
| `StepAddExpenseDetails.vue` | Empaques "La Casera", `labor`, `overhead`, `MIXED` splits, herencia | ✅ Extraído en 0B → consume `expenseDomain.js` |
| `StepPaymentMethodExpense.vue` | Validación saldo contado/parcial/crédito | ✅ Extraído en 0B → consume `resolveExpensePayment` |
| `StepAttachSupplier.vue` | Obligatoriedad de `supplierId` | ✅ Extraído en 0B → consume `isSupplierRequiredForExpense` |
| `SearchExpenseAsync.vue` & `SearchProductForExpenseAsync.vue` | Búsqueda en memoria por tokens | ✅ Extraído en 0B → consume `buildExpenseSearchIndex` / `searchExpensesByTokens` / `buildProductSearchIndex` |
| `useTransaction.js`, `useInventory.js`, `useExpenses.js` | Inyección de `businessId` y seguridad sin Pinia | ✅ Parametrizados en 0C (`resolveBusinessId` + `getBusinessStoreSafe()`) |
| `transactionStore.js` | `addTransaction()` (`remoteUpdate`) | ✅ Delegado en 0C a `executeTransactionPayload()` + `createFirestoreTransactionAdapters()` (el wizard UI conserva refs singleton por compatibilidad) |

---

### 6.3 Contrato Mínimo de Hidratación de `transactionToAdd` por Tipo de Operación (JSON Schema Voz)

#### A. Reglas Transversales para Escritura Directa / Cloud Functions
De acuerdo con el contrato verificado en `apps/functions/src/`:
1. **Ninguna Cloud Function calcula `bucket`, `overheadUsage`, `splits`, `paylabor`, `statementLine` o `materialItems` en `transactions/{txId}`**. Si el escritor headless los omite, quedan ausentes en Firestore. (`classifyExpenseOnCreate` solo vigila `expenses/{expenseId}` cuando `category === 'overhead'` y `classificationSource === 'pending_ai'`).
2. **Campos mínimos exigidos por `onTransactionWrite` y `sharedComputed.js`**:
   - `createdAt` (Timestamp/Date): **obligatorio** (sin él, `onTransactionWrite` salta en `L49, L152` y `getDayAggregates` no encuentra el documento).
   - `type`: **obligatorio**.
   - `amount`: numérico **obligatorio**.
   - `account`: **obligatorio** para operaciones directas sin `payments[]` (si falta en un `income` o `expense` directo, `totals.income`/`expense` sube pero `byAccount.cash`/`bank` y `balances` quedan en `0`).

#### B. Contrato por Tipo de Operación (Hidratación de `transactionToAdd`)

| Tipo | Campos Obligatorios (Input Voz/LLM) | Campos Opcionales | Autocalculados por Store / Pipeline Pre-Save |
|---|---|---|---|
| **A. `income`** | `type: 'income'`, `items[]` (por ítem: `description`, `quantity`, `price`, `oldOrNewProduct`, `selectedProductUuid` si `'old'`, `type`, `unit`, `conversionFactor`), `salesChannel` (`LOCAL \| TAKEAWAY \| DELIVERY`), `account` (o `payments[]` si parcial/crédito). Si `DELIVERY`: `deliveryPlatform`, `clientId` (no anónimo), `deliveryAddress` | `variantId`, `presentationId`, `discount`, `soldByAmount`, `proceedAnyway`, `isDeliveryFree`, `deliveryCost` (WhatsApp), `platformCommissionPct`, `promisedPaymentDate`, `clientId`/`clientName` (si contado local), `quoteId`, `notes` | `uuid`, `userId`, `registeredBy`, `packagingItems[]`, `packagingCost` (via `calculatePackaging`), `amount`, `platformCommissionAmount`, `isSubjectToDetraction`/`detractionRate`/`detractionAmount`/`netAmount`, `payments[0]` (si contado), `paymentStatus`, `totalPaid`, `balance`, `itemsAndStockLogs`, `packagingStockLogs`, `statementLine: 'sales_revenue'`, `processingStatus: 'pending'` |
| **B. `expense` (`materials`)** | `type: 'expense'`, `category: 'materials'`, `materialItems[]` (por ítem: `description`, `quantity`, `cost`, `oldOrNewProduct`, `selectedProductUuid` si `'old'`, `productType`, `unit`, `conversionFactor`), `supplierId`, `supplierName`, `account` (o `payments[]`) | `variantId`, `presentationId`, `isNewPresentationOnTheFly`, `deliveryCheck`, `quoteId`, `notes` | `uuid`, `userId`, `registeredBy`, `bucket` (`classifyMaterials`), `amount`, `baseQuantity`, `baseUnitCost`, `totalCost`, `expenseId`, `oldOrNewExpense: 'new'`, `materialItemsAndStockLogs`, `payments[0]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine: 'cogs_materials'`, `processingStatus: 'pending'` |
| **C. `expense` (`labor`)** | `type: 'expense'`, `category: 'labor'`, `description`, `amount`, `account` (o `payments[]`), `paylabor` (`DIRECT_SERVICE \| PRODUCTION_SUPPORT \| ADMIN_SUPPORT`, salvo si `'old'` que lo hereda), `supplierId` (solo obligatorio si no es `owner_salary`/`family_salary`) | `subcategory` (`owner_salary \| family_salary \| null`), `expensePreset`, `oldOrNewExpense` (`'new' \| 'old'`), `expenseId` (si `'old'`), `recurringId`, `recurringPeriod`, `notes` | `uuid`, `userId`, `registeredBy`, `bucket` (`classifyPayroll`), `expenseId` (si `'new'`), `payments[0]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine`, `processingStatus: 'pending'` |
| **D.1 `expense` (`overhead`)** | `type: 'expense'`, `category: 'overhead'`, `description`, `amount`, `account` (o `payments[]`), `supplierId`, `overheadUsage` (`PRODUCE \| ADMIN \| MIXED`, salvo si `'old'`) + `splits[]` si `MIXED` | `oldOrNewExpense`, `expenseId`, `subcategory`, `subsubcategory`, `recurringId`, `recurringPeriod`, `notes` | `uuid`, `userId`, `registeredBy`, `bucket` (`MANUFACTURING_OH \| OVERHEAD \| null`), `subcategory`/`subsubcategory` (`classifyOverhead`), `expenseId`, `payments[0]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine`, `processingStatus: 'pending'` |
| **D.2 `expense` (`owner_draw`)** | `type: 'expense'`, `category: 'owner_draw'`, `amount`, `account` (o `payments[]`) | `description` (default `'Retiro personal del dueño'`), `supplierId`, `notes` | `subcategory: 'personal_withdrawal'`, `expensePreset: 'owner_draw'`, `oldOrNewExpense: 'new'`, `statementLine: 'owner_draw'`, `bucket: null`, `expenseId`, `payments[0]`, `paymentStatus`, `totalPaid`, `balance`, `processingStatus: 'pending'` |
| **E. `transfer`** | `type: 'transfer'`, `fromAccount` (`'cash' \| 'bank'`), `toAccount` (`'cash' \| 'bank'`, distinto de `fromAccount`), `amount` (`> 0` y `<= saldo disponible`) | `notes` | `uuid`, `userId`, `registeredBy`, `account: null`, `statementLine: 'other'`, `processingStatus: 'pending'` |

---

### 6.4 Riesgos de Concurrencia y Estado Singleton para Multisolicitudes

Si un usuario dicta **múltiples transacciones seguidas en una sola frase** (ej: *"Vendí 2 polos a 50 soles y pagué 30 soles de luz en efectivo"*), el estado singleton actual de `transactionStore.js` y `useOptimisticSync.js` presenta **5 riesgos críticos**:

1. **Race Condition de Snapshot Diferido (`transactionStore.js:419` — CRÍTICO)**:
   - `addTransaction()` captura `const transactionSnapshot = JSON.parse(JSON.stringify(transactionToAdd.value))` **dentro de `remoteUpdate()`** (`L419`), NO de forma síncrona al inicio de `addTransaction()`.
   - Como `executeOptimistically` encola `remoteUpdate` en `syncQueue` y retorna de inmediato cuando `options.awaitRemote` es `false` (`L1330`), si el orquestador llama `resetTransactionToAdd()` o hidrata la segunda solicitud inmediatamente después de `await addTransaction()`, `remoteUpdate()` de la **primera** transacción leerá un `transactionToAdd.value` vacío o contaminado con la **segunda** transacción.
2. **Mutaciones Post-Await sobre `transactionToAdd.value` (`L939-940` y `L1278-1280`)**:
   - Incluso dentro de `remoteUpdate()`, después de múltiples `await` de Firestore, las líneas `L939-940` sobrescriben `transactionToAdd.value.expenseId` y `oldOrNewExpense`, y `L1278-1280` leen `transactionToAdd.value.type/total/items` para trazabilidad en lugar de usar `transactionSnapshot`.
3. **Refs Compartidos a Nivel de Módulo (`L27-164`)**:
   - `transactionToAdd`, `itemToAddInTransaction`, `itemToAddInExpenseMaterial`, `transactionsInStore`, `status` y `currentStepOfAddTransaction` son refs globales de módulo, y `useExpensesStore()` (`L27`) se instancia al importar el archivo. No es posible aislar dos transacciones paralelas o en pipeline usando el store actual.
4. **Cola Optimista y Toasts Globales (`useOptimisticSync.js:15-20, 91-169`)**:
   - `syncQueue`, `isSyncing` y `failedOperations` son singletons de módulo acoplados a `useToast().error`. Además, sus reintentos automáticos x3 re-ejecutan `createStockLog` y `createExpenseWithLog`, amplificando duplicados ante fallos parciales.
5. **Dependencia de Estado en Memoria en `createPaymentTransaction()` (`L3319`)**:
   - Busca la venta/compra original exclusivamente en `transactionsInStore.value` (a diferencia de `deleteOneTransactionByID` y `deletePaymentFromTransaction`, que hacen fallback a Firestore). Una sesión headless fría fallará al registrar pagos si no precarga `transactionsInStore` o refactoriza a lectura directa en Firestore.

**Estado actual tras Fase 0A/0B/0C (2026-12-19):**
- Los riesgos #1, #2 y #5 quedaron **resueltos** en el pipeline real: snapshot síncrono inmutable al inicio de `addTransaction()`, cero mutaciones post-`await` sobre `transactionToAdd.value`, idempotencia por `checkpoint` persistente en `useOptimisticSync` / `useInventory` / `useExpenses` / `transactionRunner.js`, y fallback Firestore en `createPaymentTransaction()`.
- Para voz y multisolicitudes (riesgos #3 y #4), utilizar **`executeTransactionPayload` y `executeTransactionBatch`** de `apps/web/src/services/transactions/transactionRunner.js` junto con **`createFirestoreTransactionAdapters`** (o adapters Admin SDK en backend): no leen refs globales, validan estrictamente antes de escribir, y ejecutan lotes estrictamente en secuencia actualizando `finalBalances` y `finalProductsById` (stock + CPP) sin mutar los inputs del llamador.

---

## Changelog

### [2026-12-19 - Versión 1.1.0]
- Actualizado el mapa de archivos y auditoría de desacoplamiento tras completar las Sub-fases **0A**, **0B** y **0C**.
- **Lista A** ampliada con la capa pura `apps/web/src/domain/transactions/*`, el motor headless `apps/web/src/services/transactions/transactionRunner.js`, `firestoreTransactionAdapters.js`, `businessCapabilities.js` y los 3 composables parametrizados (`useTransaction.js`, `useInventory.js`, `useExpenses.js` con `resolveBusinessId` y `getBusinessStoreSafe()`).
- **Lista B** actualizada marcando todas las extracciones completadas y la delegación de `transactionStore.addTransaction()` a `executeTransactionPayload()`.
- Registrados los bugs corregidos en 0A (`resetTransactionToAdd`, `amount: 0`, `getTransactionToAddTotal`, `setPaymentInfo`, `StepAddIncomePreview`, `baseQuantity` a 3 decimales vs `roundStock` a 2 decimales, idempotencia por checkpoint y fallback Firestore en `createPaymentTransaction`).

### [2026-12-16 - Versión 1.0.0]
- Creación inicial del Blueprint Maestro del Flujo de Transacciones WALA con diagramas Mermaid End-to-End, esquemas completos de estado y Firestore, paso a paso 1-2-3 para los 5 flujos principales (`income`, `materials`, `labor`, `overhead`/`owner_draw`, `transfer`), trazado de empaques/presentaciones/delivery, matemáticas y orden de stock, y auditoría completa de desacoplamiento para motor headless por voz.
