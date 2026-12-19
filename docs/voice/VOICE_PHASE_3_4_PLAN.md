# 🎙️ Plan Técnico de Implementación — Fases 3 y 4: Hidratador Frontend, Grabador Multiplataforma y UX de Confirmación 1-Tap (WALA)

**Última actualización:** 2026-12-19  
**Versión:** 1.1.0  
**Estado:** ✅ Completado (listo para piloto Fase 5)  
**Rama de trabajo:** `feat/voice-phase3-4-ui` *(partiendo de `feat/voice-phase1-2-gemini`)*  
**Referencias clave:**
- [TRANSACTION_FLOW_BLUEPRINT.md](../transactions/TRANSACTION_FLOW_BLUEPRINT.md) — Fuente única de verdad del flujo de transacciones WALA.
- [FASE_0_HEADLESS_TRANSACTION_ENGINE_PLAN.md](../transactions/FASE_0_HEADLESS_TRANSACTION_ENGINE_PLAN.md) — Dominio puro (`apps/web/src/domain/transactions/`) y motor headless (`apps/web/src/services/transactions/transactionRunner.js`).
- [VOICE_PHASE_1_2_PLAN.md](./VOICE_PHASE_1_2_PLAN.md) — Contrato congelado v1.0 de `processVoiceTransaction` (Sección 6: request, 15 campos de response, códigos `HttpsError` y `reason`).
- [DOC_MAINTENANCE_CHECKLIST.md](../DOC_MAINTENANCE_CHECKLIST.md) — Reglas de mantenimiento documental.

---

## Descripción General

Este documento define la arquitectura frontend, la normalización de errores, la lógica del semáforo de autonomía asistida, la resolución inline de ambigüedades, el diseño de componentes Vue editoriales y el plan de ejecución por etapas para las **Fases 3 y 4 del Motor de Transacciones por Voz de WALA**:

- **Fase 3 (Cliente Callable, Hidratador Completo, Re-hidratación Local y Guardado Real):**
  - Cliente callable robusto hacia `processVoiceTransaction` (`southamerica-east1`) con validaciones pre-vuelo y mapeo completo de errores a mensajes accionables en español peruano.
  - Evolución de `voicePreviewHydrator.js` (retrocompatible con `/pruebasvoz`) hacia el motor completo de evaluación, semáforo (`ready | needs_input | blocked`), correcciones deterministas de edge cases, sugerencias top-3 con los buscadores puros de Fase 0 y re-hidratación local instantánea sin volver a invocar a Gemini.
  - Composable orquestador `useVoiceTransactionHydrator.js` conectado a `executeTransactionBatch` / `createFirestoreTransactionAdapters` (Fase 0), refresco reactivo de stores/balances diarios, manejo aislado de fallos parciales y puentes limpios hacia el wizard manual (`BasicAccountingRecordsWrapper.vue`).
- **Fase 4 (Grabador Multiplataforma, UX 1-Tap, Bandeja de Multisolicitudes y Rollout con Feature Flag):**
  - Composable `useVoiceRecorder.js` compatible con Chrome/Android/Desktop (`audio/webm;codecs=opus` / `audio/webm`) y Safari/iOS (`audio/mp4` → normalizado en backend a `audio/m4a`), indicador de nivel de audio (`AnalyserNode` con degradación segura), auto-stop a `60 s`, verificación `<= 2 MB`, limpieza estricta de tracks y fallback a dictado escrito (`text`).
  - Componentes Vue mobile-first alineados al sistema editorial WALA (`bg-wala-paper`, `bg-wala-surface`, `border-wala-divider`, `font-display`/`font-mono`, `@iconoir/vue`): `VoiceCaptureModal.vue`, `VoiceOperationCard.vue`, `VoiceUnsupportedCard.vue` y `VoiceBatchReview.vue`.
  - Integración en producción en el dock operativo principal (`MainBtns.vue` dentro de `DashboardRedirect.vue`) con gating estricto por `settings/config.voiceTransactionsEnabled === true`, permiso `crearMovimientos`, apertura de caja activa y visibilidad discreta de cuota diaria.

---

## Progreso General (Checkpoints)

- [x] **Etapa 3A** — Cliente Callable, Normalización de Errores y Motor de Hidratación/Semáforo (Fase 3)
- [x] **Etapa 3B** — Composable Orquestador `useVoiceTransactionHydrator` + Guardado Real y Puentes al Wizard (Fase 3)
- [x] **Etapa 4A** — Grabador Multiplataforma `useVoiceRecorder` + Validación en `/pruebasvoz` (Fase 4)
- [x] **Etapa 4B** — Componentes UI de Confirmación 1-Tap y Bandeja de Multisolicitudes (Fase 4)
- [x] **Etapa 4C** — Integración en Producción con Feature Flag + Checklist Móvil + Cierre Documental (Fase 4)

---

## 1. Decisiones de Arquitectura y Hallazgos del Código Base

### 1.1 Reglas Cerradas (Invariantes)

1. **Cero duplicación de lógica contable:** toda operación de voz se hidrata y valida exclusivamente vía `apps/web/src/domain/transactions/**` y `hydrateTransactionPayload` / `executeTransactionPayload` / `executeTransactionBatch` de `apps/web/src/services/transactions/transactionRunner.js`.
2. **Evolución de `voicePreviewHydrator.js` (sin mappers paralelos):** se extiende `voicePreviewHydrator.js` (o se extrae núcleo a `voiceHydrator.js` re-exportado por `voicePreviewHydrator.js`) conservando 100% de compatibilidad con `/pruebasvoz` y `voicePreviewHydrator.test.js`.
3. **Correcciones deterministas de casos borde (Benchmark v2):**
   - **Granel por monto sin presentación:** en `income`, si un ítem tiene `soldByAmount > 0` y `presentationId == null` y existe producto en catálogo, resolver automáticamente la presentación fraccionaria/granel del producto (`allowSellByAmount: true` → `isBase: true` → `resolveDefaultSellPresentation(product)`), garantizando que `buildSaleLineItem()` calcule `quantity` y `adjustedPrice` con `quantityFromAmount()`.
   - **Delivery WhatsApp con costo explícito:** en `income`, si `salesChannel === 'DELIVERY'`, `deliveryPlatform === 'whatsapp'`, `deliveryCost > 0` y `isDeliveryFree == null`, asumir explícitamente `isDeliveryFree = false`.
4. **Re-hidratación local instantánea (0 consumo de cuota IA):** toda corrección del usuario en la tarjeta aplica un `patch` sobre el borrador crudo/estructurado en memoria y re-ejecuta `hydrateTransactionPayload()` + evaluación de semáforo localmente en `< 5 ms`, recalculando totales, envases (`packagingCost`), comisiones, detracción SPOT, `bucket`, `splits` y `statementLine` sin re-invocar `processVoiceTransaction`.
5. **Autonomía asistida (nunca guardado a ciegas):** cada operación se clasifica estrictamente en `ready` (Verde), `needs_input` (Ámbar) o `blocked` (Rojo). El botón de confirmación solo guarda ítems seleccionados en estado `ready`.
6. **Cero persistencia de audio:** ningún audio se almacena en `localStorage`, `IndexedDB`, Firestore ni Firebase Storage; existe solo en memoria RAM durante la grabación/envío y se libera inmediatamente al cancelar, enviar o desmontar.
7. **Runner de pruebas del workspace web:** `apps/web/package.json` usa **Node 22 native test runner (`node --test`)** en lugar de Vitest (`"test": "node --test src/utils/*.test.js src/domain/**/*.test.js src/services/**/*.test.js"`). Para mantener paridad con Fase 0 y cero dependencias extra, todos los módulos puros de servicios/hidratación/errores usarán Node ESM puro (sin imports de Vue/Pinia/Firebase/DOM en top-level) y ampliaremos el script `"test"` para cubrir `src/composables/**/*.test.js` (mockeando `MediaRecorder` / `navigator.mediaDevices` / API / runner con `node:test`).

### 1.2 Hallazgos Técnicos Clave del Código Existente (Prevención de Bugs)

Al inspeccionar el código actual de `apps/web/src/` se identificaron **5 detalles críticos** que el diseño debe atender explícitamente:

1. **Stock insuficiente vs `validation.valid` en `transactionRunner.js` (`L574–L584`):**
   - `buildSaleLineItem()` emite `'Stock insuficiente (requiere confirmación para proceder igual)'`, pero `hydrateTransactionPayload()` omite agregar ese mensaje a `errorsByStep` y lo coloca en `warnings[]`.
   - **Implicancia:** una venta con stock insuficiente y `proceedAnyway: false` sale con `validation.valid === true` pero con `warnings.length > 0`. Por lo tanto, el evaluador del semáforo **debe detectar explícitamente alertas de stock sin `proceedAnyway === true`** (evaluando `stockValidation` o los ítems con `trackStock && !proceedAnyway` contra `productsById`) para clasificar la operación en **`needs_input` (Ámbar)** y mostrar el toggle inline de confirmación, nunca en `ready` (Verde).
2. **Diferencia de etiquetas y sobrescritura en `transactionFlowStore.js` (`L102–L124`):**
   - `defineDynamicSteps('income')` nombra el paso 1 como `'Detalles pedido'` (mientras `validateTransactionDraft` usa `'Detalles ingreso'`) y además **sobrescribe** `transactionStore.transactionToAdd.value.salesChannel = 'LOCAL'`.
   - **Implicancia para el puente al wizard manual:** se debe llamar `flow.defineDynamicSteps(type)` **antes** de copiar los campos hidratados a `transactionStore.transactionToAdd.value`, y mapear `'Detalles ingreso' → 'Detalles pedido'` al buscar el índice del paso destino (`nextRequiredStep` o Preview si ya es válida).
3. **Reset automático en `BasicAccountingRecordsWrapper.vue` (`L19–L50`):**
   - Al montar con `?type=income|expense|transfer`, `BasicAccountingRecordsWrapper.vue` ejecuta `transactionStore.resetTransactionToAdd()`.
   - **Implicancia:** el puente de voz navegará con `query: { fromVoice: '1' }` (sin `type`) y `BasicAccountingRecordsWrapper.vue` respetará `fromVoice === '1'` para conservar intacto el borrador pre-hidratado y el paso asignado en `flow.currentStep`.
4. **Regla global de mayúsculas en `apps/web/src/style.css` (`L128–L131`):**
   - Todos los `<input type="text">` heredan `text-transform: uppercase` salvo que declaren `data-preserve-case="true"`.
   - **Implicancia:** los inputs de lenguaje natural (dictado escrito, dirección de delivery, notas) deben incluir `data-preserve-case="true"`.
5. **Guardia de apertura/cierre de caja en `NewRecordBtn.vue` (`L40–L80`) y región Firebase (`firebaseInit.js:56`):**
   - `functions` ya está inicializado en `southamerica-east1` con conexión automática al emulador `localhost:5001` en desarrollo.
   - `NewRecordBtn.vue` bloquea nuevos registros si no hay `opening` hoy o si ya existe `closure` hoy. El botón de voz en producción debe replicar exactamente esa guardia operativa, además del feature flag y permiso.
6. **Seguridad `firestore.rules` sobre `voiceUsage`:**
   - `firestore.rules` **no** define regla de lectura cliente para `businesses/{businessId}/voiceUsage/{dayKey}` (fuera de la regla temporal de desarrollo). Por seguridad y compatibilidad en producción, el cliente **nunca** debe leer `voiceUsage` directamente; `useVoiceAccess` usará exclusivamente `quotaRemaining` / `quotaLimit` devueltos por `processVoiceTransaction` (y `quotaInfo` en `resource-exhausted`) en el estado de sesión.
7. **Recálculo asíncrono de `dailySummaries` vs refresco inmediato en `ResumenDay.vue`:**
   - `onTransactionWrite` recalcula `businesses/{businessId}/dailySummaries/{day}` de forma asíncrona tras escribir la transacción, mientras `ResumenDay.vue` ya mantiene un listener `onSnapshot` (`startDailySummaryListener()`) sobre `dailySummary` y calcula en tiempo real desde `transactionStore.transactionsInStore.value` cuando hay movimientos hoy.
   - **Implicancia:** tras `executeTransactionBatch()`, el refresco post-guardado debe actualizar inmediatamente `transactionStore.transactionsInStore` (`getTransactionsToday()` / inserción inmediata) y sincronizar `accountsBalanceStore.setTransactions(...)`, dejando que el listener en tiempo real reciba el `dailySummary` actualizado sin disparar una lectura prematura (`forceReloadSummary()`) que compita por milisegundos contra `onTransactionWrite`.

---

## 2. Arquitectura Frontend Completa (Fases 3 + 4)

```mermaid
flowchart TD
  subgraph Capture["Fase 4A/4B — Captura Multiplataforma"]
    ENTRY["MainBtns.vue (Dock inferior)<br/>Gating: voiceTransactionsEnabled + permiso + caja abierta"]
    MODAL["VoiceCaptureModal.vue"]
    REC["useVoiceRecorder.js<br/>webm/opus (Chrome/Android) | mp4 (Safari/iOS)<br/>auto-stop 60s · <= 2 MB · AnalyserNode · cleanup tracks"]
    TXT["Input Texto Fallback<br/>1..2000 chars (data-preserve-case)"]
    ENTRY --> MODAL
    MODAL --> REC
    MODAL --> TXT
  end

  subgraph BackendBridge["Fase 3A — Cliente Callable y Errores"]
    API["voiceTransactionApi.js<br/>Pre-validación cliente + httpsCallable(southamerica-east1)<br/>Normalización de HttpsError + details.reason"]
    CF["Cloud Function: processVoiceTransaction<br/>(Gemini 3.1-flash-lite -> fallback 4-hydrogen)"]
    REC -->|"audioBase64, mimeType, durationSec"| API
    TXT -->|"text"| API
    API <-->|"onCall JSON v1.0"| CF
  end

  subgraph Orchestrator["Fase 3A/3B — Hidratación, Semáforo y Re-hidratación Local"]
    HYD_SVC["voicePreviewHydrator.js / voiceHydrator.js<br/>2 reglas edge-case + buscadores Fase 0 (top-3)<br/>evaluateVoiceDraftItem() + applyInlinePatchAndRehydrate()"]
    COMP["useVoiceTransactionHydrator.js<br/>Estado: idle | processing | review | saving | done | error<br/>draftItems[], unsupportedItems[], quotaRemaining"]
    DOMAIN["Fase 0 Dominio Puro<br/>hydrateTransactionPayload() + validateTransactionDraft()"]
    API -->|"result + quota + meta"| COMP
    COMP <-->|"0 llamadas extra a Gemini"| HYD_SVC
    HYD_SVC <--> DOMAIN
  end

  subgraph ReviewUI["Fase 4B — Revisión 1-Tap y Multisolicitudes"]
    BATCH["VoiceBatchReview.vue<br/>Transcript + selección múltiple + CTA único"]
    OPCARD["VoiceOperationCard.vue<br/>Semáforo: Verde / Ámbar / Bloqueado<br/>Resolución inline (chips/selectores/proceedAnyway)"]
    UNSUP["VoiceUnsupportedCard.vue<br/>Ej. compra materials -> prefillHint"]
    COMP --> BATCH
    BATCH --> OPCARD
    BATCH --> UNSUP
    OPCARD -->|"patchDraftItem(idx, patch)"| COMP
  end

  subgraph PersistAndEscape["Fase 3B — Guardado Real y Puente Manual"]
    RUNNER["Fase 0: executeTransactionBatch()<br/>+ createFirestoreTransactionAdapters()"]
    STORES["Refresco UI/Stores<br/>transactionStore.getTransactionsToday()<br/>accountsBalanceStore.setTransactions(...) (sin forceReloadSummary)"]
    WIZARD["BasicAccountingRecordsWrapper.vue (?fromVoice=1)<br/>transactionToAdd + transactionFlowStore.defineDynamicSteps()"]
    BATCH -->|"Confirmar y guardar (solo Verde seleccionados)"| RUNNER
    RUNNER -->|"Éxito total o reporte parcial reintentable"| STORES
    OPCARD -.->|"Editar en registro completo"| WIZARD
    UNSUP -.->|"Completar manualmente"| WIZARD
  end
```

---

## 3. Contrato de Errores Callable → Mensajes Humanos (Español Peruano)

Basado en la **Sección 6.3 de [VOICE_PHASE_1_2_PLAN.md](./VOICE_PHASE_1_2_PLAN.md)**, `apps/web/src/services/voice/voiceTransactionApi.js` normaliza tanto errores de pre-validación en cliente como cualquier `HttpsError` de Firebase Functions (`functions/<code>`) al objeto tipado:

```js
{
  code: string,        // ej. 'resource-exhausted', 'invalid-argument', 'unavailable', 'client-validation'
  reason: string|null, // ej. 'audio_too_long', 'quota_exhausted', 'feature_disabled', 'network_error'
  userMessage: string, // Mensaje claro y accionable en español peruano
  retryable: boolean,  // Si conviene mostrar botón "Reintentar"
  quotaInfo: { dayKey?: string, dailyLimit?: number, used?: number, quotaRemaining?: number } | null,
  requestId: string|null
}
```

### 3.1 Tabla Completa de Mapeo de Errores

| Origen / Código `HttpsError` | `details.reason` / Condición | `retryable` | `quotaInfo` | Mensaje humano en UI (Español peruano) | Acción sugerida en UI |
|---|---|---|---|---|---|
| `unauthenticated` | — | `false` | `null` | *"Tu sesión expiró. Vuelve a iniciar sesión para dictar movimientos."* | Botón ir a `/auth/login` |
| `permission-denied` | — | `false` | `null` | *"No tienes permiso para registrar movimientos en este negocio."* | Cerrar modal / consultar al gerente |
| `failed-precondition` | Sin `details.requestId` (flag apagado) | `false` | `null` | *"El registro por voz aún no está activado para este negocio."* | Ocultar acceso / ir a registro manual |
| `failed-precondition` | `details.requestId` presente (`GEMINI_API_KEY` ausente o error auth proveedor) | `false` | `null` | *"El servicio de voz no está disponible temporalmente. Puedes registrar tu movimiento manualmente."* | Botón **"Ir al registro manual"** |
| `resource-exhausted` | Cuota diaria agotada (`quotaRemaining: 0`) | `false` | `{ dayKey, dailyLimit, used, quotaRemaining: 0 }` | *"Alcanzaste tu límite de {dailyLimit} registros por voz hoy. Mañana se reinicia automáticamente."* | Deshabilitar envío + botón **"Registrar manualmente"** |
| `deadline-exceeded` | Timeout en Gemini (cuota reembolsada) | `true` | `null` | *"El procesamiento tardó demasiado. No se descontó de tu cuota; inténtalo nuevamente."* | Botón **"Reintentar"** |
| `unavailable` | Red / 5xx / 429 en proveedor (cuota reembolsada) | `true` | `null` | *"No pudimos conectarnos al servicio de voz. Revisa tu señal e inténtalo de nuevo (no consumió cuota)."* | Botón **"Reintentar"** |
| `internal` | JSON inválido o fallo interno | `true` | `null` | *"Ocurrió un problema procesando tu dictado. Intenta grabarlo de nuevo o escríbelo abajo."* | Botón **"Reintentar"** + switch a texto |
| `invalid-argument` | `audio_too_long` | `false` | `null` | *"El audio supera el máximo de 60 segundos. Graba un dictado más corto o divídelo en dos."* | Volver a grabar |
| `invalid-argument` | `audio_too_large` | `false` | `null` | *"El audio pesa más de 2 MB. Intenta grabar un mensaje más breve o escríbelo."* | Volver a grabar / modo texto |
| `invalid-argument` | `invalid_duration` / `missing_audio` / `invalid_base64` / `invalid_audio_payload` | `true` | `null` | *"No pudimos leer el audio grabado. Intenta hablar nuevamente o usa el modo escrito."* | Reintentar / modo texto |
| `invalid-argument` | `missing_mime_type` / `unsupported_mime_type` | `false` | `null` | *"Tu navegador generó un formato de audio no compatible. Puedes escribir tu registro aquí mismo."* | Cambiar automáticamente a modo texto |
| `invalid-argument` | `empty_text` / `invalid_text` / `missing_input` | `false` | `null` | *"Escribe o dicta al menos una operación antes de enviar."* | Enfocar input / micrófono |
| `invalid-argument` | `text_too_long` | `false` | `null` | *"El texto supera el máximo de 2,000 caracteres. Acórtalo o divídelo en dos envíos."* | Mantener texto editable |
| `invalid-argument` | `conflicting_modalities` / `invalid_payload` / sin `reason` | `false` | `null` | *"No pudimos validar los datos enviados. Recarga e inténtalo de nuevo."* | Botón **"Reintentar"** |
| Error de red navegador (`Failed to fetch` / `offline` / `functions/cancelled`) | Sin conexión | `true` | `null` | *"Parece que no tienes conexión a internet. Verifica tu señal e inténtalo nuevamente."* | Botón **"Reintentar"** |

### 3.2 Estados Especiales de Respuesta `200 OK` (No son errores de red)

- `result.status === 'inaudible'`: *"No pudimos escuchar bien tu audio. Acércate al micrófono e intenta de nuevo, o escríbelo."* (Acciones: **Grabar de nuevo** / **Escribir**).
- `result.status === 'no_operations'`: *"Escuchamos tu mensaje, pero no detectamos ninguna venta, gasto ni transferencia."* (Muestra `transcript` + botones **Intentar de nuevo** / **Editar texto**).
- `result.operations.length === 0 && result.unsupportedOperations.length > 0`: pasa a vista `review` mostrando directamente las tarjetas `VoiceUnsupportedCard` con su CTA **"Completar manualmente"**.

---

## 4. Semáforo de Autonomía Asistida y Mapa de Resolución Inline

### 4.1 Reglas Exactas del Semáforo (`readiness`)

La función `evaluateVoiceDraftItem(rawDraft, voiceMeta, context)` ejecuta `hydrateTransactionPayload(rawDraft, hydratorContext)` y determina el estado de forma 100% determinista:

1. **`blocked` (Rojo — no guardable desde voz sin cambiar política o fondos):**
   - Existe al menos un ítem en `marginIssues` con `isBlockedByPolicy === true` (MarginGuard bloquea precio bajo piso/costo y usuario sin `canBypassMargin`).
   - En `transfer`: `dailyBalances` provisto y `amount > maxAmount` (saldo insuficiente en cuenta origen).
   - En `expense` (no crédito / `paymentStatus !== 'pending'`): `dailyBalances` provisto y `paidNow > available` en `cash` o `bank` (saldo insuficiente).
   - *Acción permitida:* si es saldo insuficiente en gasto, el usuario puede cambiar la cuenta inline (ej. de `Efectivo` a `Banco`) o pasarlo a crédito/parcial para re-evaluar localmente; si sigue bloqueado, se marca rojo y no se puede confirmar. Si es bloqueo de margen en venta, se ofrece ajustar precio inline o abrir en wizard completo.
2. **`needs_input` (Ámbar — resoluble inline dentro de la tarjeta en 1–2 taps):**
   - No está en `blocked`, **y** cumple al menos una condición:
     - `validation.valid === false` (`missingFields.length > 0`).
     - Existe alguna ambigüedad bloqueante activa en `unresolvedAmbiguities[]` (aquellas de Gemini que aún no fueron resueltas por un parche del usuario).
     - Existe alerta de stock insuficiente en algún ítem de `income` sin confirmación explícita (`stockValidation.hasStockWarning === true && !item.proceedAnyway`).
3. **`ready` (Verde — lista para confirmar en 1 tap):**
   - No está en `blocked`, `validation.valid === true`, `unresolvedAmbiguities.length === 0` y 0 alertas de stock sin confirmar.

### 4.2 Mapa de Resolución Inline por `ambiguity.code`, `missingField` y Advertencia

Cada elemento de `inlineFixes[]` describe un control ligero renderizado dentro de `VoiceOperationCard.vue` sin salir al wizard:

| Origen (`ambiguity.code` / `missingField` / alerta) | Campo afectado | Control rápido inline en `VoiceOperationCard.vue` | Efecto en `applyInlinePatchAndRehydrate()` |
|---|---|---|---|
| `MISSING_PAYMENT_METHOD` / `account` / `payments` / `paymentStatus` | `paymentInput.method` | **Chips táctiles 1-tap:** en `income`: `Efectivo`, `Yape`, `Plin`, `Banco`. En `expense`: `Efectivo`, `Banco` (+ chip `Crédito / Fiado` opcional). | Actualiza `paymentInput.method` (y limpia `MISSING_PAYMENT_METHOD`). Re-calcula `payments[]` y `paymentStatus`. |
| `MISSING_PRICE` / `items` (precio = 0) | `items[i].price` | **Input numérico compacto (`S/`)** junto al ítem afectado. | Actualiza `price` / `listPrice` del ítem, limpia `MISSING_PRICE` y recalcula `amount`, comisión y SPOT. |
| `MISSING_AMOUNT` / `amount` | `amount` | **Input numérico compacto (`S/`)** en gasto o transferencia. | Actualiza `amount`, limpia `MISSING_AMOUNT`, recalcula `payments[]`, `splits` (si `MIXED`) y valida saldo. |
| `AMBIGUOUS_PRODUCT_MATCH` | `items[i]` | **Selector rápido top-3 candidatos** calculados con `buildProductSearchIndex` + `searchProductsByTokens` sobre `rawName` / `suggestedOptions`, más opción *"Crear como producto nuevo"* y acceso claro **"¿No está en catálogo? Abrir flujo completo"**. | Asigna `selectedProductUuid`, `oldOrNewProduct: 'old'`, `description`, `price` de catálogo y limpia `AMBIGUOUS_PRODUCT_MATCH`. |
| `AMBIGUOUS_VARIANT` | `items[i].variantId` | **Chips de variantes activas** del producto (`product.variantCombos.filter(v => v.isActive !== false)`). | Asigna `variantId`, `variantLabel`, `variantSku`, `variantStock` y limpia `AMBIGUOUS_VARIANT`. |
| `MISSING_CLIENT_FOR_DELIVERY` / `MISSING_CLIENT_FOR_CREDIT` / `AMBIGUOUS_CLIENT_MATCH` / `clientId` | `clientId`, `clientName`, `deliveryAddress` | **Buscador/chips top-3 clientes** usando `searchEntitiesByTokens(clients, query)` (excluyendo `anonymous-client` si es `DELIVERY`). Auto-rellena `deliveryAddress` si el cliente ya tiene dirección guardada. Si no existe en catálogo, muestra acceso claro **"Crear cliente en flujo completo"**. | Asigna `clientId`, `clientName`, `clientRucOrDni`, hereda `address` si estaba vacía y limpia ambigüedad de cliente. |
| `MISSING_DELIVERY_ADDRESS` / `deliveryAddress` | `deliveryAddress` | **Input de texto corto** (`data-preserve-case="true"`, placeholder *"Ej. Av. Larco 450, Miraflores"*). | Asigna `deliveryAddress` y limpia `MISSING_DELIVERY_ADDRESS`. |
| `deliveryPlatform` / `platformCommissionPct` | `salesChannel`, `deliveryPlatform` | **Chips de canal** (`Local` / `Para llevar` / `Delivery`) + **chips de plataformas habilitadas** (`WhatsApp`, `Rappi`, `PedidosYa`, etc.) + costo envío/toggle gratis si WhatsApp. | Actualiza canal/plataforma, recalcula `packagingItems`, `packagingCost`, `platformCommissionAmount` y `amount`. |
| `MISSING_SUPPLIER` / `AMBIGUOUS_SUPPLIER_MATCH` / `supplierId` | `supplierId`, `supplierName` | **Buscador/chips top-3 proveedores** usando `searchEntitiesByTokens(suppliers, query)`. Si no existe en catálogo, muestra acceso claro **"Crear proveedor en flujo completo"**. | Asigna `supplierId`, `supplierName` y limpia ambigüedad de proveedor. |
| `MISSING_LABOR_ROLE` / `paylabor` | `paylabor` | **3 chips claros:** `Atención directa` (`DIRECT_SERVICE`), `Producción` (`PRODUCTION_SUPPORT`), `Administración` (`ADMIN_SUPPORT`). | Asigna `paylabor`, re-ejecuta `configureLaborExpense` → recalcula `bucket` y `statementLine`. |
| `MISSING_OVERHEAD_USAGE` / `overheadUsage` / `splits` | `overheadUsage`, `producePercentage` | **3 chips claros:** `Producción` (`PRODUCE`), `Administración` (`ADMIN`), `Mixto (50/50)` (`MIXED`, con presets rápidos `50/50`, `70/30`, `30/70`). | Asigna `overheadUsage` (+ `producePercentage` si `MIXED`), re-ejecuta `configureOverheadExpense` → recalcula `bucket` y `splits[]`. |
| `AMBIGUOUS_TRANSFER_DIRECTION` / `fromAccount` / `toAccount` | `fromAccount`, `toAccount` | **2 chips direccionales:** `Efectivo → Banco (Depósito)` y `Banco → Efectivo (Retiro)`. | Asigna `fromAccount` y `toAccount`, valida saldo origen contra `dailyBalances`. |
| Alerta stock insuficiente (`hasStockWarning && !proceedAnyway`) | `items[i].proceedAnyway` | **Checkbox / toggle explícito:** *"Stock actual: X. Confirmar venta igual (descontar hasta 0)"*. | Marca `items[i].proceedAnyway = true`, recalcula `quantityForStock`/`actualQuantity` y quita el estado Ámbar. |
| `LOW_CONFIDENCE_TRANSCRIPT` | Revisión visual | **Banner informativo ámbar** con el fragmento transcrito + confirmación *"Los datos se ven bien"* (marca revisado) o edición de monto/ítem. | Marca `confidenceReviewed = true` tras revisión o parche manual. |

> [!TIP]
> **Escape hatch universal:** toda tarjeta `VoiceOperationCard.vue` incluye además una acción secundaria discreta (**"Editar en registro completo"**) que hidrata `transactionToAdd` y abre `BasicAccountingRecordsWrapper.vue` en el paso exacto necesario (o en Preview si ya está en Verde).

---

## 5. Diseño de Componentes UI (Fase 4) y Punto de Entrada en Producción

### 5.1 Alineación 100% con el Sistema de Diseño Editorial WALA

Los componentes vivirán en `apps/web/src/components/voice/` usando estrictamente los tokens de `apps/web/tailwind.config.js` y `apps/web/src/style.css`:

- **Superficies y bordes:** fondo de hoja `bg-wala-paper` (`#FAF8F5`), tarjetas planas `bg-wala-surface` (`#FFFFFF`) con borde `border border-wala-divider` (`#D6CFC4`), cero sombras pesadas ni cajas anidadas redundantes.
- **Tipografía:** encabezados en `font-display font-bold text-wala-ink`, cuerpo en `font-sans text-wala-ink-secondary`, montos y contadores en `font-mono tabular-nums`.
- **Semántica cromática:**
  - Venta (`income`) / Semáforo Verde (`ready`): `text-wala-in`, `bg-wala-in-soft`.
  - Gasto (`expense`) / Semáforo Rojo (`blocked`): `text-wala-out`, `bg-wala-out-soft`.
  - Transferencia (`transfer`) / Botón de voz secundario-sistema: `text-wala-system`, `bg-wala-system-soft` (o `bg-wala-primary` para CTA principal de confirmación/grabación).
  - Semáforo Ámbar (`needs_input`) y tarjetas fuera de v1: `bg-wala-highlight` (`#FBECC8`) / bordes ámbar sobrios.
- **Iconografía y transiciones:** `@iconoir/vue` (`Microphone`, `Square`, `Check`, `WarningTriangle`, `EditPencil`, `Trash`, `Refresh`, `Xmark`, `SendDiagonal`) + clases `.wala-sheet`, `.wala-slide`, `.wala-fade`, `.wala-focus`.

### 5.2 Catálogo de Componentes Vue (`apps/web/src/components/voice/`)

| Componente | Responsabilidad | Props / Emits clave |
|---|---|---|
| `VoiceCaptureModal.vue` | Sheet responsive mobile-first (bottom sheet en `< 640px`, modal centrado `max-w-xl` en desktop). Orquesta estados `idle`, `recording`, `processing`, `review`, `saving`, `done`, `error`. Incluye botón circular de micrófono (tap-to-record / tap-to-stop), medidor visual de nivel de voz, contador `00:00 / 01:00` (aviso visual desde `00:50`), botón cancelar y toggle rápido **"O escribe rápido"** con chips de ejemplo en español peruano. | Props: `open`, `businessId`. Emits: `close`, `saved(batchReport)`, `quota-updated({ quotaRemaining, quotaLimit })`. |
| `VoiceOperationCard.vue` | Tarjeta editorial de una operación soportada (`income`, `expense`, `transfer`). Header con checkbox (si hay `>1` operaciones), badge de tipo (`Venta` / `Gasto` / `Transferencia`), pill de semáforo (`Lista` / `Falta un dato` / `Bloqueada`) y total autoritativo calculado por Fase 0. Muestra desglose compacto (ítems, presentaciones/granel, envases `packagingCost`, delivery/comisión, detracción SPOT si aplica, cuenta y cliente/proveedor). Renderiza el bloque de **resolución rápida inline** solo cuando `inlineFixes.length > 0` o hay warning/bloqueo. Pie discreto con **"Editar en flujo completo"** y descartar. | Props: `item`, `index`, `multiMode`, `catalog`, `deliveryPlatforms`. Emits: `patch(patch)`, `toggle-select`, `remove`, `open-manual`. |
| `VoiceUnsupportedCard.vue` | Tarjeta informativa para `unsupportedOperations[]` (principalmente `materials_purchase_manual_only`). Explica en lenguaje claro por qué requiere el flujo guiado (*"Las compras de insumos controlan empaques y costo promedio en el flujo guiado"*), muestra fragmento/resumen/monto estimado del `prefillHint` y ofrece el botón **"Completar manualmente"**. | Props: `item`, `index`. Emits: `open-manual`. |
| `VoiceBatchReview.vue` | Bandeja de revisión y confirmación. Muestra la transcripción arriba (colapsable si es larga) con aviso de baja confianza si aplica, apila `VoiceOperationCard` y `VoiceUnsupportedCard`, gestiona la selección de multisolicitudes, **valida el saldo acumulado por cuenta (`cash`/`bank`) cuando hay varios gastos/transferencias al contado seleccionados en el mismo lote** (mostrando alerta clara con déficit por cuenta) y presenta el dock inferior con botón principal único (**"Confirmar y guardar"** o **"Guardar N registros"**) habilitado únicamente cuando hay `>= 1` ítem seleccionado, **todos** los seleccionados están en `ready` y no existe déficit acumulado de saldo en el lote. Tras guardar, muestra resumen final y, ante fallo parcial, conserva solo las operaciones fallidas con botón **"Reintentar fallidos"** sin duplicar las ya guardadas. | Props: `state` (de `useVoiceTransactionHydrator`), `catalog`, `deliveryPlatforms`. Emits: `confirm-save`, `retry-failed`, `patch-item`, `toggle-item`, `remove-item`, `open-manual`, `open-unsupported`, `record-again`, `close`. |

### 5.3 Punto Exacto de Entrada en la Navegación Actual de WALA

1. **Entrada principal — Dock inferior del Dashboard (`apps/web/src/components/Dashboard/MainBtns.vue`, montado en `apps/web/src/views/dashboard/DashboardRedirect.vue`):**
   - Actualmente `MainBtns.vue` tiene 2 botones: `AccountBalanceBtn` (`APERTURAR`/`CERRAR`, `flex-[2]`) y `NewRecordBtn` (`REGISTRAR`, `flex-[3]`).
   - Cuando se cumplen las **2 condiciones de visibilidad**:
     1. `settings/config.voiceTransactionsEnabled === true` (cargado para `businessId` activo vía `useBusinessSettings().getConfig(businessId)` con caché ligera por `businessId`), y
     2. el usuario tiene permiso de crear movimientos (`businessStore.isCurrentUserManager || userStore.isCurrentBusinessManager || userStore.hasPermission('crearMovimientos') || businessStore.hasPermission('crearMovimientos')`),
   - se renderiza un botón ergonómico de micrófono (**`VoiceEntryBtn.vue`** o botón dedicado dentro de `MainBtns.vue`) en la zona del pulgar junto a `REGISTRAR` (`min-h-[48px]`, `min-w-[52px]` en móvil con icono `Microphone` + etiqueta `"Voz"` en `sm+`), manteniendo el diseño editorial limpio sin romper el equilibrio del dock en `375px`.
   - **Comportamiento operativo:**
     - Si la caja del día **no está abierta** o **ya está cerrada**, muestra el mismo estilo sobrio bloqueado que `NewRecordBtn` y el mismo toast informativo (*"Debes aperturar primero."* / *"Ya cerraste hoy..."*).
     - Si `quotaRemaining !== null && quotaRemaining <= 5 && quotaRemaining > 0`, muestra un indicador discreto (`Quedan N`).
     - Si `quotaRemaining === 0`, deshabilita el botón con tooltip/toast claro (*"Alcanzaste tu límite diario de voz. Se reinicia mañana."*).
   - Al tocar el botón habilitado, abre `VoiceCaptureModal.vue` montado en `DashboardRedirect.vue` (o gestionado por `MainBtns.vue` con `<Teleport to="body">`).
2. **Post-guardado en producción (sin condición de carrera con `onTransactionWrite`):**
   - Tras completar `executeTransactionBatch()`, se insertan/sincronizan inmediatamente las transacciones guardadas en `transactionStore.transactionsInStore` (vía refresco de `getTransactionsToday()` o merge inmediato de los documentos persistidos) y se actualiza `accountsBalanceStore.setTransactions(...)` para que `ResumenDay.vue` y `ListRecordByDay.vue` reflejen el saldo real al instante.
   - Para `dailySummaries/{day}` (recalculado de forma asíncrona por la Cloud Function `onTransactionWrite`), se confía en el listener en tiempo real ya activo en `ResumenDay.vue` (`accountsBalanceStore.startDailySummaryListener()`) evitando disparar un `forceReloadSummary()` inmediato que pueda leer el resumen anterior antes de que termine el trigger; solo si el listener no está activo se programa un refresco diferido no destructivo.

---

## 6. Desglose de las 5 Etapas Ejecutables (`3A` – `4C`)

### Etapa 3A — Cliente Callable, Normalización de Errores y Motor de Hidratación/Semáforo (Fase 3)

**Objetivo:** Construir el cliente seguro hacia `processVoiceTransaction` y evolucionar el hidratador puro con las 2 reglas deterministas, búsqueda de candidatos top-3, clasificación de semáforo y re-hidratación local instantánea.

#### Checklist de tareas
- [x] Crear `apps/web/src/services/voice/voiceTransactionApi.js`:
  - Exportar constantes `VOICE_CLIENT_LIMITS` (`maxAudioBytes: 2 * 1024 * 1024`, `maxAudioDurationSec: 60`, `maxTextLength: 2000`, `acceptedMimeTypes`).
  - Exportar `validateVoiceClientRequest(payload)` (validación pre-vuelo en cliente sin consumir red ni cuota).
  - Exportar `normalizeVoiceCallableError(error)` mapeando todos los `HttpsError` + `details.reason` de la Sección 3.1 a `{ code, reason, userMessage, retryable, quotaInfo, requestId }`.
  - Exportar `createVoiceTransactionApi({ callable } = {})` y `callProcessVoiceTransaction(payload, options)`:
    - Usa `httpsCallable(functions, 'processVoiceTransaction')` (instancia `southamerica-east1` de `@/firebaseInit`, con import dinámico lazy para mantener compatibilidad total con `node --test` en Node ESM).
- [x] Evolucionar `apps/web/src/services/voice/voicePreviewHydrator.js` (conservando 100% compatibilidad con `mapVoiceOperationToRawPayload` y `previewVoiceTransactions` en `/pruebasvoz`):
  - Regla determinista 1: si en `income` un ítem trae `soldByAmount > 0` y `presentationId == null`, resolver presentación fraccionaria (`allowSellByAmount: true`) o presentación base (`resolveDefaultSellPresentation`).
  - Regla determinista 2: si `salesChannel === 'DELIVERY'`, `deliveryPlatform === 'whatsapp'`, `deliveryCost > 0` y `isDeliveryFree == null`, asignar `isDeliveryFree = false`.
  - Integrar buscadores puros de Fase 0 (`buildProductSearchIndex`, `searchProductsByTokens`, `searchEntitiesByTokens`) para sugerir candidatos top-3 ante `AMBIGUOUS_PRODUCT_MATCH`, `AMBIGUOUS_CLIENT_MATCH` y `AMBIGUOUS_SUPPLIER_MATCH`, marcando `canOpenManualForNewEntity: true` cuando el catálogo no contenga coincidencias (para que Fase 4B muestre acceso directo al flujo completo).
  - Exportar `evaluateVoiceDraftItem(rawDraft, voiceMeta, context)` retornando `{ operationIndex, type, sourceFragment, confidence, voiceOperation, rawPayload, hydratedPayload, totals, validation, readiness: 'ready' | 'needs_input' | 'blocked', blockReasons[], inlineFixes[], warnings[], stockIssues[], marginIssues[], costIncreaseAlerts[], unresolvedAmbiguities[], summary }`.
  - Exportar `validateVoiceBatchBalances(draftItems, dailyBalances)` para simular secuencialmente el impacto acumulado en `cash` y `bank` de los ítems seleccionados en el lote (ingresos cobrados + egresos al contado/parciales + transferencias), reportando déficits acumulados por cuenta e índices afectados antes de guardar.
  - Exportar `applyInlinePatchAndRehydrate(draftItem, patch, context)` para aplicar correcciones inline en memoria (cuenta, precio, monto, producto/variante, cliente, dirección, canal/plataforma/delivery, proveedor, `paylabor`, `overheadUsage`/`splits`, dirección de transferencia, `proceedAnyway`, revisión de baja confianza) y re-ejecutar `evaluateVoiceDraftItem` sin llamar a Gemini.
- [x] Crear/ampliar pruebas unitarias en `node:test`:
  - `apps/web/src/services/voice/voiceTransactionApi.test.js` (validación pre-vuelo audio/texto, exclusión mutua, mapeo de los 14 `reason` y todos los códigos `HttpsError`, simulación callable exitoso y con error).
  - Ampliar `apps/web/src/services/voice/voicePreviewHydrator.test.js` (los 2 edge cases deterministas, los 3 estados de semáforo `ready`/`needs_input`/`blocked`, stock insuficiente sin `proceedAnyway` → `needs_input` → con `proceedAnyway` → `ready`, candidatos top-3 en ambigüedades, y re-hidratación local con recálculo de totales/envases/comisión/SPOT).

#### Criterios de aceptación
- `npm test -w web` pasa al 100% (Node ESM puro, sin red ni emuladores).
- `npm run build -w web` compila sin errores.
- `/pruebasvoz` sigue funcionando sin regresiones.

**Commit sugerido:** `feat(voice): add Phase 3A callable client, error normalizer, and readiness hydrator`

---

### Etapa 3B — Composable Orquestador `useVoiceTransactionHydrator` + Guardado Real y Puentes al Wizard (Fase 3)

**Objetivo:** Crear el composable reactivo completo que conecta `voiceTransactionApi`, el hidratador de Etapa 3A, `executeTransactionBatch` de Fase 0 y los puentes hacia `BasicAccountingRecordsWrapper.vue`.

#### Checklist de tareas
- [x] Crear `apps/web/src/services/voice/voiceWizardBridge.js` (helpers puros y testeables para hidratación de `transactionToAdd` + cálculo de paso objetivo):
  - `buildManualWizardStateFromDraft(draftItem, context)` (mapea `'Detalles ingreso' → 'Detalles pedido'`, o Preview si `validation.valid === true`).
  - `buildManualWizardStateFromUnsupported(unsupportedItem, context)` (prellena `expense/materials` con `prefillHint` en paso `'Detalles egreso'`, o tipo aproximado si `unsupported_operation_type`).
- [x] Crear `apps/web/src/composables/useVoiceTransactionHydrator.js`:
  - Estado reactivo completo: `status` (`'idle' | 'processing' | 'review' | 'saving' | 'done' | 'error'`), `transcript`, `overallConfidence`, `voiceStatus`, `quotaRemaining`, `quotaLimit`, `dayKey`, `draftItems[]` (con `id`, `selected`, `readiness`, `hydratedPayload`, `inlineFixes`, `saveStatus: 'pending' | 'saved' | 'failed'`, `saveResult`, `saveError`), `unsupportedItems[]`, `globalAmbiguities[]`, `lastMeta` (`requestId`, `modelId`, `finalModel`, `thinkingLevel`, `escalated`, `latencyMs`, `usage`, `estimatedCostUsd`), `error`, `lastSaveReport`.
  - Computeds de conveniencia: `selectedDraftItems`, `batchBalanceValidation` (evaluado vía `validateVoiceBatchBalances` sobre los seleccionados), `canConfirmSave` (al menos 1 seleccionado, todos seleccionados en `'ready'` y `batchBalanceValidation.valid === true`), `readyCount`, `needsInputCount`, `blockedCount`, `hasFailedItems`.
  - Acciones:
    - `submitVoiceInput(input)` (`{ audioBase64, mimeType, durationSec }` o `{ text }`)
    - `patchDraftItem(index, patch)` (re-hidratación local instantánea)
    - `toggleDraftSelection(index)` / `removeDraftItem(index)`
    - `confirmAndSaveSelected()` → ejecuta `executeTransactionBatch()` secuencialmente sobre ítems seleccionados en estado `'ready'` con `createFirestoreTransactionAdapters({ businessId, user })`, sincroniza de inmediato `transactionStore` + `accountsBalanceStore.setTransactions(...)` (evitando carrera de milisegundos con el recálculo asíncrono de `dailySummaries` en `onTransactionWrite`), y ante fallo parcial marca los guardados como `saved` y conserva únicamente los fallidos reintentables (sin duplicar los ya persistidos).
    - `retryFailedItems()` → reintenta únicamente ítems con `saveStatus === 'failed'`.
    - `openDraftInManualWizard(index)` y `openUnsupportedInManualWizard(index)` → ejecutan `defineDynamicSteps(type)` antes de hidratar `transactionToAdd`, asignan `flow.currentStep` y navegan con `query: { fromVoice: '1' }`.
    - `reset()`
  - Inyección opcional de dependencias (`{ api, executeBatch, loadContext, onAfterSave, wizardNavigator }`) para pruebas deterministas 100% aisladas.
- [x] Actualizar `apps/web/src/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue`:
  - En `onMounted`, si `route.query.fromVoice === '1'`, no ejecutar `resetTransactionToAdd()` ni sobrescribir `flow.currentStep` (manteniendo el estado pre-hidratado por el puente de voz).
- [x] Actualizar `apps/web/package.json` (`"test"` incluye `src/composables/**/*.test.js`) y crear `apps/web/src/composables/useVoiceTransactionHydrator.test.js`:
  - Cobertura: 1 operación lista + guardado real mockeado; lote de 3 operaciones; fallo parcial (2 guardadas + 1 fallida) y reintento sin duplicar; `patchDraftItem` pasando una tarjeta de `needs_input` (Ámbar) a `ready` (Verde) con 0 llamadas extra a Gemini; apertura de borrador y de `materials_purchase_manual_only` en wizard manual.

#### Criterios de aceptación
- `npm test -w web` pasa al 100%.
- `npm run build -w web` compila sin errores.
- Ningún reintento tras fallo parcial vuelve a ejecutar transacciones que ya devolvieron `success: true`.

**Commit sugerido:** `feat(voice): add Phase 3B useVoiceTransactionHydrator composable, batch save, and manual wizard bridge`

---

### Etapa 4A — Grabador Multiplataforma `useVoiceRecorder` + Validación en `/pruebasvoz` (Fase 4)

**Objetivo:** Construir un grabador de audio multiplataforma robusto (Chrome/Android/Desktop + Safari/iOS) con liberación garantizada de recursos y conectarlo junto a `useVoiceTransactionHydrator` en `/pruebasvoz` para pruebas E2E en emulador y móvil.

#### Checklist de tareas
- [x] Crear `apps/web/src/composables/useVoiceRecorder.js`:
  - Detección ordenada con `MediaRecorder.isTypeSupported(...)`: `audio/webm;codecs=opus` → `audio/webm` → `audio/mp4` → `''` (fallback seguro del navegador).
  - Temporizador preciso de `durationSec` (`elapsedMs` / `durationSec`), advertencia reactiva `isNearLimit` (`>= 50 s`) y auto-detención estricta a los `60 s`.
  - Validación de grabación mínima (`< 0.5 s` bloqueada con mensaje claro) y límite de tamaño (`<= 2 MB` = `2,097,152` bytes).
  - Conversión limpia de `Blob` a `audioBase64` puro (sin prefijo `data:...;base64,`).
  - Indicador reactivo `audioLevel` (`0..1`) usando `AudioContext` + `AnalyserNode` con degradación segura (`0` sin lanzar errores) si Safari/navegador restringe Web Audio.
  - Mapeo explícito de errores de navegador (`NotAllowedError` / `PermissionDeniedError`, `NotFoundError`, `NotReadableError`, `OverconstrainedError`, `MediaRecorder` no soportado) a mensajes claros + sugerencia de modo escrito (`fallbackToTextRecommended: true`).
  - Limpieza garantizada (`stopTracks()`, cierre de `AudioContext`, `clearInterval`, `cancelAnimationFrame`) en `stop()`, `cancel()` y `onUnmounted()`.
  - Cero almacenamiento en `localStorage`, `IndexedDB` ni Storage.
- [x] Actualizar `apps/web/src/views/testing/VoiceTesting.vue` (`/pruebasvoz`):
  - Reemplazar la lógica manual de `MediaRecorder` y llamada directa `httpsCallable` por `useVoiceRecorder` y `useVoiceTransactionHydrator`.
  - Mostrar semáforo (`ready | needs_input | blocked`), resolución inline de prueba y un switch explícito (apagado por defecto) **"Permitir guardado real en emulador"** para probar `confirmAndSaveSelected()` en emuladores locales antes de producción.
- [x] Crear `apps/web/src/composables/useVoiceRecorder.test.js`:
  - Tests con mocks de `MediaRecorder`, `navigator.mediaDevices` y `FileReader`: selección MIME Chrome (`webm;codecs=opus`) vs Safari (`audio/mp4`), auto-stop a `60 s`, rechazo `< 0.5 s`, rechazo `> 2 MB`, conversión base64 sin prefijo, manejo de `NotAllowedError` / `NotFoundError` / sin `MediaRecorder`, y verificación de que `track.stop()` se invoca en `stop()` y `cancel()`.

#### Criterios de aceptación
- `npm test -w web` pasa al 100%.
- `npm run build -w web` compila sin errores.
- `/pruebasvoz` permite grabar audio en Chrome y Safari, ver nivel de voz, normalizar MIME y ejercitar el flujo completo de Fase 3.

**Commit sugerido:** `feat(voice): add Phase 4A cross-platform useVoiceRecorder composable and wire /pruebasvoz`

---

### Etapa 4B — Componentes UI de Confirmación 1-Tap y Bandeja de Multisolicitudes (Fase 4)

**Objetivo:** Implementar la experiencia editorial mobile-first de captura, revisión 1-tap, resolución inline de ambigüedades y bandeja de multisolicitudes bajo `apps/web/src/components/voice/`.

#### Checklist de tareas
- [x] Crear `apps/web/src/components/voice/VoiceCaptureModal.vue`:
  - Bottom sheet mobile-first (`wala-sheet`) / modal centrado desktop sobre `bg-wala-paper` / `bg-wala-surface`.
  - Modo Audio: botón grande táctil (tocar para grabar / tocar para detener), indicador de nivel de voz, contador `00:00 / 01:00` en `font-mono tabular-nums`, alerta desde `00:50`, botón cancelar.
  - Switch rápido **"O escribe rápido"** (modo `text`, `data-preserve-case="true"`, contador `0 / 2000` y 3 chips de ejemplo en español peruano).
  - Estados visuales claros: `processing` (*"Escuchando y ordenando tus registros..."*), `inaudible`, `no_operations`, error recuperable con botón **"Reintentar"** y cambio directo a texto si falla micrófono.
- [x] Crear `apps/web/src/components/voice/VoiceOperationCard.vue`:
  - Header con checkbox en multisolicitudes, badge de tipo (`Venta` / `Gasto` / `Transferencia`), pill de semáforo (Verde `Lista` / Ámbar `Falta un dato` / Rojo `Bloqueada`) y total autoritativo en `font-mono tabular-nums`.
  - Resumen editorial limpio: ítems (cantidad, presentación/granel, variante, descuento), envases (`packagingCost`) y delivery/comisión si aplica, detracción SPOT si aplica, cuenta y cliente/proveedor.
  - Bloque de **resolución rápida inline** (solo visible si `inlineFixes.length > 0` o bloqueado): chips de cuenta, canal/plataforma, `paylabor`, `overheadUsage` (+ presets `MIXED`), dirección de transferencia, input numérico de precio/monto, input de dirección (`data-preserve-case="true"`), selector top-3 de producto/cliente/proveedor/variante (con acceso explícito **"¿No está en catálogo? Abrir en flujo completo"** cuando no haya coincidencia) y toggle explícito `proceedAnyway` para stock insuficiente.
  - Pie con acción secundaria discreta **"Editar en flujo completo"** y descartar.
- [x] Crear `apps/web/src/components/voice/VoiceUnsupportedCard.vue`:
  - Explicación clara para operaciones fuera de v1 (`materials_purchase_manual_only`, `unsupported_operation_type`), resumen del `prefillHint` y CTA **"Completar manualmente"**.
- [x] Crear `apps/web/src/components/voice/VoiceBatchReview.vue`:
  - Encabezado con `transcript` (y aviso si `globalAmbiguities` o `overallConfidence < 0.65`).
  - Lista de `VoiceOperationCard` + `VoiceUnsupportedCard`.
  - Alerta de **saldo acumulado insuficiente en el lote** cuando varios gastos/transferencias al contado seleccionados superan en conjunto el saldo disponible de `cash` o `bank`, indicando qué cuenta se queda corta y cuánto falta.
  - Dock inferior con botón único principal (**"Confirmar y guardar"** / **"Guardar N registros"**) habilitado solo si hay seleccionados, todos están en `ready` y el saldo acumulado del lote es válido.
  - Vista de resultado `done`: resumen de registros guardados y manejo aislado de fallos parciales con **"Reintentar fallidos"** sin duplicar los ya guardados.
- [x] Agregar pruebas de lógica/presentación de tarjetas y revisión (`apps/web/src/services/voice/voiceUiHelpers.test.js` o pruebas de estado/interacción) y verificar build de Vite.

#### Criterios de aceptación
- `npm test -w web` pasa al 100%.
- `npm run build -w web` compila sin errores ni warnings críticos de Vue/Tailwind.
- Cero colores hardcodeados fuera del sistema editorial WALA (`wala-*`); todos los inputs de texto libre incluyen `data-preserve-case="true"`.

**Commit sugerido:** `feat(voice): add Phase 4B 1-tap confirmation cards, inline fixes, and batch review UI`

---

### Etapa 4C — Integración en Producción con Feature Flag + Checklist Móvil + Cierre Documental (Fase 4)

**Objetivo:** Exponer la entrada de voz en producción bajo feature flag y permisos, validar paridad mobile (`375px`) y desktop, y cerrar la documentación lista para el piloto de Fase 5.

#### Checklist de tareas
- [x] Crear composable ligero `apps/web/src/composables/useVoiceAccess.js`:
  - Lee `voiceTransactionsEnabled` y `voiceDailyLimit` desde `businesses/{businessId}/settings/config` (vía `useBusinessSettings().getConfig(businessId)`).
  - **Sin lectura directa a `voiceUsage/{dayKey}`:** `firestore.rules` no expone lectura cliente para `voiceUsage`; el estado de `quotaRemaining` se alimenta exclusivamente en sesión a partir de la respuesta de `processVoiceTransaction` (y `quotaInfo` si llega `resource-exhausted`).
  - Evalúa permiso de crear movimientos (`businessStore.isCurrentUserManager || userStore.isCurrentBusinessManager || userStore.hasPermission('crearMovimientos') || businessStore.hasPermission('crearMovimientos')`).
  - Expone `isVoiceVisible` (`flag === true && hasCreatePermission`), `quotaRemaining`, `quotaLimit`, `isQuotaLow` (`quotaRemaining !== null && quotaRemaining > 0 && quotaRemaining <= 5`), `isQuotaExhausted` (`quotaRemaining === 0`), y `updateQuotaFromResponse({ quotaRemaining, quotaLimit })`.
- [x] Integrar punto de entrada `apps/web/src/components/voice/VoiceEntryBtn.vue` en `apps/web/src/components/Dashboard/MainBtns.vue`:
  - Botón de voz (`VoiceEntryBtn.vue`) visible **únicamente** si `isVoiceVisible === true` (mantiene intacto el layout 2:3 de `MainBtns.vue` cuando está oculto).
  - Respeta apertura/cierre del día (igual que `NewRecordBtn.vue`, incluyendo cuenta regresiva de medianoche).
  - Muestra badge discreto cuando `isQuotaLow` (`Quedan N` / `N` en móvil) y deshabilita con mensaje de reinicio diario cuando `isQuotaExhausted`.
  - Monta `VoiceCaptureModal.vue` (`<Teleport to="body">`) y al recibir `saved` muestra confirmación sin llamar `forceReloadSummary()` (la sincronización inmediata de `transactionStore.transactionsInStore` y `accountsBalanceStore.setTransactions(...)` ocurre dentro de `useVoiceTransactionHydrator` sin competir con `onTransactionWrite`, dejando que el listener `onSnapshot` de `ResumenDay.vue` actualice `dailySummary`).
- [x] Verificación responsive mobile (`375px`) y desktop + `npm test -w web` + `npm run build -w web`.
- [x] Cierre documental siguiendo `docs/DOC_MAINTENANCE_CHECKLIST.md`:
  - Marcar todas las etapas `3A`–`4C` en `[x]` en `docs/voice/VOICE_PHASE_3_4_PLAN.md` y actualizar estado a `✅ Completado (listo para piloto Fase 5)`.
  - Mantener la Sección 7 (**Checklist de Verificación en Dispositivo Real (Pre-Piloto Fase 5)**) pendiente de QA manual en dispositivos reales antes de habilitar el piloto en negocios de producción.
  - Actualizar `docs/README.md` cambiando el estado de `VOICE_PHASE_3_4_PLAN.md` a `✅ Activo`.

#### Criterios de aceptación
- Negocios con `voiceTransactionsEnabled !== true` (o sin el campo) no ven ningún elemento nuevo en el dock ni sufren regresiones visuales.
- Usuarios sin permiso de crear movimientos no ven el botón de voz aunque el negocio tenga el flag activo.
- `npm test -w web` y `npm run build -w web` pasan al 100%.

**Commit sugerido:** `feat(voice): integrate Phase 4C feature-flagged voice entry in main dock and close docs`

---

## 7. Checklist de Verificación en Dispositivo Real (Pre-Piloto Fase 5)

*(Pendiente de QA manual en dispositivos reales antes de habilitar el piloto en negocios de producción).*

### Matriz de Dispositivos
- [ ] **iPhone + Safari (iOS):** solicitud de permiso de micrófono, grabación nativa `audio/mp4`, normalización en backend a `audio/m4a`, liberación de indicador rojo de micrófono al detener/cancelar/cerrar modal.
- [ ] **Android + Chrome:** grabación `audio/webm;codecs=opus`, nivel de audio en tiempo real, uso cómodo con una mano (`375px–412px`).
- [ ] **Desktop + Chrome/Edge:** grabación con micrófono y modo escrito (`O escribe rápido`), navegación por teclado y focus ring (`wala-focus`).

### Escenarios Funcionales End-to-End
- [ ] **Flag apagado (`voiceTransactionsEnabled: false`):** botón de voz oculto en `MainBtns.vue`.
- [ ] **Caja sin aperturar / ya cerrada:** botón de voz bloqueado con el mismo mensaje operativo que `REGISTRAR`.
- [ ] **1 operación simple (Verde):** *"Vendí 2 [producto] por Yape"* → tarjeta en Verde → 1 tap **"Confirmar y guardar"** → aparece en `ListRecordByDay` y actualiza `ResumenDay`.
- [ ] **Resolución inline (Ámbar → Verde sin re-llamar Gemini):** *"Vendí 1 [producto]"* sin método de pago → tarjeta en Ámbar → 1 tap en chip `Efectivo` → pasa a Verde al instante (0 consumo de cuota extra) → guarda correctamente.
- [ ] **Multisolicitud mezclada (2+ operaciones):** venta + gasto `overhead` pagado con Yape (`account: 'bank'` + nota) + transferencia → 3 tarjetas apiladas → desmarcar 1 → guardar 2.
- [ ] **Compra de materiales (`materials_purchase_manual_only`):** *"Compré 5 kilos de harina por 30 soles en efectivo"* → `VoiceUnsupportedCard` → tap **"Completar manualmente"** → abre `BasicAccountingRecordsWrapper` en `'Detalles egreso'` con `category: 'materials'` prellenado.
- [ ] **Escape hatch edición profunda:** en tarjeta soportada, tap **"Editar en flujo completo"** → abre wizard en el paso requerido sin resetear los datos hidratados.
- [ ] **Stock insuficiente (`proceedAnyway`):** venta que supera stock → tarjeta en Ámbar con alerta de stock → activar confirmación inline → pasa a Verde → guarda y descuenta stock hasta 0 sin error.
- [ ] **Límite de audio (`60 s`) y cuota agotada (`0/40`):** aviso visual a los `50 s`, auto-stop a los `60 s`; al llegar a `0` restantes, botón deshabilitado con mensaje claro de reinicio mañana y acceso a registro manual.
- [ ] **Permiso de micrófono denegado (`NotAllowedError`):** muestra mensaje amigable y ofrece cambiar en 1 tap al modo escrito.

---

## Changelog

### [2026-12-19 - Versión 1.1.0]
- **Implementación de Fases 3 y 4 completada (listo para piloto Fase 5):**
  - **Etapa 4A:** implementado el grabador multiplataforma `useVoiceRecorder.js` (Chrome/Android `audio/webm;codecs=opus` y Safari/iOS `audio/mp4`, nivel de audio con `AnalyserNode`, auto-stop a `60 s`, límite `<= 2 MB`, limpieza estricta de tracks y fallback a modo texto), validado en `/pruebasvoz` junto a `useVoiceTransactionHydrator.js` y cubierto con `useVoiceRecorder.test.js`.
  - **Etapa 4B:** creados los componentes editoriales WALA de captura, confirmación 1-tap y bandeja de multisolicitudes (`VoiceCaptureModal.vue`, `VoiceOperationCard.vue`, `VoiceUnsupportedCard.vue`, `VoiceBatchReview.vue`) con resolución inline sin re-invocar a Gemini, validación acumulada de saldo en lote y pruebas en `voiceUiHelpers.test.js`.
  - **Etapa 4C:** integrado el acceso en producción bajo feature flag y permisos mediante `useVoiceAccess.js` (sin lecturas directas a `voiceUsage/{dayKey}` en Firestore) y `VoiceEntryBtn.vue` dentro de `MainBtns.vue` (respetando apertura/cierre de caja, sin llamadas a `forceReloadSummary()`, diseño responsive `375px`/desktop y preservación exacta del layout 2:3 cuando está oculto).
  - **Cierre documental:** actualizados `docs/voice/VOICE_PHASE_3_4_PLAN.md` (estado `✅ Completado (listo para piloto Fase 5)`) y `docs/README.md` (`✅ Activo`). La Sección 7 queda pendiente de QA manual en dispositivos reales antes de activar el piloto en negocios de producción.

### [2026-12-19 - Versión 1.0.1]
- **Precisiones incorporadas tras revisión y aprobación de Etapa 0:**
  - **4C (`useVoiceAccess`):** verificado `firestore.rules` (sin regla de lectura cliente en `voiceUsage/{dayKey}`); se fija el uso exclusivo de `quotaRemaining` / `quotaLimit` devueltos por `processVoiceTransaction` (y `quotaInfo` en `resource-exhausted`) en memoria de sesión.
  - **3B/4C (post-guardado sin carrera):** verificado `ResumenDay.vue` (listener `onSnapshot` activo en `dailySummary` + cálculo directo desde `transactionStore.transactionsInStore`); se actualiza inmediatamente `transactionsInStore` y `accountsBalanceStore.setTransactions(...)` evitando llamar un `forceReloadSummary()` prematuro que compita con `onTransactionWrite`.
  - **3A/4B (catálogo inexistente + saldo acumulado en lote):** agregado acceso explícito al flujo completo en selectores inline de producto/cliente/proveedor cuando no haya match en catálogo, y nueva función pura `validateVoiceBatchBalances(draftItems, dailyBalances)` para validar saldo acumulado en lotes con múltiples gastos/transferencias al contado antes de habilitar el guardado.

### [2026-12-19 - Versión 1.0.0]
- Creación del plan técnico de implementación (Etapa 0) para las **Fases 3 y 4 del Motor de Transacciones por Voz**.
- Documentados hallazgos del código base real: runner `node --test` en `apps/web`, instancia `functions` (`southamerica-east1`) en `firebaseInit.js`, manejo de stock insuficiente en `transactionRunner.js`, puente seguro hacia `BasicAccountingRecordsWrapper.vue` (`?fromVoice=1`) y mapeo `'Detalles ingreso' → 'Detalles pedido'` en `transactionFlowStore.js`, regla global uppercase en `style.css` (`data-preserve-case="true"`), y guardia de apertura/cierre en `MainBtns.vue` / `NewRecordBtn.vue`.
- Incluidos diagrama de arquitectura Mermaid, tabla completa de mapeo de `HttpsError` + `details.reason`, mapa de resolución inline por ambigüedad/campo, diseño de componentes editoriales WALA, desglose de etapas `3A`–`4C` y checklist de verificación en dispositivo real para pre-piloto de Fase 5.
