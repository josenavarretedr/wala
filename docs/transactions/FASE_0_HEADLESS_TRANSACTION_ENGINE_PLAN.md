# 🛠️ Plan Técnico de Implementación — Fase 0: Saneamiento, Desacoplamiento y Motor Headless de Transacciones

**Última actualización:** 2026-12-19  
**Versión:** 1.2.0  
**Estado:** ✅ Completada (Sub-fases 0A, 0B y 0C finalizadas)  
**Fuente única de verdad:** [TRANSACTION_FLOW_BLUEPRINT.md](./TRANSACTION_FLOW_BLUEPRINT.md)

---

## Objetivo

Dejar el motor de transacciones de WALA 100% desacoplado de los componentes `.vue`, libre de race conditions y listo para recibir payloads inmutables desde un futuro flujo por voz (Whisper + LLM + multisolicitudes), **sin alterar el diseño visual actual ni romper ninguna regla contable, de inventario ni de Cloud Functions**.

---

## Progreso General (Checkpoints)

- [x] **Sub-fase 0A** — Corrección de Bugs Críticos, Consistencia y Seguridad de Concurrencia
- [x] **Sub-fase 0B** — Extracción de Lógica de Dominio Pura (Sin Pinia, Sin Router, Sin DOM)
- [x] **Sub-fase 0C** — Motor Headless Inmutable para Voz y Multisolicitudes + Actualización Documental

---

## Decisiones Arquitectónicas Transversales

1. **Estructura de carpetas:**
   - `apps/web/src/domain/transactions/` — Capa de dominio **100% pura** (JS ESM sin Pinia, sin Vue, sin `vue-router`, sin DOM, sin Firebase SDK). Todos los imports internos usan rutas relativas con extensión `.js` (igual que `presentationMath.js`) para correr indistintamente en Vite y en Node.js headless.
   - `apps/web/src/services/transactions/` — Motor headless de ejecución y adaptadores (`transactionRunner.js` y `firestoreTransactionAdapters.js`), donde vive la orquestación asíncrona, inyección de dependencias (`context.adapters`), idempotencia por checkpoints y ejecución secuencial de lotes.
2. **Runner de tests:**
   - El repo ya usa `node:test` + `node:assert/strict` (`presentationMath.test.js`, `statementLineClassifier.test.js`).
   - Se agregará script `"test"` en `apps/web/package.json` (`node --test src/utils/*.test.js src/domain/**/*.test.js src/services/**/*.test.js`) y se ajustarán los imports alias `@/` a ruta relativa en `paymentCalculator.js` y `overheadClassifier.js` para compatibilidad nativa con Node ESM.
3. **Paridad absoluta con Firestore y Cloud Functions:**
   - Se preservan al 100% los esquemas y nombres de campo consumidos por `processTransactionBackground.js`, `onTransactionWrite.js`, `sharedComputed.js` y `classifyExpenseOnCreate.js` (`id === uuid`, `createdAt: serverTimestamp()`, `type`, `amount`, `account`, `statementLine`, `bucket`, `payments`, `paymentStatus`, `totalPaid`, `balance`, `packagingItems`, `itemsAndStockLogs`, `materialItemsAndStockLogs`, `processingStatus: 'pending'`, y transacciones enlazadas `isDeliveryCommission` / `isDeliveryCostExpense`).
4. **Regla explícita de redondeo `baseQuantity` vs `roundStock`:**
   - `item.baseQuantity` usará `toBaseQuantity(presQty, factor)` (**3 decimales**, p. ej. `0.125 kg` o `3.785 lt`), unificando la precisión entre UI (`StepAddIncomeDetails.vue`) y el store (`transactionStore.js`).
   - Al escribir en Kardex (`createStockLog` en `useInventory.js`), `stockLog.quantity` y `stockLog.quantityDeducted` continúan aplicando `roundStock()` (**2 decimales**) para mantener paridad exacta con el stock acumulado de Firestore y `deleteSale.js`.

---

## Sub-fase 0A — Corrección de Bugs Críticos, Consistencia y Seguridad de Concurrencia

### Archivos a modificar
- [x] `apps/web/src/stores/transaction/transactionStore.js`
  - Eliminar import sin uso `import { fromJSON } from 'postcss'` (`L26`).
  - **Snapshot síncrono inmutable:** Capturar `initialSnapshot` de forma **síncrona al inicio de `addTransaction()`** (después de estampar `userId`, `registeredBy`, `amount`, `payments` y `uuid`, y antes de encolar en `executeOptimistically`).
  - **Cero lecturas/mutaciones post-`await` sobre `transactionToAdd.value` dentro de `remoteUpdate()`:**
    - Remover `L939-940` (`transactionToAdd.value.expenseId` / `oldOrNewExpense`).
    - Reemplazar `L1278-1280` (`transactionToAdd.value.type / total / items`) por `cleanTransaction.type`, `cleanTransaction.amount` y `cleanTransaction.items?.length || 0`.
    - Reemplazar `L1327` (`description` en metadata de `executeOptimistically`) para leer desde `initialSnapshot.type`.
  - **Idempotencia por Checkpoints en `addTransaction()`:**
    - Mantener `executionState` persistente entre reintentos de una misma operación (`stockLogsByItemIndex`, `packagingLogsByProductId`, `materialPurchaseMap`, `expenseId`, `expenseWritten`, `expenseLogAdded`, `mainTransactionWritten`, `commissionExpenseUuid`, `commissionExpenseId`, `commissionWritten`, `deliveryExpenseUuid`, `deliveryExpenseId`, `deliveryWritten`).
    - Pre-generar UUIDs (`stockLogUuid`, `expenseId`, `commissionExpenseUuid`, `deliveryExpenseUuid`) antes del primer intento.
  - **Limpieza completa en `resetTransactionToAdd()` (`L1634-1692`) y estado inicial (`L34-114`):**
    - Declarar y resetear: `clientRucOrDni`, `supplierRucOrDni`, `supplierId`, `supplierName`, `supplierPhone`, `acopioId`, `subsubcategory`, `paymentDecision`, `expirationDays`, `orderId`.
    - Unificar `amount: 0` tanto en el estado inicial como en `resetTransactionToAdd()`.
  - **Totales, cuenta y precisión:**
    - `getTransactionToAddTotal()`: considerar `items` + `packagingCost` + `deliveryCost` (cuando `salesChannel === 'DELIVERY' && deliveryPlatform === 'whatsapp' && !isDeliveryFree`), y `materialItems` en `expense/materials`, con `round2`/`addMoney`.
    - `setPaymentInfo()`: en pagos parciales/crédito (`isPartialPayment === true`), sincronizar también `transactionToAdd.value.account = paymentMethod`.
    - `addItemToTransaction()`: usar `toBaseQuantity(presQty, factor)` de `presentationMath.js` y documentar regla de redondeo vs `roundStock` en `createStockLog`.
  - **Fallback Firestore en `createPaymentTransaction()` (`L3319`):**
    - Si no está en `transactionsInStore.value`, hacer fallback a `await getTransactionByID(paymentData.relatedTransactionId)`.
- [x] `apps/web/src/composables/useOptimisticSync.js`
  - Pasar contexto de reintento (`{ attempt, operationId, checkpoint }`) a `operation.remoteUpdate(retryContext)` preservando `operation.checkpoint` entre intentos y en `retryFailedOperations()`.
  - Permitir `metadata.maxAttempts` y `metadata.silentToast` opcionales (retrocompatibles).
- [x] `apps/web/src/composables/useInventory.js`
  - Permitir `item.stockLogUuid` pre-generado en `createStockLog()` y verificar idempotencia (`getDoc(stockLogRef)`) antes de descontar/sumar stock si el log ya existe.
- [x] `apps/web/src/composables/useExpenses.js`
  - Permitir `logData.logId` determinista en `createExpenseWithLog` y `addLogToExpense`, evitando duplicar logs en reintentos.
- [x] `apps/web/src/components/transactionFlow/StepAddIncomePreview.vue`
  - Corregir `L60`: `getPaymentStatus() === 'credit'` → `'pending'`.
  - Aplicar `round2` en `getItemsSubtotal()` y `getTotal()` (`L424-446`).
- [x] `apps/web/package.json`
  - Agregar script `"test": "node --test src/utils/*.test.js src/domain/**/*.test.js src/services/**/*.test.js"`.

### Archivos nuevos (0A)
- [x] `apps/web/src/domain/transactions/transactionIdempotency.js` — Helper puro para checkpoints e IDs deterministas.
- [x] `apps/web/src/domain/transactions/transactionIdempotency.test.js` — Pruebas unitarias de reintentos x3 e idempotencia.

### Verificación 0A
- [x] `npm run test -w web` pasa al 100%.
- [x] `npm run build -w web` compila sin errores.

---

## Sub-fase 0B — Extracción de Lógica de Dominio Pura (Sin Pinia, Sin Router, Sin DOM)

### Archivos nuevos a crear en `apps/web/src/domain/transactions/`
- [x] `apps/web/src/domain/transactions/incomeDomain.js`
  - `computeIncomeTotals(tx)`
  - `resolveSellPresentations(product)` / `resolveDefaultSellPresentation(product)`
  - `evaluateSaleItemMargin({ netPrice, baseUnitCost, conversionFactor, presentation, pricingPolicy, userPermissions })`
  - `validateProductAndCompositionStockPure(product, baseQuantity, productsById)`
  - `buildSaleLineItem(input, product, pricingPolicy, userPermissions, productsById)`
  - `calculatePackagingForItems(items, productsById)`
  - `resolveSalesChannelAndPackaging(tx, productsById, deliveryPlatforms)`
  - `resolveIncomePaymentAndDetraction(tx, paymentInput, businessContext)`
- [x] `apps/web/src/domain/transactions/expenseDomain.js`
  - `applyExpenseTypePreset(tx, { category, preset })`
  - `buildMaterialPurchaseItem(input, product, options)`
  - `computeMaterialsTotal(materialItems)`
  - `configureLaborExpense(tx, input, businessType)`
  - `configureOverheadExpense(tx, input, businessType)`
  - `configureOwnerDrawExpense(tx, input)`
  - `applyExpenseTemplate(tx, existingExpense)`
  - `resolveExpensePayment(totalAmount, paymentInput, dailyBalances)`
- [x] `apps/web/src/domain/transactions/transferAndEntityDomain.js`
  - `validateTransferDraft(tx, dailyBalances)`
  - `isClientRequiredForIncome(tx)` / `resolveIncomeClient(tx, client)`
  - `isSupplierRequiredForExpense(tx, context)`
  - `normalizeSearchText(str)` / `buildSearchTokens(query)`
  - `buildProductSearchIndex(products, options)` / `searchProductsByTokens(index, query, options)`
  - `buildExpenseSearchIndex(expenses, options)` / `searchExpensesByTokens(index, query, options)`
  - `searchEntitiesByTokens(entities, query, fields)`
- [x] `apps/web/src/domain/transactions/validateTransactionDraft.js`
  - `validateStep(stepLabel, draft, context)`
  - `validateTransactionDraft(draft, context)` → `{ valid, missingFields, errorsByStep, nextRequiredStep, summaryMessage }`
- [x] `apps/web/src/domain/transactions/index.js` — Barrel export.

### Archivos existentes a refactorizar (consumo de la capa pura, cero duplicación)
- [x] `apps/web/src/utils/paymentCalculator.js` y `apps/web/src/utils/overheadClassifier.js` (imports relativos `.js` para Node ESM; también `apps/web/src/utils/businessCapabilities.js`).
- [x] `apps/web/src/components/basicAccountingRecordsBook/NavigationBtnBARB.vue`
- [x] `apps/web/src/components/transactionFlow/StepAddIncomeDetails.vue`
- [x] `apps/web/src/components/transactionFlow/StepSalesChannel.vue`
- [x] `apps/web/src/components/transactionFlow/StepPaymentMethod.vue`
- [x] `apps/web/src/components/transactionFlow/StepAttachClient.vue`
- [x] `apps/web/src/components/transactionFlow/StepExpenseType.vue`
- [x] `apps/web/src/components/transactionFlow/StepAddExpenseDetails.vue`
- [x] `apps/web/src/components/transactionFlow/StepPaymentMethodExpense.vue`
- [x] `apps/web/src/components/transactionFlow/StepAttachSupplier.vue`
- [x] `apps/web/src/components/transactionFlow/StepTransferDetails.vue`
- [x] `apps/web/src/components/basicAccountingRecordsBook/SearchProductAsync.vue`
- [x] `apps/web/src/components/transactionFlow/SearchExpenseAsync.vue`
- [x] `apps/web/src/components/transactionFlow/SearchProductForExpenseAsync.vue`

### Tests previstos (0B)
- [x] `apps/web/src/domain/transactions/incomeDomain.test.js`
- [x] `apps/web/src/domain/transactions/expenseDomain.test.js`
- [x] `apps/web/src/domain/transactions/transferAndEntityDomain.test.js`
- [x] `apps/web/src/domain/transactions/validateTransactionDraft.test.js`

### Verificación 0B
- [x] `npm run test -w web` pasa al 100%.
- [x] `npm run build -w web` compila sin errores.

---

## Sub-fase 0C — Motor Headless Inmutable para Voz y Multisolicitudes

### Archivos nuevos creados en `apps/web/src/services/transactions/`
- [x] `apps/web/src/services/transactions/transactionRunner.js`
  - `TransactionValidationError`
  - `hydrateTransactionPayload(rawPayload, context)`
  - `executeTransactionPayload(rawPayload, context, options)`
  - `executeTransactionBatch(payloads, context, options)`
- [x] `apps/web/src/services/transactions/firestoreTransactionAdapters.js`
  - `createFirestoreTransactionAdapters({ businessId, user, db, hooks, composables })`

### Archivos existentes modificados (0C)
- [x] `apps/web/src/composables/useTransaction.js` (`useTransaccion({ businessId })` + `explicitBusinessId` opcional en los 9 métodos).
- [x] `apps/web/src/composables/useInventory.js` (`useInventory({ businessId })` + `explicitBusinessId` opcional + `getBusinessStoreSafe()`).
- [x] `apps/web/src/composables/useExpenses.js` (`useExpenses({ businessId })` + `explicitBusinessId` opcional en los 12 métodos).
- [x] `apps/web/src/stores/transaction/transactionStore.js` (delega núcleo de `remoteUpdate()` en `addTransaction()` a `executeTransactionPayload()`; eliminada `processCompositionStockLogs`; **4,188 → 3,046 líneas**).

### Tests completados (0C)
- [x] `apps/web/src/services/transactions/transactionRunner.test.js` (inmutabilidad `Date`/`Timestamp`, paridad Firestore por tipo, validación estricta con 0 escrituras, idempotencia en reintentos x3 con checkpoint compartido y `executeTransactionBatch` secuencial con actualización de balances/stock/CPP y `stopOnError`).

### Actualización Documental (Cierre 0C)
- [x] Actualizar `docs/transactions/TRANSACTION_FLOW_BLUEPRINT.md` (bugs resueltos, Lista A/B actualizada, Changelog).
- [x] Actualizar `docs/stores/TRANSACTION_STORE.md` (esquema, reset, delegación al runner, 3,046 líneas, Changelog).
- [x] Actualizar este documento (`FASE_0_HEADLESS_TRANSACTION_ENGINE_PLAN.md`) marcando todos los hitos completados.

### Verificación 0C
- [x] `npm run test -w web` pasa al 100% (`58/58` tests, `5` suites, `0` fallos, `903.54 ms`).
- [x] `npm run build -w web` compila sin errores (`1127 modules transformed`, `built in 23.27s`).

---

## Changelog

### [2026-12-19 - Versión 1.2.0]
- **Sub-fase 0C completada:**
  - Creado motor headless puro Node ESM `apps/web/src/services/transactions/transactionRunner.js` (`TransactionValidationError`, `hydrateTransactionPayload`, `executeTransactionPayload`, `executeTransactionBatch`) y suite `transactionRunner.test.js`.
  - Parametrizados `useTransaction.js`, `useInventory.js` (con `getBusinessStoreSafe()`) y `useExpenses.js` con `resolveBusinessId` opcional, y creado `firestoreTransactionAdapters.js`.
  - Integrado `transactionStore.js` (`addTransaction()` delega `remoteUpdate()` a `executeTransactionPayload()` + `createFirestoreTransactionAdapters()`; eliminada `processCompositionStockLogs` e imports sin uso; **4,188 → 3,046 líneas**, **-1,142 netas**).
  - Actualizada la documentación de cierre (`TRANSACTION_FLOW_BLUEPRINT.md`, `TRANSACTION_STORE.md` y este plan).
  - Verificación final: `npm run test -w web` (`tests 58 | suites 5 | pass 58 | fail 0 | duration_ms 903.5383`) y `npm run build -w web` (`✓ 1127 modules transformed. ✓ built in 23.27s`).

### [2026-12-19 - Versión 1.1.0]
- **Sub-fase 0B completada:** extracción de lógica de dominio 100% pura a `apps/web/src/domain/transactions/` (`incomeDomain.js`, `expenseDomain.js`, `transferAndEntityDomain.js`, `validateTransactionDraft.js`, `index.js`) con imports ESM relativos (`.js`) en `paymentCalculator.js`, `overheadClassifier.js` y `businessCapabilities.js`.
- Refactorizados los 13 componentes `.vue` del wizard/búsqueda para consumir la capa de dominio pura sin duplicación.
- Pruebas unitarias en verde (41/41) y build de producción Vite sin errores.

### [2026-12-16 - Versión 1.0.0]
- Creación del plan técnico vivo para la Fase 0 (Sub-fases 0A, 0B y 0C) basado en `TRANSACTION_FLOW_BLUEPRINT.md`.
