# 🎙️ Plan Técnico de Implementación — Fases 1 y 2: Motor de Transacciones por Voz (Gemini API + Structured Outputs)

**Última actualización:** 2026-12-19  
**Versión:** 1.1.0  
**Estado:** 🚧 En progreso — Etapa 1A completada  
**Rama base de trabajo:** `feat/voice-phase1-2-gemini`  
**Referencias clave:**
- [TRANSACTION_FLOW_BLUEPRINT.md](../transactions/TRANSACTION_FLOW_BLUEPRINT.md) — Fuente única de verdad del flujo de transacciones WALA.
- [FASE_0_HEADLESS_TRANSACTION_ENGINE_PLAN.md](../transactions/FASE_0_HEADLESS_TRANSACTION_ENGINE_PLAN.md) — Dominio puro (`apps/web/src/domain/transactions/`) y motor headless (`apps/web/src/services/transactions/transactionRunner.js`).

---

## Descripción General

Este documento define la arquitectura, el contrato JSON Schema, el presupuesto de contexto, la estrategia de seguridad/cuotas y el plan de ejecución por etapas para las **Fases 1 y 2 del Motor de Transacciones por Voz de WALA**:

- **Fase 1 (Contrato, Prompt, Contexto y Evaluación):** esquema estructurado estricto compatible con `@google/genai`, *System Prompt* optimizado para español peruano y jerga MYPE, constructor puro de contexto compacto del negocio (`buildVoiceBusinessContext`), dataset versionado de 28 casos reales y runner local de benchmark bajo demanda.
- **Fase 2 (Backend Serverless Seguro):** infraestructura `@google/genai` en `apps/functions`, gating por autenticación + pertenencia al negocio + feature flag + cuota diaria atómica en Firestore (`America/Lima`), Cloud Function `processVoiceTransaction` (`southamerica-east1`) con telemetría estructurada y contrato de entrega listo para la Fase 3 (`useVoiceTransactionHydrator`).

---

## Progreso General (Checkpoints)

- [x] **Etapa 1A** — Contrato JSON Schema, Prompt de Sistema y Constructor de Contexto Compacto (Fase 1)
- [ ] **Etapa 1B** — Dataset de Evaluación (25–30 casos reales) + Runner Local de Benchmark (Fase 1)
- [ ] **Etapa 2A** — Infraestructura Gemini en `apps/functions` + Feature Flag + Cuotas Diarias (Fase 2)
- [ ] **Etapa 2B** — Cloud Function `processVoiceTransaction` + Contexto en Servidor + Telemetría (Fase 2)
- [ ] **Etapa 2C** — Cierre Documental y Contrato de Entrega para Fase 3 (Hidratador Frontend)

---

## 1. Decisiones de Arquitectura Cerradas y Verificación del Modelo IA

### 1.1 Verificación Oficial del `modelId` en la Gemini Developer API

> [!IMPORTANT]
> El modelo oficial seleccionado para producción en la Gemini Developer API es **`gemini-4-hydrogen`** (estable, noviembre 2026):
> - **Ventana de contexto:** `1,048,576` tokens unificados (entrada/salida); salida síncrona máxima `65,536` tokens (hasta `1,048,576` con *long decode*).
> - **Modalidades:** entradas Texto, Imagen, Video, Audio y PDF; salida Texto.
> - **Capacidades:** Structured Outputs, Thinking e **Implicit Context Caching** únicamente (no soporta *explicit caching*).
> - **Restricción crítica de `thinking_level`:** `thinking_level: 'minimal'` **NO está soportado** en los modelos Gemini 4. `gemini-4-hydrogen` soporta únicamente `low`, `medium`, `high` *(default del modelo)* y `xhigh`. Por ello, el default de producción para extracción de voz WALA se reemplaza por **`thinking_level: 'low'`** (`process.env.GEMINI_VOICE_THINKING_LEVEL || 'low'`).
>
> Nunca usar modelos legacy/deprecados (`gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`).

| Modelo (`modelId`) | Contexto In/Out | Thinking default / niveles | Input (USD / 1M tokens) | Output (USD / 1M tokens) | Rol en WALA |
|---|---|---|---|---|---|
| **`gemini-4-hydrogen`** | 1M unificado / 65K sínc. (1M long decode) | `high` (`low, medium, high, xhigh`) — prod: **`low`** | `$1.50` (texto y audio; `$0.075` implicit cache) | `$7.50` *(incl. thinking tokens)* | **Default producción** (máxima precisión multimodal con `thinking_level: 'low'`) |
| `gemini-3.5-flash-lite` | 1M / 65K | `minimal` (`minimal, low, medium, high`) | `$0.30` (texto y audio) | `$2.50` | Baseline opcional de costo/latencia en benchmark Etapa 1B |
| `gemini-3.1-flash-lite` | 1M / 65K | `minimal` (`minimal, low, medium, high`) | `$0.25` texto / `$0.50` audio | `$1.50` | Baseline opcional de costo/latencia en benchmark Etapa 1B |

### 1.2 Configuración del SDK `@google/genai` y Privacidad

- **SDK oficial:** `@google/genai` (`>= 3.8.0`) instalado en `apps/functions/package.json`.
- **API recomendada:** **Interactions API** (`ai.interactions.create`) en `v1` con:
  - **`store: false`** *(obligatorio por privacidad: evita que Google almacene audios o transcripciones en sus servidores)*.
  - `system_instruction`: prompt de sistema de la Etapa 1A.
  - `input`: bloque de texto (`{ type: 'text', text }`) con el contexto compacto + transcripción escrita (si modalidad `text`) o audio inline (`{ type: 'audio', data: audioBase64, mime_type }`) (si modalidad `audio`).
  - `response_format`: `{ type: 'text', mime_type: 'application/json', schema: VOICE_RESPONSE_JSON_SCHEMA }`.
  - `generation_config`: `{ thinking_level: process.env.GEMINI_VOICE_THINKING_LEVEL || 'low', temperature: 0.1 }`.

```js
const interaction = await ai.interactions.create({
  model: 'gemini-4-hydrogen',
  store: false,
  system_instruction: VOICE_SYSTEM_PROMPT,
  input,
  response_format: {
    type: 'text',
    mime_type: 'application/json',
    schema: VOICE_RESPONSE_JSON_SCHEMA,
  },
  generation_config: {
    thinking_level: process.env.GEMINI_VOICE_THINKING_LEVEL || 'low',
    temperature: 0.1,
  },
});
```

- **Configuración en `apps/functions/src/Helpers/aiConfig.js`:**
  - `defaultModel: 'gemini-4-hydrogen'` con override vía `process.env.GEMINI_VOICE_MODEL`.
  - `thinkingLevel: process.env.GEMINI_VOICE_THINKING_LEVEL || 'low'`.
  - `store: false`.
  - `temperature: 0.1`.
  - Secreto: `GEMINI_API_KEY` declarado con `defineSecret('GEMINI_API_KEY')` en la Cloud Function v2 (`secrets: [GEMINI_API_KEY]`), siguiendo el patrón existente en `apps/functions/src/Inventory/classifyProductCallable.js`, con fallback a `process.env.GEMINI_API_KEY` en emulador local y scripts de benchmark.

### 1.3 Entrada Multimodal Directa sin Storage y Normalización MIME

- **Modalidad dual mutuamente excluyente:**
  - `audio`: requiere `audioBase64` (string no vacío) + `mimeType` válido + `durationSec` numérico (`> 0` y `<= 60` s). Tamaño binario decodificado **`<= 2 MB`** (`2,097,152` bytes).
  - `text`: requiere `text` string no vacío tras `.trim()`, longitud `1..2000` caracteres (ideal para pruebas automatizadas, benchmark y dictado escrito).
  - Si no llega ninguna modalidad o llegan ambas simultáneamente, responder con `HttpsError('invalid-argument', ...)`.
- **MIME types aceptados del cliente:**
  - `audio/webm`, `audio/mp4`, `audio/m4a`, `audio/mpeg`, `audio/mp3`, `audio/ogg`, `audio/wav`.
  - **Limpieza de parámetros:** eliminar sufijos de códec (ej. `audio/webm;codecs=opus` → `audio/webm`).
  - **Normalización Safari/iOS:** `audio/mp4` → **`audio/m4a`** (el `MediaRecorder` de Safari/iOS emite `audio/mp4`, mientras la lista oficial de audio soportado por Gemini incluye explícitamente `audio/m4a` y `audio/aac`).
- **Cero persistencia de audio:** no se sube audio a Firebase Storage, no se guarda en Firestore y jamás se loguea `audioBase64` en Cloud Logging.

### 1.4 Alcance MVP v1 y Regla de Oro

- **Operaciones soportadas en v1 (`operations[]`):**
  - `income`: canales `LOCAL`, `TAKEAWAY`, `DELIVERY` (plataformas configuradas en el negocio + WhatsApp Directo).
  - `expense`: categorías `overhead`, `owner_draw` y `labor` (`owner_salary`, `family_salary`, empleados/gastos existentes o nuevos).
  - `transfer`: `cash` ↔ `bank`.
  - **Multisolicitudes:** una sola entrada puede devolver `1..N` operaciones en `operations[]`, y además puede coexistir con operaciones fuera de alcance en `unsupportedOperations[]`.
- **Fuera de alcance en v1 (manejo explícito, nunca silencioso):**
  - Compras de `materials` (incluye empaques "La Casera" / CPP / creación de presentaciones al vuelo). El modelo **NO** debe reclasificarlas como `overhead` ni ignorarlas: debe emitir una entrada en `unsupportedOperations[]` con `reason: 'materials_purchase_manual_only'` y `prefillHint` para que la UI de Fase 4 ofrezca abrir el flujo manual prellenado.
  - Otras intenciones fuera de v1 (`quote`, `order`, `payment` posterior, `refund`, `opening`, `closure`) → `unsupportedOperations[]` con `reason: 'unsupported_operation_type'`.
- **Regla de Oro (IA extrae intención, el dominio de Fase 0 calcula):**
  - Gemini **nunca** calcula totales finales de venta, `packagingItems`, `packagingCost`, `platformCommissionAmount`, detracciones SPOT, CPP, `bucket`, `splits` ni `statementLine`.
  - Su responsabilidad exclusiva es: transcribir, segmentar multisolicitudes, extraer intención estructurada, sugerir matches contra el catálogo compacto y reportar `confidence` + `ambiguities[]`.
  - Todos los cálculos contables y de inventario los ejecuta la capa pura de Fase 0 (`incomeDomain.js`, `expenseDomain.js`, `transferAndEntityDomain.js`, `transactionRunner.js`).
- **Regla contable de cuentas (`account` / `method`):**
  - En `income`: `'cash' | 'bank' | 'yape' | 'plin'`.
  - En `expense`: WALA opera sobre `'cash' | 'bank'`. Si el usuario dice *"pagué la luz con Yape"* o *"pagué con Plin"*, el modelo/hidratador mapea a `'bank'` y conserva la referencia (`"Pagado con Yape"` / `"Pagado con Plin"`) en `notes` cuando aporta contexto.

### 1.5 Seguridad, Feature Flag, Cuotas Diarias y Telemetría desde el Día 1

- **Runtime Cloud Function v2:** `onCall` en región **`southamerica-east1`**, `cors: true`, `memory: '512MiB'`, `timeoutSeconds: 60`, `secrets: [GEMINI_API_KEY]`.
- **Autenticación y autorización:**
  - Exige `request.auth?.uid`.
  - Verifica pertenencia y permiso activo en `businessId` replicando el patrón de 5 fallbacks de `apps/functions/src/Transaction/deleteSale.js` (`assertBusinessPermission`: `users/{uid}/businesses/{businessId}`, query por campo `businessId`, owner/gerente en `businesses/{businessId}`, `users/{uid}.businessId` / `collaborators`, validando `activo !== false` y `gerente`/`admin`/`owner` o `permissions.crearMovimientos !== false`).
- **Feature Flag y cuota diaria en `businesses/{businessId}/settings/config`:**
  - `voiceTransactionsEnabled`: `boolean` (default `false` — rollout controlado por negocio).
  - `voiceDailyLimit`: `number` (default `40`, configurable por negocio; entero positivo).
- **Contador diario atómico en Firestore:**
  - Ruta: `businesses/{businessId}/voiceUsage/{YYYY-MM-DD}`.
  - Corte diario: zona horaria del negocio (`businesses/{businessId}.settings.timezone || timezone || 'America/Lima'`), reutilizando `todayStr(tz)` de `apps/functions/src/Helpers/time.js`.
  - Incremento atómico en `db.runTransaction()` **antes** de invocar a Gemini (evita race conditions si llegan varias solicitudes en paralelo).
  - Si Gemini falla por error de red/timeout/5xx del proveedor (sin respuesta válida), se ejecuta reversión compensatoria (`FieldValue.increment(-1)`).
- **Telemetría estructurada (Cloud Logging + agregados en `voiceUsage/{YYYY-MM-DD}`):**
  - Campos registrados por llamada: `requestId`, `businessId`, `uid`, `modality` (`'audio' | 'text'`), `audioDurationSec`, `audioBytes`, `mimeType`, `modelId`, `thinkingLevel`, `contextStats` (`productsIncluded`, `clientsIncluded`, `suppliersIncluded`, `expensesIncluded`, `estimatedContextTokens`, `truncated`), `inputTokens`, `outputTokens`, `thinkingTokens`, `latencyMs`, `estimatedCostUsd`, `status`, `operationsCount`, `unsupportedCount`.

### 1.6 Ubicación de Módulos (CommonJS / Deploy Independiente Firebase)

`apps/functions` ejecuta **Node 22 en CommonJS** y Firebase CLI despliega `apps/functions/` de forma aislada. Por ello:
- Todos los módulos de Fases 1 y 2 viven en `apps/functions/src/AI/voice/` (CommonJS puro, testeables con `node --test`).
- No se introducen imports cruzados entre `apps/functions` y `apps/web`.
- La Fase 3 (`useVoiceTransactionHydrator` en `apps/web`) consumirá el contrato JSON documentado en este plan y delegará los cálculos y escrituras a `hydrateTransactionPayload` / `executeTransactionBatch` de Fase 0.

---

## 2. Arquitectura Completa (Fases 1 + 2)

```mermaid
sequenceDiagram
  autonumber
  participant U as "Usuario / Frontend"
  participant CF as "processVoiceTransaction (southamerica-east1)"
  participant QG as "voiceQuotaGuard"
  participant FS as "Firestore (settings, catalogs, voiceUsage)"
  participant CB as "buildVoiceBusinessContext"
  participant GM as "Gemini API (gemini-4-hydrogen)"
  participant VAL as "validateVoiceResponse"
  participant TEL as "voiceTelemetry"

  U->>CF: "onCall({ businessId, modality, audioBase64 | text, mimeType, durationSec })"
  CF->>QG: "Verifica Auth, pertenencia, payload y limites"
  QG->>FS: "Lee membresia y settings/config (voiceTransactionsEnabled, voiceDailyLimit)"
  QG->>FS: "runTransaction: verifica e incrementa voiceUsage/YYYY-MM-DD (America/Lima)"
  alt "No autorizado, flag apagado, cuota agotada o payload invalido"
    QG-->>CF: "Lanza HttpsError (unauthenticated / permission-denied / failed-precondition / resource-exhausted / invalid-argument)"
    CF-->>U: "Error estructurado"
  end

  CF->>FS: "Promise.all: businesses, settings, products, clients, suppliers, expenses"
  CF->>CB: "Proyecta catalogo compacto y aplica recorte <= 3500 tokens"
  CB-->>CF: "{ contextText, stats }"

  CF->>GM: "interactions.create(store: false, system_instruction, input audio|text, response_format JSON Schema, thinking_level: low)"
  alt "Error de red / 5xx / timeout en Gemini"
    CF->>FS: "Rollback compensatorio voiceUsage.count (-1)"
    CF->>TEL: "Log error estructurado (sin audio)"
    CF-->>U: "HttpsError('unavailable' | 'deadline-exceeded')"
  end

  GM-->>CF: "JSON crudo + usage_metadata"
  CF->>VAL: "Parsea y valida contra contrato local v1.0"
  alt "JSON invalido tras validacion"
    CF->>TEL: "Log schema_validation_failed"
    CF-->>U: "HttpsError('internal')"
  end

  CF->>TEL: "Registra latencia, tokens, costo estimado, operaciones y actualiza agregados voiceUsage"
  CF-->>U: "{ requestId, modelId, latencyMs, usage, quotaRemaining, result }"
  Note over U: "Fase 3 (useVoiceTransactionHydrator) mapea result hacia Fase 0 (hydrateTransactionPayload / executeTransactionBatch)"
```

---

## 3. Diseño Exacto del JSON Schema de Salida (`VOICE_RESPONSE_JSON_SCHEMA`)

### 3.1 Estrategia de Diseño para Máxima Fiabilidad en Gemini Structured Outputs

- El esquema canónico exportado por `voiceSchema.js` está completamente **inlined** (sin `$defs`, sin `$ref` y sin `anyOf`), ajustándose estrictamente al subconjunto de JSON Schema documentado para *Structured Outputs* de la Gemini Interactions API.
- Los objetos nullables usan `"type": ["object", "null"]` y los escalares nullables usan `"type": ["string" | "number" | "boolean", "null"]`, con `additionalProperties: false` en todos los objetos.
- Cada elemento de `operations[]` es un objeto discriminado por `type` (`"income" | "expense" | "transfer"`) con **sub-objetos tipados nullables** (`income`, `expense`, `transfer`), donde solo se puebla el sub-objeto correspondiente al `type` y los otros dos van en `null`.
- Todos los campos calculables por Fase 0 quedan **explícitamente excluidos** del schema (`amount` en `income`, `packagingItems`, `packagingCost`, `platformCommissionPct/Amount`, `detraction*`, `bucket`, `splits`, `statementLine`, `baseQuantity`, `totalPaid`, `balance`).

### 3.2 Estructura Raíz y Campos

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `schemaVersion` | `"1.0"` | Sí | Versión del contrato de salida. |
| `status` | `"ok" \| "no_operations" \| "inaudible" \| "needs_clarification"` | Sí | Resultado global del procesamiento. |
| `transcript` | `string` | Sí | Transcripción literal normalizada en español (vacío si inaudible). |
| `overallConfidence` | `number` (`0..1`) | Sí | Confianza global en transcripción e interpretación. |
| `operations` | `Array<VoiceOperation>` | Sí | Operaciones soportadas en v1 (`income`, `expense`, `transfer`). |
| `unsupportedOperations` | `Array<UnsupportedOperation>` | Sí | Operaciones fuera de alcance en v1 (ej. compras de `materials`). |
| `globalAmbiguities` | `Array<Ambiguity>` | Sí | Ambigüedades transversales no atribuibles a una sola operación. |

### 3.3 Catálogo Cerrado de Códigos de Ambigüedad (`ambiguity.code`)

| Código | Cuándo se emite |
|---|---|
| `MISSING_PRICE` | Ítem de venta nuevo o sin precio en catálogo ni mencionado en el dictado. |
| `MISSING_AMOUNT` | Gasto o transferencia sin monto explícito. |
| `MISSING_PAYMENT_METHOD` | No se indicó si fue efectivo, banco, Yape o Plin. |
| `MISSING_CLIENT_FOR_DELIVERY` | Venta `DELIVERY` sin cliente identificable en catálogo ni mencionado. |
| `MISSING_CLIENT_FOR_CREDIT` | Venta `partial` o `credit` ("fiado" / "a cuenta") sin cliente. |
| `MISSING_DELIVERY_ADDRESS` | Venta `DELIVERY` sin dirección en el dictado ni en el cliente. |
| `MISSING_SUPPLIER` | Gasto `overhead` o `labor` externo (`other`) sin proveedor identificable. |
| `AMBIGUOUS_PRODUCT_MATCH` | Múltiples productos candidatos similares en catálogo. |
| `AMBIGUOUS_CLIENT_MATCH` | Múltiples clientes con nombre similar. |
| `AMBIGUOUS_SUPPLIER_MATCH` | Múltiples proveedores con nombre similar. |
| `AMBIGUOUS_VARIANT` | Producto con variantes activas pero no se especificó talla/color/sabor. |
| `AMBIGUOUS_TRANSFER_DIRECTION` | No queda claro si el retiro/depósito va de caja a banco o viceversa. |
| `MISSING_LABOR_ROLE` | Gasto `labor` nuevo sin rol claro (`DIRECT_SERVICE`, `PRODUCTION_SUPPORT`, `ADMIN_SUPPORT`). |
| `MISSING_OVERHEAD_USAGE` | Gasto `overhead` nuevo sin claridad sobre uso (`PRODUCE`, `ADMIN`, `MIXED`). |
| `LOW_CONFIDENCE_TRANSCRIPT` | Audio con ruido, entrecortado o cifras dudosas. |

### 3.4 Definición JSON Schema Completa (`response_format.schema`)

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "schemaVersion",
    "status",
    "transcript",
    "overallConfidence",
    "operations",
    "unsupportedOperations",
    "globalAmbiguities"
  ],
  "properties": {
    "schemaVersion": { "type": "string", "enum": ["1.0"] },
    "status": {
      "type": "string",
      "enum": ["ok", "no_operations", "inaudible", "needs_clarification"]
    },
    "transcript": { "type": "string" },
    "overallConfidence": { "type": "number", "minimum": 0, "maximum": 1 },
    "operations": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": [
          "operationIndex",
          "type",
          "sourceFragment",
          "confidence",
          "notes",
          "ambiguities",
          "income",
          "expense",
          "transfer"
        ],
        "properties": {
          "operationIndex": { "type": "integer", "minimum": 0 },
          "type": { "type": "string", "enum": ["income", "expense", "transfer"] },
          "sourceFragment": { "type": "string" },
          "confidence": { "type": "number", "minimum": 0, "maximum": 1 },
          "notes": { "type": ["string", "null"] },
          "ambiguities": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": ["field", "code", "message", "suggestedOptions"],
              "properties": {
                "field": { "type": "string" },
                "code": {
                  "type": "string",
                  "enum": [
                    "MISSING_PRICE",
                    "MISSING_AMOUNT",
                    "MISSING_PAYMENT_METHOD",
                    "MISSING_CLIENT_FOR_DELIVERY",
                    "MISSING_CLIENT_FOR_CREDIT",
                    "MISSING_DELIVERY_ADDRESS",
                    "MISSING_SUPPLIER",
                    "AMBIGUOUS_PRODUCT_MATCH",
                    "AMBIGUOUS_CLIENT_MATCH",
                    "AMBIGUOUS_SUPPLIER_MATCH",
                    "AMBIGUOUS_VARIANT",
                    "AMBIGUOUS_TRANSFER_DIRECTION",
                    "MISSING_LABOR_ROLE",
                    "MISSING_OVERHEAD_USAGE",
                    "LOW_CONFIDENCE_TRANSCRIPT"
                  ]
                },
                "message": { "type": "string" },
                "suggestedOptions": {
                  "type": "array",
                  "items": { "type": "string" }
                }
              }
            }
          },
          "income": {
            "type": ["object", "null"],
            "additionalProperties": false,
            "required": [
              "items",
              "salesChannel",
              "deliveryPlatform",
              "deliveryCost",
              "isDeliveryFree",
              "deliveryAddress",
              "payment",
              "client"
            ],
            "properties": {
              "items": {
                "type": "array",
                "items": {
                  "type": "object",
                  "additionalProperties": false,
                  "required": [
                    "rawName",
                    "matchedProductId",
                    "matchedProductName",
                    "matchConfidence",
                    "isNewProduct",
                    "productType",
                    "quantity",
                    "unit",
                    "presentationId",
                    "presentationName",
                    "variantId",
                    "variantLabel",
                    "unitPrice",
                    "soldByAmount",
                    "discountType",
                    "discountValue",
                    "negotiatedUnitPrice"
                  ],
                  "properties": {
                    "rawName": { "type": "string" },
                    "matchedProductId": { "type": ["string", "null"] },
                    "matchedProductName": { "type": ["string", "null"] },
                    "matchConfidence": { "type": "number", "minimum": 0, "maximum": 1 },
                    "isNewProduct": { "type": "boolean" },
                    "productType": {
                      "type": ["string", "null"],
                      "enum": ["MERCH", "PRODUCT", "SERVICE", null]
                    },
                    "quantity": { "type": ["number", "null"], "minimum": 0 },
                    "unit": { "type": ["string", "null"] },
                    "presentationId": { "type": ["string", "null"] },
                    "presentationName": { "type": ["string", "null"] },
                    "variantId": { "type": ["string", "null"] },
                    "variantLabel": { "type": ["string", "null"] },
                    "unitPrice": { "type": ["number", "null"], "minimum": 0 },
                    "soldByAmount": { "type": ["number", "null"], "minimum": 0 },
                    "discountType": {
                      "type": ["string", "null"],
                      "enum": ["percent", "amount", null]
                    },
                    "discountValue": { "type": ["number", "null"], "minimum": 0 },
                    "negotiatedUnitPrice": { "type": ["number", "null"], "minimum": 0 }
                  }
                }
              },
              "salesChannel": {
                "type": "string",
                "enum": ["LOCAL", "TAKEAWAY", "DELIVERY"]
              },
              "deliveryPlatform": { "type": ["string", "null"] },
              "deliveryCost": { "type": ["number", "null"], "minimum": 0 },
              "isDeliveryFree": { "type": ["boolean", "null"] },
              "deliveryAddress": { "type": ["string", "null"] },
              "payment": {
                "type": "object",
                "additionalProperties": false,
                "required": ["method", "paymentType", "partialAmount", "promisedPaymentDate"],
                "properties": {
                  "method": {
                    "type": ["string", "null"],
                    "enum": ["cash", "bank", "yape", "plin", null]
                  },
                  "paymentType": {
                    "type": "string",
                    "enum": ["complete", "partial", "credit"]
                  },
                  "partialAmount": { "type": ["number", "null"], "minimum": 0 },
                  "promisedPaymentDate": { "type": ["string", "null"] }
                }
              },
              "client": {
                "type": ["object", "null"],
                "additionalProperties": false,
                "required": ["rawName", "matchedClientId", "matchedClientName", "matchConfidence"],
                "properties": {
                  "rawName": { "type": ["string", "null"] },
                  "matchedClientId": { "type": ["string", "null"] },
                  "matchedClientName": { "type": ["string", "null"] },
                  "matchConfidence": { "type": "number", "minimum": 0, "maximum": 1 }
                }
              }
            }
          },
          "expense": {
            "type": ["object", "null"],
            "additionalProperties": false,
            "required": [
              "category",
              "description",
              "amount",
              "matchedExpenseId",
              "matchedExpenseName",
              "matchConfidence",
              "laborDetails",
              "overheadDetails",
              "ownerDrawDetails",
              "payment",
              "supplier"
            ],
            "properties": {
              "category": {
                "type": "string",
                "enum": ["overhead", "labor", "owner_draw"]
              },
              "description": { "type": "string" },
              "amount": { "type": ["number", "null"], "minimum": 0 },
              "matchedExpenseId": { "type": ["string", "null"] },
              "matchedExpenseName": { "type": ["string", "null"] },
              "matchConfidence": { "type": "number", "minimum": 0, "maximum": 1 },
              "laborDetails": {
                "type": ["object", "null"],
                "additionalProperties": false,
                "required": ["recipient", "familyMemberName", "paylabor"],
                "properties": {
                  "recipient": {
                    "type": ["string", "null"],
                    "enum": ["owner_salary", "family_salary", "other", null]
                  },
                  "familyMemberName": { "type": ["string", "null"] },
                  "paylabor": {
                    "type": ["string", "null"],
                    "enum": ["DIRECT_SERVICE", "PRODUCTION_SUPPORT", "ADMIN_SUPPORT", null]
                  }
                }
              },
              "overheadDetails": {
                "type": ["object", "null"],
                "additionalProperties": false,
                "required": ["overheadUsage"],
                "properties": {
                  "overheadUsage": {
                    "type": ["string", "null"],
                    "enum": ["PRODUCE", "ADMIN", "MIXED", null]
                  }
                }
              },
              "ownerDrawDetails": {
                "type": ["object", "null"],
                "additionalProperties": false,
                "required": ["withdrawalReason"],
                "properties": {
                  "withdrawalReason": { "type": ["string", "null"] }
                }
              },
              "payment": {
                "type": "object",
                "additionalProperties": false,
                "required": ["method", "paymentType", "partialAmount"],
                "properties": {
                  "method": {
                    "type": ["string", "null"],
                    "enum": ["cash", "bank", null]
                  },
                  "paymentType": {
                    "type": "string",
                    "enum": ["complete", "partial", "credit"]
                  },
                  "partialAmount": { "type": ["number", "null"], "minimum": 0 }
                }
              },
              "supplier": {
                "type": ["object", "null"],
                "additionalProperties": false,
                "required": ["rawName", "matchedSupplierId", "matchedSupplierName", "matchConfidence"],
                "properties": {
                  "rawName": { "type": ["string", "null"] },
                  "matchedSupplierId": { "type": ["string", "null"] },
                  "matchedSupplierName": { "type": ["string", "null"] },
                  "matchConfidence": { "type": "number", "minimum": 0, "maximum": 1 }
                }
              }
            }
          },
          "transfer": {
            "type": ["object", "null"],
            "additionalProperties": false,
            "required": ["fromAccount", "toAccount", "amount"],
            "properties": {
              "fromAccount": {
                "type": ["string", "null"],
                "enum": ["cash", "bank", null]
              },
              "toAccount": {
                "type": ["string", "null"],
                "enum": ["cash", "bank", null]
              },
              "amount": { "type": ["number", "null"], "minimum": 0 }
            }
          }
        }
      }
    },
    "unsupportedOperations": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["operationIndex", "reason", "sourceFragment", "summary", "prefillHint"],
        "properties": {
          "operationIndex": { "type": "integer", "minimum": 0 },
          "reason": {
            "type": "string",
            "enum": ["materials_purchase_manual_only", "unsupported_operation_type"]
          },
          "sourceFragment": { "type": "string" },
          "summary": { "type": "string" },
          "prefillHint": {
            "type": ["object", "null"],
            "additionalProperties": false,
            "required": [
              "category",
              "description",
              "estimatedAmount",
              "account",
              "supplierRawName",
              "matchedSupplierId",
              "itemsMentioned"
            ],
            "properties": {
              "category": { "type": ["string", "null"] },
              "description": { "type": ["string", "null"] },
              "estimatedAmount": { "type": ["number", "null"], "minimum": 0 },
              "account": { "type": ["string", "null"] },
              "supplierRawName": { "type": ["string", "null"] },
              "matchedSupplierId": { "type": ["string", "null"] },
              "itemsMentioned": {
                "type": "array",
                "items": { "type": "string" }
              }
            }
          }
        }
      }
    },
    "globalAmbiguities": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["field", "code", "message", "suggestedOptions"],
        "properties": {
          "field": { "type": "string" },
          "code": {
            "type": "string",
            "enum": [
              "MISSING_PRICE",
              "MISSING_AMOUNT",
              "MISSING_PAYMENT_METHOD",
              "MISSING_CLIENT_FOR_DELIVERY",
              "MISSING_CLIENT_FOR_CREDIT",
              "MISSING_DELIVERY_ADDRESS",
              "MISSING_SUPPLIER",
              "AMBIGUOUS_PRODUCT_MATCH",
              "AMBIGUOUS_CLIENT_MATCH",
              "AMBIGUOUS_SUPPLIER_MATCH",
              "AMBIGUOUS_VARIANT",
              "AMBIGUOUS_TRANSFER_DIRECTION",
              "MISSING_LABOR_ROLE",
              "MISSING_OVERHEAD_USAGE",
              "LOW_CONFIDENCE_TRANSCRIPT"
            ]
          },
          "message": { "type": "string" },
          "suggestedOptions": {
            "type": "array",
            "items": { "type": "string" }
          }
        }
      }
    }
  }
}
```

> [!NOTE]
> `apps/functions/src/AI/voice/voiceSchema.js` exporta directamente esta forma canónica **inlined** (sin `$defs`, sin `$ref`, sin `anyOf` y usando `"type": ["object", "null"]` para objetos nullables), compatible con el subconjunto de JSON Schema de *Structured Outputs* de `gemini-4-hydrogen` en la Interactions API (`@google/genai >= 3.8.0`).

### 3.5 Mapeo Directo hacia la Hidratación de Fase 0 (`hydrateTransactionPayload`)

| Rama de Voz (`operations[i]`) | Entrada al Hidratador de Fase 0 (`transactionRunner.js`) | Calculado por Fase 0 (NO por Gemini) |
|---|---|---|
| `type: "income"` | `type: 'income'`, `items[]` (`selectedProductUuid`, `oldOrNewProduct`, `description`, `quantity`, `unit`, `type`, `presentationId`, `variantId`, `price`, `soldByAmount`, `discount`, `negotiatedPrice`), `salesChannel`, `deliveryPlatform`, `deliveryCost`, `isDeliveryFree`, `deliveryAddress`, `clientId`, `clientName`, `paymentInput: { method, paymentType, partialAmount, promisedPaymentDate }` | `packagingItems[]`, `packagingCost`, `platformCommissionPct`, `platformCommissionAmount`, `amount`, `isSubjectToDetraction`/`detractionAmount`/`netAmount`, `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine: 'sales_revenue'`, `cost`, `costStructure`, `marginCheck` |
| `type: "expense"` (`labor`) | `type: 'expense'`, `category: 'labor'`, `description`, `amount`, `oldOrNewExpense`, `expenseId`, `recipient`, `familyMemberName`, `paylabor`, `supplierId`, `supplierName`, `paymentInput` | `bucket` (`classifyPayroll`), `subcategory`, `expensePreset`, `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine` |
| `type: "expense"` (`overhead`) | `type: 'expense'`, `category: 'overhead'`, `description`, `amount`, `oldOrNewExpense`, `expenseId`, `overheadUsage`, `supplierId`, `supplierName`, `paymentInput` | `bucket` (`MANUFACTURING_OH \| OVERHEAD \| null`), `splits` (si `MIXED`), `subcategory`/`subsubcategory` (`classifyOverhead`), `payments[]`, `paymentStatus`, `totalPaid`, `balance`, `statementLine` |
| `type: "expense"` (`owner_draw`) | `type: 'expense'`, `category: 'owner_draw'`, `amount`, `withdrawalReason`, `description`, `paymentInput` | `subcategory: 'personal_withdrawal'`, `expensePreset: 'owner_draw'`, `oldOrNewExpense: 'new'`, `statementLine: 'owner_draw'`, `bucket: null` |
| `type: "transfer"` | `type: 'transfer'`, `fromAccount`, `toAccount`, `amount`, `notes` | `account: null`, `statementLine: 'other'`, validación de saldo disponible |
| `unsupportedOperations[j]` | **No se envía al runner.** La UI (Fase 4) muestra tarjeta informativa y botón para abrir wizard manual prellenado con `prefillHint`. | — |

---

## 4. Diseño Exacto del Contexto Compacto del Negocio (`buildVoiceBusinessContext`)

### 4.1 Lecturas Paralelas en Servidor (`Promise.all`)

Bajo `businesses/{businessId}`:
1. `businesses/{businessId}` (documento principal: `businessType`, `industry`, `name`, `settings.timezone`).
2. `businesses/{businessId}/settings/config` (`deliveryPlatforms`, `voiceTransactionsEnabled`, `voiceDailyLimit`).
3. `businesses/{businessId}/settings/businessProfile` (`businessName`, `ownerSalaryAmount`).
4. `businesses/{businessId}/products` — solo activos vendibles (`type !== 'RAW_MATERIAL'` y `isActive !== false`).
5. `businesses/{businessId}/clients` — excluyendo `id === 'anonymous-client'`.
6. `businesses/{businessId}/suppliers`.
7. `businesses/{businessId}/expenses` — solo `category` en `['overhead', 'labor']`.

### 4.2 Proyección Compacta de Campos (Ahorro de Tokens)

Claves cortas documentadas en el *System Prompt* para minimizar tokens sin perder precisión:

```json
{
  "biz": {
    "name": "Panadería Sol",
    "type": "PRODUCTION",
    "industry": "panaderia",
    "ownerSalary": 2500,
    "platforms": [
      { "id": "rappi", "name": "Rappi", "pct": 30 },
      { "id": "whatsapp", "name": "WhatsApp Directo", "pct": 0 }
    ]
  },
  "products": [
    {
      "id": "p1",
      "n": "Pan francés",
      "p": 0.5,
      "u": "uni",
      "t": "PRODUCT",
      "pr": [{ "id": "pres_doc", "n": "Docena", "f": 12, "p": 5.5 }]
    },
    {
      "id": "p2",
      "n": "Café pasado",
      "p": 4.0,
      "u": "uni",
      "t": "PRODUCT",
      "v": [{ "id": "var_1", "l": "Chico" }, { "id": "var_2", "l": "Grande" }]
    },
    {
      "id": "p3",
      "n": "Queso fresco",
      "p": 24.0,
      "u": "kg",
      "t": "MERCH",
      "pr": [{ "id": "pres_base", "n": "KG", "f": 1, "p": 24.0, "sba": true }]
    }
  ],
  "clients": [{ "id": "c1", "n": "María Pérez", "a": "Av. Larco 450, Miraflores" }],
  "suppliers": [{ "id": "s1", "n": "Luz del Sur" }],
  "expenses": [
    { "id": "e1", "n": "Recibo de luz", "c": "overhead", "sub": "Servicios", "ou": "MIXED" },
    { "id": "e2", "n": "Sueldo Juan", "c": "labor", "pl": "PRODUCTION_SUPPORT" }
  ]
}
```

- **Productos:** se omite `v` si no hay variantes activas; se omite `pr` si solo existe la presentación base `factor = 1` sin `allowSellByAmount: true`.
- **Clientes:** `a` (dirección) se trunca a máximo **60 caracteres** (y se omite si está vacía).
- **Plataformas:** solo se incluyen plataformas con `enabled !== false` (fallback a `DEFAULT_DELIVERY_PLATFORMS` si no hay configuradas).

### 4.3 Presupuesto de Tokens y Estrategia Determinista de Recorte

- **Objetivo de contexto:** `<= 3,500` tokens (`~14,000` chars).
- **Tope duro de contexto:** `<= 5,000` tokens (`~20,000` chars).
- **Límites base y orden de priorización:**
  - `products`: top **120** (`lastSaleAt` desc → `updatedAt` desc → `description` asc), máx **12** variantes por producto.
  - `clients`: top **80** (`lastPurchase` desc → `transactionCount` desc → `name` asc).
  - `suppliers`: top **60** (`lastExpense` desc → `transactionCount` desc → `name` asc).
  - `expenses`: top **60** (`metadata.lastUsedAt` desc → `metadata.occurrences` desc → `description` asc).
- **Degradación progresiva determinista** (si el JSON serializado supera `maxChars`):
  1. Eliminar campo `a` (dirección) de `clients`.
  2. Recortar `clients` y `suppliers` a **40** cada uno.
  3. Recortar `expenses` a **30**.
  4. Recortar `products` por tramos (`100 → 80 → 60 → 40`) conservando los más vendidos/recientes hasta entrar en presupuesto.
  5. Marcar `stats.truncated = true` y registrar `truncatedSteps[]` en telemetría.
- **Retorno de `buildVoiceBusinessContext`:** `{ contextText, contextObject, stats }`.

### 4.4 Presupuesto Total de Tokens y Costo Estimado (`gemini-4-hydrogen`, `thinking_level: 'low'`)

Tarifas oficiales **Paid Tier Standard** (sin descuento de caché, USD por 1M tokens): Input **`$1.50`** (texto y audio; `$0.075` con *implicit context caching*), Output **`$7.50`** *(incluyendo thinking tokens)*.

| Componente | Escenario típico (audio 10 s) | Escenario máximo (audio 60 s) |
|---|---|---|
| System Prompt | ~1,200 tokens | ~1,200 tokens |
| Contexto compacto negocio | ~1,200 tokens | ≤3,500 tokens |
| Audio inline (`~32 tok/s`) | ~320 tokens | ~1,920 tokens |
| **Total input** | **~2,720 tokens** (`$0.00408`) | **~6,620 tokens** (`$0.00993`) |
| Thinking tokens (`thinking_level: 'low'`) | ~200 tokens | ~450 tokens |
| Output estructurado JSON | ~280 tokens | ~600 tokens |
| **Total output facturable** *(thinking + JSON)* | **~480 tokens** (`$0.00360`) | **~1,050 tokens** (`$0.00788`) |
| **Costo estimado USD / llamada** | **~$0.0077** (`$0.00768`) | **~$0.0178** (`$0.017805`) |

- **Impacto de cuota diaria (`40` llamadas/día por negocio):**
  - **Escenario típico:** `40 × $0.00768` = **`~$0.31 / día`** (~**`$9.22 / mes`** asumiendo 30 días al 100% del tope por negocio).
  - **Escenario máximo (60 s + contexto lleno):** `40 × $0.017805` = **`~$0.71 / día`**.
- **Nota de optimización (*implicit context caching*):** `gemini-4-hydrogen` aplica *implicit caching* automáticamente sobre prefijos repetidos como `system_instruction` a **`$0.075 / 1M` tokens** (no soporta *explicit caching*), reduciendo aún más el costo efectivo por llamada en producción.

---

## 5. Desglose de las 5 Etapas Ejecutables

### Etapa 1A — Contrato JSON Schema, Prompt de Sistema y Constructor de Contexto Compacto (Fase 1)

**Objetivo:** Establecer los 3 artefactos fundacionales puros en `apps/functions/src/AI/voice/` con validación local y pruebas unitarias.

- [x] Crear `apps/functions/src/AI/voice/voiceSchema.js`:
  - Exportar `VOICE_SCHEMA_VERSION`, `VOICE_RESPONSE_JSON_SCHEMA` (forma canónica *inlined* compatible con `response_format.schema` de `@google/genai`, sin `$defs`/`$ref`/`anyOf`), enums reutilizables (`AMBIGUITY_CODES`, `UNSUPPORTED_REASONS`, `ALLOWED_INCOME_METHODS`, `ALLOWED_EXPENSE_METHODS`) y validador puro `validateVoiceResponse(payload)`.
- [x] Crear `apps/functions/src/AI/voice/voiceSystemPrompt.js`:
  - Redactar `VOICE_SYSTEM_PROMPT` y helpers `buildVoiceUserPrompt({ modality, contextText, userText })` y `buildVoiceInteractionParams(...)` (con `VOICE_MODEL_DEFAULTS` apuntando a `gemini-4-hydrogen` / `thinkingLevel: 'low'` y `VOICE_PRICING_USD_PER_1M`) optimizado para español peruano y jerga MYPE (*Yape, Plin, efectivo, transferencia, fiado, a cuenta, para llevar, delivery, envío gratis, retiro, sueldo, pasajes, luz, agua, internet, medio kilo, cuarto, docena, lata, botella, bolsa*, etc.).
  - Reglas explícitas: no calcular totales finales/comisiones/envases/CPP/SPOT/`statementLine`; segmentar multisolicitudes; mapear compras de `materials`/insumos/empaques a `unsupportedOperations` con `reason: 'materials_purchase_manual_only'`; no inventar IDs fuera del catálogo; reportar `ambiguities[]` en lugar de adivinar.
- [x] Crear `apps/functions/src/AI/voice/voiceContextBuilder.js`:
  - Implementar `buildVoiceBusinessContext({ business, config, businessProfile, products, clients, suppliers, expenses, options })` con priorización determinista, degradación progresiva y `stats`.
- [x] Crear `apps/functions/src/AI/voice/voiceContract.test.js`:
  - Pruebas unitarias cubriendo: validez estructural del schema, aceptación/rechazo de `validateVoiceResponse`, casos `materials` como `unsupported_in_v1`, `buildVoiceBusinessContext` con negocio vacío, negocio normal y negocio con 350 productos (verificando recorte determinista y tope de caracteres).
- [x] Actualizar `apps/functions/package.json`:
  - Ampliar script `"test"` a `node --test src/Transaction/saleDeletion/planner.test.js src/AI/voice/*.test.js`.

**Criterios de aceptación:**
- `npm test --prefix apps/functions` pasa al 100% sin red ni API keys.
- `buildVoiceBusinessContext` mantiene `estimatedContextTokens <= 3500` incluso con 300+ productos y 200+ clientes.

**Commit sugerido:** `feat(voice): add Phase 1A JSON schema, Peruvian prompt, and compact context builder`

---

### Etapa 1B — Dataset de Evaluación (25–30 casos reales) + Runner Local de Benchmark (Fase 1)

**Objetivo:** Validar la calidad de extracción, latencia y costo real de `gemini-4-hydrogen` (`thinking_level: 'low'`), comparándolo opcionalmente contra los *baselines* de costo/latencia `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite` antes de construir la Cloud Function.

- [ ] Crear `apps/functions/test/voice/voiceEvalDataset.json` con **28 casos reales** de negocios peruanos (incluyendo un catálogo *fixture* compartido):
  - **Ventas simples `LOCAL` (4 casos):** efectivo, Yape, Plin, múltiples ítems.
  - **Ventas con descuento / granel / presentación (3 casos):** porcentaje o monto, venta a granel por monto (*"dame 10 soles de queso"*), venta por docena.
  - **Ventas `TAKEAWAY` y `DELIVERY` (4 casos):** para llevar, Rappi/PedidosYa (sin inventar comisión), WhatsApp Directo con envío cobrado y con envío gratis.
  - **Ventas parciales / fiadas (3 casos):** abono inicial con cliente, fiado con cliente conocido, fiado **sin** cliente (debe disparar `MISSING_CLIENT_FOR_CREDIT`).
  - **Gastos `overhead`, `owner_draw` y `labor` (5 casos):** overhead existente, overhead nuevo (*"pagué 120 de luz en efectivo"*), `owner_draw` (*"saqué 50 soles para mí"*), `labor` (`owner_salary` y `family_salary`), `labor` empleado externo.
  - **Transferencias (2 casos):** `cash → bank` (depósito) y `bank → cash` (retiro).
  - **Multisolicitudes (6 casos):** mezclas de 2 y 3 operaciones en una sola frase (ej. venta + gasto + transferencia, venta + compra de `materials` que mezcla `operations[]` y `unsupportedOperations[]`).
  - **Casos borde y negativos (4 casos):** compra de `materials`/insumos pura (`materials_purchase_manual_only`), pedido/cotización fuera de v1 (`unsupported_operation_type`), texto sin transacción (`no_operations`), frase muy ambigua (`needs_clarification` o `ambiguities[]`).
  *(Total: 31 casos — si se compacta al rango exacto pedido 28–30, mantener cobertura de todas las categorías y mínimo 6 multisolicitudes y 4 borde/negativos).*
- [ ] Crear `apps/functions/test/voice/voiceEvalScorer.js` (funciones puras):
  - Calcula validez JSON, exactitud de `status`, precisión de `operations.length`, `type`, `category`, `salesChannel`, `payment.method`, `payment.paymentType`, `matchedProductId`/`matchedClientId`/`matchedExpenseId`, detección de `unsupported_in_v1`, presencia de `ambiguities[]` esperadas y métricas `p50`/`p95` de latencia y tokens promedio.
- [ ] Crear `apps/functions/test/voice/voiceEvalScorer.test.js` (tests unitarios offline del scorer).
- [ ] Crear `apps/functions/test/voice/runVoiceBenchmark.js`:
  - Script ejecutado **solo bajo demanda** (no en `npm test` ni CI). Lee `GEMINI_API_KEY` y opcionalmente `--model=<modelId>` y `--out=<ruta.md>`. Genera reporte en consola y en Markdown con tasa de validez JSON, precisión por campo, casos fallidos, latencia `p50`/`p95`, tokens promedio y costo estimado.
- [ ] Actualizar `apps/functions/package.json`:
  - Agregar script `"test:voice-eval": "node test/voice/runVoiceBenchmark.js"` (fuera de `"test"`).

**Criterios de aceptación:**
- `voiceEvalScorer.test.js` pasa al 100% offline.
- Con `GEMINI_API_KEY` configurada, `npm run test:voice-eval --prefix apps/functions` ejecuta el dataset completo y genera métricas reales para calibrar `VOICE_SYSTEM_PROMPT`.
- Metas objetivo: validez JSON ≥ 98%, precisión de `type`/`category` ≥ 92%, detección de `materials_purchase_manual_only` = 100%, latencia `p95` en texto < 4s.

**Commit sugerido:** `test(voice): add Phase 1B evaluation dataset and on-demand Gemini benchmark runner`

---

### Etapa 2A — Infraestructura Gemini en `apps/functions` + Feature Flag + Cuotas Diarias (Fase 2)

**Objetivo:** Instalar `@google/genai`, configurar Gemini en `aiConfig.js`, encapsular la llamada segura con `store: false` y construir el guard de auth/permisos/feature flag/cuota atómica.

- [ ] Instalar `@google/genai` en `apps/functions/package.json` (`npm install @google/genai --prefix apps/functions`).
- [ ] Extender `apps/functions/src/Helpers/aiConfig.js`:
  - Agregar bloque `gemini` con `defaultModel: 'gemini-4-hydrogen'`, `model: process.env.GEMINI_VOICE_MODEL || 'gemini-4-hydrogen'`, `apiKey: process.env.GEMINI_API_KEY`, `thinkingLevel: process.env.GEMINI_VOICE_THINKING_LEVEL || 'low'`, `store: false`, `temperature: 0.1`, `pricingPer1MTokens` por modelo (`gemini-4-hydrogen`: `$1.50` input / `$0.075` implicit cache / `$7.50` output incl. thinking; baselines `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite`) para telemetría de costo.
  - Agregar constantes `VOICE_LIMITS` (`maxAudioBytes: 2 * 1024 * 1024`, `maxAudioDurationSec: 60`, `maxTextLength: 2000`, `defaultDailyLimit: 40`, `acceptedMimeTypes`, `mimeNormalizationMap: { 'audio/mp4': 'audio/m4a' }`).
- [ ] Crear `apps/functions/src/AI/voice/geminiVoiceClient.js`:
  - Normalización/validación de entrada (`validateAndNormalizeVoiceInput`).
  - Factory `createGeminiVoiceClient({ apiKey, model, thinkingLevel, temperature, sdkClient })` (inyectable para tests unitarios con mock).
  - Llamada vía `ai.interactions.create` con `store: false`, `system_instruction`, `input` multimodal, `response_format: { type: 'text', mime_type: 'application/json', schema }`, extracción de `usage_metadata` y cálculo de `estimatedCostUsd`.
  - Clasificación limpia de errores recuperables (red/5xx/timeout) para decidir rollback de cuota.
- [ ] Crear `apps/functions/src/AI/voice/voiceQuotaGuard.js`:
  - Reutilizar lógica de verificación de membresía de 5 fallbacks (`deleteSale.js`) + `todayStr(tz)` de `apps/functions/src/Helpers/time.js`.
  - Leer `businesses/{businessId}/settings/config`: validar `voiceTransactionsEnabled === true` y `voiceDailyLimit` (default `40`).
  - Ejecutar `db.runTransaction()` sobre `businesses/{businessId}/voiceUsage/{dayKey}` para incrementar atómicamente `count` o rechazar con `resource-exhausted`.
  - Exponer `refundVoiceQuota({ db, businessId, dayKey })` con `FieldValue.increment(-1)` para fallos del proveedor.
- [ ] Crear tests unitarios `apps/functions/src/AI/voice/voiceQuotaGuard.test.js` y `apps/functions/src/AI/voice/geminiVoiceClient.test.js` (100% mockeados, sin red ni Firestore real).

**Criterios de aceptación:**
- Tests unitarios de `voiceQuotaGuard` verifican: auth ausente, usuario ajeno, feature flag en `false`, cuota exacta en el límite `40/40`, corte por zona horaria `America/Lima`, incremento atómico y rollback.
- Tests unitarios de `geminiVoiceClient` verifican: `store: false`, normalización `audio/mp4 -> audio/m4a`, limpieza de `;codecs=opus`, rechazo >2MB / >60s / >2000 chars y cálculo de costo estimado.

**Commit sugerido:** `feat(voice): add Phase 2A Gemini SDK config, client, feature flag, and atomic daily quota guard`

---

### Etapa 2B — Cloud Function `processVoiceTransaction` + Contexto en Servidor + Telemetría (Fase 2)

**Objetivo:** Ensamblar y exportar la Cloud Function `processVoiceTransaction` lista para despliegue en `southamerica-east1`.

- [ ] Crear `apps/functions/src/AI/voice/voiceCatalogLoader.js`:
  - Carga en paralelo desde Firestore (`businesses/{businessId}`, `settings/config`, `settings/businessProfile`, `products`, `clients`, `suppliers`, `expenses`) con filtros seguros y transformación compatible con `buildVoiceBusinessContext`.
- [ ] Crear `apps/functions/src/AI/voice/voiceTelemetry.js`:
  - Helper `buildVoiceTelemetryEvent(...)` + `logVoiceTelemetry(...)` (Cloud Logging estructurado sin audio/PII) + actualización de contadores agregados en `businesses/{businessId}/voiceUsage/{dayKey}` (`totalInputTokens`, `totalOutputTokens`, `totalThinkingTokens`, `totalEstimatedCostUsd`, `byModality.audio/text`, `lastRequestAt`).
- [ ] Crear `apps/functions/src/AI/processVoiceTransaction.js`:
  - Cloud Function v2 `onCall({ region: 'southamerica-east1', cors: true, memory: '512MiB', timeoutSeconds: 60, secrets: [GEMINI_API_KEY] })`.
  - Flujo completo:
    1. Validar auth, `businessId`, payload de entrada (`audio` o `text`), feature flag y cuota diaria.
    2. Cargar catálogo compacto del negocio (`voiceCatalogLoader`) y construir contexto (`buildVoiceBusinessContext`).
    3. Invocar Gemini (`geminiVoiceClient`) con `VOICE_SYSTEM_PROMPT` y `VOICE_RESPONSE_JSON_SCHEMA`.
    4. Validar JSON con `validateVoiceResponse` (si falla, lanzar error interno controlado y registrar telemetría).
    5. Manejar explícitamente `status: 'no_operations' | 'inaudible' | 'needs_clarification'`.
    6. Si Gemini falla por error transitorio del proveedor, revertir cuota (`refundVoiceQuota`).
    7. Emitir telemetría estructurada y devolver respuesta limpia con `{ requestId, modelId, latencyMs, usage, quotaRemaining, contextStats, result }`.
  - Exponer handler puro `handleProcessVoiceTransaction(request, deps)` para testing de integración sin emulador pesado.
- [ ] Exportar `processVoiceTransaction` en `apps/functions/index.js`.
- [ ] Crear `apps/functions/src/AI/processVoiceTransaction.test.js` (tests de integración con mocks de Firestore + Gemini cubriendo éxito audio, éxito texto, `no_operations`, `inaudible`, `materials_purchase_manual_only`, cuota agotada, feature flag apagado y rollback de cuota por fallo de proveedor).

**Criterios de aceptación:**
- `npm test --prefix apps/functions` pasa al 100%.
- `processVoiceTransaction` está exportada en `apps/functions/index.js` y declarada en `southamerica-east1` con `secrets: [GEMINI_API_KEY]`.
- Ningún camino de log o escritura en Firestore persiste `audioBase64`.

**Commit sugerido:** `feat(voice): add Phase 2B processVoiceTransaction Cloud Function with catalog context and telemetry`

---

### Etapa 2C — Cierre Documental y Contrato de Entrega para Fase 3 (Hidratador Frontend)

**Objetivo:** Cerrar Fases 1 y 2 con métricas reales, guía de despliegue y contrato definitivo para Fase 3.

- [ ] Actualizar `docs/voice/VOICE_PHASE_1_2_PLAN.md`:
  - Marcar todos los ítems y etapas en `[x]`.
  - Registrar tabla con resultados reales del benchmark de Etapa 1B (validez JSON, precisión por campo, latencia `p50`/`p95`, tokens promedio, costo real estimado y ajustes aplicados al prompt).
  - Documentar guía breve de despliegue y configuración:
    - `firebase functions:secrets:set GEMINI_API_KEY`
    - Variables opcionales: `GEMINI_VOICE_MODEL`, `GEMINI_VOICE_THINKING_LEVEL`
    - Activación gradual por negocio en `businesses/{businessId}/settings/config` (`voiceTransactionsEnabled: true`, `voiceDailyLimit: 40`).
    - Despliegue selectivo: `firebase deploy --only functions:processVoiceTransaction`.
  - Congelar el contrato final de request/response de `processVoiceTransaction` (incluyendo códigos de error `HttpsError`) para consumo directo de `useVoiceTransactionHydrator` (Fase 3).
- [ ] Actualizar `docs/README.md` cambiando el estado de `VOICE_PHASE_1_2_PLAN.md` a `✅ Activo`.

**Criterios de aceptación:**
- Documentación alineada al 100% con el código implementado y verificada contra `docs/DOC_MAINTENANCE_CHECKLIST.md`.

**Commit sugerido:** `docs(voice): complete Phase 1 and 2 documentation, benchmark results, and Phase 3 handoff contract`

---

## Changelog

### [2026-12-19 - Versión 1.0.0]
- Creación del plan técnico inicial (Etapa 0) para las Fases 1 y 2 del Motor de Transacciones por Voz.
- Verificado `modelId` oficial `gemini-3.5-flash-lite` con `store: false`, `thinking_level: 'minimal'` y soporte nativo de audio inline + Structured Outputs.
- Definido JSON Schema discriminado `v1.0`, presupuesto de contexto compacto (`<= 3,500` tokens), normalización `audio/mp4 -> audio/m4a`, gating/cuota atómica diaria en `America/Lima` y desglose de etapas `1A`–`2C`.

### [2026-12-19 - Versión 1.1.0]
- **Etapa 1A completada:** creados `voiceSchema.js`, `voiceSystemPrompt.js`, `voiceContextBuilder.js` y `voiceContract.test.js`, y ampliado script `"test"` en `apps/functions/package.json`.
- **Migración oficial a `gemini-4-hydrogen` (`thinking_level: 'low'`):** actualizado default de producción (estable noviembre 2026, `1,048,576` contexto unificado, `$1.50` input / `$0.075` *implicit cache* / `$7.50` output incl. *thinking tokens*). Documentado que `thinking_level: 'minimal'` no está soportado en modelos Gemini 4 (`low | medium | high | xhigh`), y conservados `gemini-3.5-flash-lite` y `gemini-3.1-flash-lite` como *baselines* opcionales de benchmark en Etapa 1B.
- **JSON Schema canónico *inlined*:** eliminado `$defs` / `$ref` / `anyOf` en Sección 3.4 usando `"type": ["object", "null"]` para reflejar exactamente el contrato exportado por `voiceSchema.js` y el subconjunto de *Structured Outputs* de la Interactions API.
- **Recálculo de presupuesto de tokens y costos (Sección 4.4):** desglosados *thinking tokens* y output JSON facturables (`~$0.0077` típico / `~$0.0178` máximo por llamada), impacto de cuota diaria de 40 llamadas (`~$0.31 / día` típico, `~$9.22 / mes` al 100% del tope; `~$0.71 / día` máximo) y nota de *implicit context caching*.
