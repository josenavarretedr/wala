<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <!-- Top Bar -->
    <header class="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8" />
            </svg>
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-base font-bold leading-tight text-slate-900 sm:text-lg">
                Pruebas de Voz WALA
              </h1>
              <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Solo preview · NO guarda en Firestore
              </span>
            </div>
            <p class="text-xs text-slate-500">
              End-to-end: Audio/Texto → <code>processVoiceTransaction</code> → Hidratación Fase 0 (<code>hydrateTransactionPayload</code>)
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 text-xs">
          <span
            v-if="isEmulatorHost"
            class="rounded-full bg-emerald-50 px-2.5 py-1 font-medium text-emerald-700 ring-1 ring-emerald-200"
          >
            Emuladores locales
          </span>
          <span
            v-if="currentUser"
            class="max-w-[200px] truncate rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700"
            :title="currentUser.email || currentUser.uid"
          >
            {{ currentUser.email || currentUser.uid }}
          </span>
          <router-link
            v-else
            to="/auth/login"
            class="rounded-lg bg-blue-600 px-3 py-1.5 font-semibold text-white hover:bg-blue-700"
          >
            Iniciar sesión
          </router-link>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <!-- Auth Warning -->
      <div
        v-if="!currentUser"
        class="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
      >
        <p class="font-semibold">Debes iniciar sesión para invocar <code>processVoiceTransaction</code>.</p>
        <p class="mt-1 text-xs text-amber-800">
          Inicia sesión con el usuario dueño de <strong>PERU</strong> (UID <code>qOMcsPO7SHDOusTZBNAw2vdQYIdq</code>) en
          <router-link to="/auth/login" class="font-semibold underline">/auth/login</router-link>
          y luego vuelve a <code>/pruebasvoz</code>.
        </p>
      </div>

      <!-- Target Business Card -->
      <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div class="flex-1 space-y-2">
            <label for="businessIdInput" class="block text-xs font-semibold uppercase tracking-wide text-slate-500">
              Negocio objetivo (Firestore)
            </label>
            <div class="flex flex-wrap items-center gap-2">
              <input
                id="businessIdInput"
                v-model.trim="businessId"
                type="text"
                class="w-full max-w-md rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                placeholder="businessId"
              />
              <button
                type="button"
                class="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                :disabled="loadingCatalog || !currentUser || !businessId"
                @click="loadBusinessCatalog"
              >
                {{ loadingCatalog ? 'Cargando...' : 'Recargar catálogo' }}
              </button>
              <button
                type="button"
                class="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                @click="resetToPeru"
              >
                Usar PERU
              </button>
            </div>
          </div>

          <div v-if="catalogLoaded" class="flex flex-wrap items-center gap-2 text-xs">
            <span class="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-800">
              {{ catalogMeta.name || 'Sin nombre' }}
            </span>
            <span
              class="rounded-lg px-2.5 py-1 font-semibold"
              :class="
                catalogMeta.voiceEnabled
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                  : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
              "
            >
              voiceTransactionsEnabled: {{ catalogMeta.voiceEnabled }}
            </span>
            <span class="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700">
              Límite: <strong>{{ catalogMeta.voiceDailyLimit }}</strong>/día
            </span>
            <span class="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600">
              {{ catalogCounts.products }} prod · {{ catalogCounts.clients }} cli · {{ catalogCounts.suppliers }} prov · {{ catalogCounts.expenses }} gas
            </span>
          </div>
        </div>

        <p v-if="catalogError" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {{ catalogError }}
        </p>
        <p
          v-else-if="catalogLoaded && catalogMeta.owner && currentUser && catalogMeta.owner !== currentUser.uid"
          class="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800"
        >
          Aviso: el usuario actual (<code>{{ currentUser.uid }}</code>) no es el <code>owner</code> principal de este negocio (<code>{{ catalogMeta.owner }}</code>). Si no tienes membresía activa, la función devolverá <code>permission-denied</code>.
        </p>
      </section>

      <!-- Capture & Submit Card -->
      <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
              :class="mode === 'audio' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
              @click="mode = 'audio'"
            >
              Audio (micrófono / archivo)
            </button>
            <button
              type="button"
              class="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
              :class="mode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
              @click="mode = 'text'"
            >
              Texto dictado
            </button>
          </div>
          <span class="text-xs text-slate-500">
            Límites: ≤ 60 s · ≤ 2 MB · ≤ 2000 chars
          </span>
        </div>

        <!-- AUDIO MODE -->
        <div v-if="mode === 'audio'" class="space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <button
              v-if="!isRecording"
              type="button"
              class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
              :disabled="processing"
              @click="startRecording"
            >
              <span class="h-2.5 w-2.5 rounded-full bg-white" />
              Grabar audio
            </button>
            <button
              v-else
              type="button"
              class="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-rose-700"
              @click="stopRecording"
            >
              <span class="h-2.5 w-2.5 animate-pulse rounded-sm bg-white" />
              Detener ({{ formatDuration(recordingElapsedSec) }} / 60s)
            </button>

            <label class="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              Subir archivo (.m4a/.mp3/.webm/.wav/.ogg)
              <input
                type="file"
                accept="audio/webm,audio/mp4,audio/m4a,audio/mpeg,audio/mp3,audio/ogg,audio/wav,.m4a,.mp3,.webm,.wav,.ogg"
                class="hidden"
                @change="handleFileUpload"
              />
            </label>

            <button
              v-if="audioBlob && !isRecording"
              type="button"
              class="rounded-xl px-3 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              @click="clearAudio"
            >
              Limpiar audio
            </button>
          </div>

          <div
            v-if="audioPreviewUrl"
            class="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <audio :src="audioPreviewUrl" controls class="w-full" />
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>Duración: <strong>{{ audioMeta.durationSec.toFixed(1) }} s</strong></span>
              <span>Tamaño: <strong>{{ formatBytes(audioMeta.bytes) }}</strong></span>
              <span>MIME cliente: <code class="rounded bg-slate-200/70 px-1">{{ audioMeta.rawMimeType }}</code></span>
              <span>MIME normalizado: <code class="rounded bg-blue-100 px-1 text-blue-800">{{ audioMeta.normalizedMimeType }}</code></span>
            </div>
            <p v-if="audioMeta.bytes > MAX_AUDIO_BYTES" class="text-xs font-semibold text-rose-600">
              El audio supera el límite de 2 MB ({{ formatBytes(audioMeta.bytes) }}).
            </p>
            <p v-if="audioMeta.durationSec > MAX_AUDIO_DURATION_SEC" class="text-xs font-semibold text-rose-600">
              El audio supera el límite de 60 segundos.
            </p>
          </div>
        </div>

        <!-- TEXT MODE -->
        <div v-else class="space-y-3">
          <textarea
            v-model="textInput"
            rows="3"
            maxlength="2000"
            class="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            placeholder="Ejemplo: Vendí 2 ceviches mero a Rosa por Yape y pagué 45 soles del recibo de agua con Yape"
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="preset in textPresets"
                :key="preset.label"
                type="button"
                class="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                @click="textInput = preset.text"
              >
                {{ preset.label }}
              </button>
            </div>
            <span class="text-[11px] text-slate-500">{{ textInput.length }} / 2000</span>
          </div>
        </div>

        <!-- Submit Row -->
        <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <button
            type="button"
            class="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canSubmit"
            @click="submitToGemini"
          >
            <svg
              v-if="processing"
              class="h-4 w-4 animate-spin"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
            </svg>
            {{ processing ? 'Procesando con Gemini...' : 'Procesar y previsualizar esquema' }}
          </button>

          <p v-if="submitError" class="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {{ submitError }}
          </p>
        </div>
      </section>

      <!-- Results -->
      <template v-if="response">
        <!-- Metrics Strip -->
        <section class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Modelo final</p>
            <p class="mt-1 truncate text-xs font-bold text-slate-900" :title="response.finalModel || response.modelId">
              {{ response.finalModel || response.modelId }}
            </p>
            <p class="text-[11px] text-slate-500">
              thinking: <code>{{ response.thinkingLevel }}</code>
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Fallback</p>
            <p
              class="mt-1 text-xs font-bold"
              :class="response.escalated ? 'text-amber-700' : 'text-emerald-700'"
            >
              {{ response.escalated ? 'ESCALADO' : 'Directo (primario)' }}
            </p>
            <p v-if="response.escalationReasons?.length" class="truncate text-[10px] text-amber-700" :title="response.escalationReasons.join(', ')">
              {{ response.escalationReasons.join(', ') }}
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Latencia</p>
            <p class="mt-1 text-xs font-bold text-slate-900">{{ Math.round(response.latencyMs || 0) }} ms</p>
            <p class="text-[11px] text-slate-500">total: {{ callWallMs }} ms</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Tokens</p>
            <p class="mt-1 text-xs font-bold text-slate-900">
              {{ response.usage?.totalTokens ?? 0 }}
            </p>
            <p class="text-[10px] text-slate-500">
              in {{ response.usage?.inputTokens ?? 0 }} · cache {{ response.usage?.cachedTokens ?? 0 }} · out {{ response.usage?.outputTokens ?? 0 }}
            </p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Costo estimado</p>
            <p class="mt-1 text-xs font-bold text-slate-900">
              ${{ Number(response.estimatedCostUsd || 0).toFixed(6) }}
            </p>
            <p class="text-[11px] text-slate-500">USD / llamada</p>
          </div>
          <div class="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p class="text-[11px] font-medium uppercase text-slate-400">Cuota hoy</p>
            <p class="mt-1 text-xs font-bold text-slate-900">
              {{ response.quotaRemaining }} / {{ response.quotaLimit }}
            </p>
            <p class="text-[11px] text-slate-500">{{ response.dayKey }}</p>
          </div>
        </section>

        <!-- Transcript & Status -->
        <section class="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-semibold uppercase tracking-wide text-slate-500">Transcripción</span>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                :class="statusBadgeClass(response.result?.status)"
              >
                status: {{ response.result?.status }}
              </span>
              <span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                confianza: {{ formatConfidence(response.result?.overallConfidence) }}
              </span>
            </div>
            <span v-if="response.contextStats" class="text-[11px] text-slate-500">
              Contexto enviado: {{ response.contextStats.productsIncluded }} prod ·
              {{ response.contextStats.clientsIncluded }} cli ·
              {{ response.contextStats.suppliersIncluded }} prov ·
              {{ response.contextStats.expensesIncluded }} gas ·
              ~{{ response.contextStats.estimatedContextTokens }} tok
              <strong v-if="response.contextStats.truncated" class="text-amber-700">(truncado)</strong>
            </span>
          </div>
          <p class="mt-2 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800">
            {{ response.result?.transcript || '(sin transcripción)' }}
          </p>

          <div
            v-if="response.result?.globalAmbiguities?.length"
            class="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <p class="font-semibold">Ambigüedades globales:</p>
            <ul class="mt-1 list-disc space-y-1 pl-4">
              <li v-for="(amb, i) in response.result.globalAmbiguities" :key="i">
                <code class="font-semibold">{{ amb.code }}</code> — {{ amb.message }}
                <span v-if="amb.suggestedOptions?.length" class="text-amber-700">
                  (Opciones: {{ amb.suggestedOptions.join(', ') }})
                </span>
              </li>
            </ul>
          </div>
        </section>

        <!-- Hydrated Phase 0 Schema Preview -->
        <section class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-bold text-slate-900">
                Esquema de transacciones estructuradas (Preview Fase 0)
              </h2>
              <p class="text-xs text-slate-500">
                Calculado en el cliente con <code>hydrateTransactionPayload</code> usando el catálogo real de Firestore (sin escribir nada).
              </p>
            </div>
            <div v-if="preview" class="flex flex-wrap gap-2 text-xs">
              <span class="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                {{ preview.summary.validCount }} válidas
              </span>
              <span
                v-if="preview.summary.invalidCount > 0"
                class="rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-rose-200"
              >
                {{ preview.summary.invalidCount }} con observaciones
              </span>
              <span
                v-if="preview.summary.unsupportedCount > 0"
                class="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-700 ring-1 ring-amber-200"
              >
                {{ preview.summary.unsupportedCount }} fuera de v1
              </span>
            </div>
          </div>

          <div
            v-if="!preview || preview.hydratedOperations.length === 0"
            class="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500"
          >
            No se extrajeron operaciones soportadas en v1 para esta entrada.
          </div>

          <article
            v-for="(op, idx) in preview?.hydratedOperations || []"
            :key="`${op.operationIndex}-${idx}`"
            class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <!-- Operation Header -->
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-white">
                  #{{ op.operationIndex }}
                </span>
                <span
                  class="rounded-lg px-2 py-0.5 text-xs font-bold uppercase"
                  :class="typeBadgeClass(op.type)"
                >
                  {{ typeLabel(op.type) }}
                </span>
                <span
                  v-if="op.hydratedPayload?.category"
                  class="rounded-lg bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                >
                  {{ op.hydratedPayload.category }}
                </span>
                <span class="text-xs text-slate-500">
                  conf: {{ formatConfidence(op.confidence) }}
                </span>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                :class="
                  op.validation?.valid
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                "
              >
                {{ op.validation?.valid ? 'VÁLIDA PARA REGISTRAR' : 'FALTAN DATOS / ERROR' }}
              </span>
            </div>

            <div class="space-y-4 p-4">
              <p class="text-xs text-slate-500">
                Fragmento: <span class="italic text-slate-700">"{{ op.sourceFragment }}"</span>
              </p>

              <!-- Structured Visual Summary -->
              <div v-if="op.type === 'income' && op.hydratedPayload" class="space-y-3">
                <div class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div class="rounded-xl bg-slate-50 p-2.5">
                    <span class="block text-[10px] uppercase text-slate-400">Total (Fase 0)</span>
                    <strong class="text-sm text-emerald-700">S/ {{ money(op.hydratedPayload.amount) }}</strong>
                  </div>
                  <div class="rounded-xl bg-slate-50 p-2.5">
                    <span class="block text-[10px] uppercase text-slate-400">Canal</span>
                    <strong class="text-slate-800">{{ op.hydratedPayload.salesChannel }}</strong>
                    <span v-if="op.hydratedPayload.deliveryPlatform" class="block text-[10px] text-slate-500">
                      {{ op.hydratedPayload.deliveryPlatformName || op.hydratedPayload.deliveryPlatform }}
                      <template v-if="op.hydratedPayload.platformCommissionAmount > 0">
                        (com. S/ {{ money(op.hydratedPayload.platformCommissionAmount) }})
                      </template>
                    </span>
                  </div>
                  <div class="rounded-xl bg-slate-50 p-2.5">
                    <span class="block text-[10px] uppercase text-slate-400">Pago</span>
                    <strong class="text-slate-800">{{ op.hydratedPayload.account || 'sin definir' }}</strong>
                    <span class="block text-[10px] text-slate-500">
                      {{ op.hydratedPayload.paymentStatus }} · pagado S/ {{ money(op.hydratedPayload.totalPaid) }}
                      <template v-if="op.hydratedPayload.balance > 0"> · saldo S/ {{ money(op.hydratedPayload.balance) }}</template>
                    </span>
                  </div>
                  <div class="rounded-xl bg-slate-50 p-2.5">
                    <span class="block text-[10px] uppercase text-slate-400">Cliente / Línea</span>
                    <strong class="text-slate-800">{{ op.hydratedPayload.clientName || op.hydratedPayload.clientId || 'sin cliente' }}</strong>
                    <span class="block text-[10px] text-slate-500">
                      <code>{{ op.hydratedPayload.statementLine }}</code>
                    </span>
                  </div>
                </div>

                <!-- Income Items Table -->
                <div class="overflow-x-auto rounded-xl border border-slate-200">
                  <table class="min-w-full divide-y divide-slate-200 text-xs">
                    <thead class="bg-slate-50 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th class="px-3 py-2 text-left">Producto</th>
                        <th class="px-3 py-2 text-left">Origen</th>
                        <th class="px-3 py-2 text-right">Cant.</th>
                        <th class="px-3 py-2 text-right">Precio</th>
                        <th class="px-3 py-2 text-right">Subtotal</th>
                        <th class="px-3 py-2 text-left">Track / Tipo</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 bg-white">
                      <tr v-for="(item, iIdx) in op.hydratedPayload.items || []" :key="iIdx">
                        <td class="px-3 py-2 font-medium text-slate-800">
                          {{ item.description }}
                          <span v-if="item.variantLabel" class="block text-[10px] text-slate-500">Var: {{ item.variantLabel }}</span>
                          <span v-if="item.presentationName" class="block text-[10px] text-slate-500">Pres: {{ item.presentationName }} (×{{ item.conversionFactor }})</span>
                        </td>
                        <td class="px-3 py-2">
                          <span
                            class="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            :class="item.oldOrNewProduct === 'old' ? 'bg-blue-50 text-blue-700' : 'bg-purple-50 text-purple-700'"
                          >
                            {{ item.oldOrNewProduct === 'old' ? 'catálogo' : 'nuevo' }}
                          </span>
                        </td>
                        <td class="px-3 py-2 text-right">{{ item.quantity }} {{ item.unit }}</td>
                        <td class="px-3 py-2 text-right">S/ {{ money(item.price) }}</td>
                        <td class="px-3 py-2 text-right font-semibold">S/ {{ money((item.price || 0) * (item.quantity || 0)) }}</td>
                        <td class="px-3 py-2 text-slate-600">
                          {{ item.type }} · stock: {{ item.trackStock ? 'sí' : 'no' }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div v-else-if="op.type === 'expense' && op.hydratedPayload" class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Monto</span>
                  <strong class="text-sm text-rose-700">S/ {{ money(op.hydratedPayload.amount) }}</strong>
                </div>
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Descripción / Origen</span>
                  <strong class="text-slate-800">{{ op.hydratedPayload.description }}</strong>
                  <span class="block text-[10px] text-slate-500">
                    {{ op.hydratedPayload.oldOrNewExpense === 'old' ? `existente (${op.hydratedPayload.expenseId?.slice(0, 8)}...)` : 'nuevo' }}
                  </span>
                </div>
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Pago / Estado</span>
                  <strong class="text-slate-800">{{ op.hydratedPayload.account || 'sin definir' }}</strong>
                  <span class="block text-[10px] text-slate-500">
                    {{ op.hydratedPayload.paymentStatus }}
                    <template v-if="op.hydratedPayload.notes"> · {{ op.hydratedPayload.notes }}</template>
                  </span>
                </div>
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Clasificación Fase 0</span>
                  <strong class="text-slate-800"><code>{{ op.hydratedPayload.statementLine || 'null' }}</code></strong>
                  <span class="block text-[10px] text-slate-500">
                    bucket: {{ op.hydratedPayload.bucket || 'null' }}
                    <template v-if="op.hydratedPayload.subcategory"> · {{ op.hydratedPayload.subcategory }}</template>
                    <template v-if="op.hydratedPayload.overheadUsage"> · {{ op.hydratedPayload.overheadUsage }}</template>
                    <template v-if="op.hydratedPayload.paylabor"> · {{ op.hydratedPayload.paylabor }}</template>
                  </span>
                </div>
              </div>

              <div v-else-if="op.type === 'transfer' && op.hydratedPayload" class="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Movimiento</span>
                  <strong class="text-slate-800">{{ op.hydratedPayload.fromAccount || '?' }} → {{ op.hydratedPayload.toAccount || '?' }}</strong>
                </div>
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Monto</span>
                  <strong class="text-sm text-indigo-700">S/ {{ money(op.hydratedPayload.amount) }}</strong>
                </div>
                <div class="rounded-xl bg-slate-50 p-2.5">
                  <span class="block text-[10px] uppercase text-slate-400">Línea estado</span>
                  <strong class="text-slate-800"><code>{{ op.hydratedPayload.statementLine }}</code></strong>
                </div>
              </div>

              <!-- Validation Errors / Warnings / Ambiguities -->
              <div
                v-if="!op.validation?.valid && Object.keys(op.validation?.errorsByStep || {}).length"
                class="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <p class="font-semibold">Errores de validación Fase 0:</p>
                <ul class="mt-1 list-disc space-y-0.5 pl-4">
                  <li v-for="(msg, step) in op.validation.errorsByStep" :key="step">
                    <strong>{{ step }}:</strong> {{ msg }}
                  </li>
                </ul>
              </div>

              <div
                v-if="op.warnings?.length"
                class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"
              >
                <p class="font-semibold">Advertencias:</p>
                <ul class="mt-1 list-disc space-y-0.5 pl-4">
                  <li v-for="(w, wIdx) in op.warnings" :key="wIdx">{{ w }}</li>
                </ul>
              </div>

              <div
                v-if="op.ambiguities?.length"
                class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <p class="font-semibold">Ambigüedades reportadas por Gemini:</p>
                <ul class="mt-1 list-disc space-y-0.5 pl-4">
                  <li v-for="(amb, aIdx) in op.ambiguities" :key="aIdx">
                    <code class="font-semibold">{{ amb.code }}</code> ({{ amb.field }}): {{ amb.message }}
                    <span v-if="amb.suggestedOptions?.length" class="text-amber-700">
                      [{{ amb.suggestedOptions.join(', ') }}]
                    </span>
                  </li>
                </ul>
              </div>

              <!-- JSON Schema Tabs -->
              <div class="border-t border-slate-100 pt-3">
                <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div class="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                    <button
                      type="button"
                      class="rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'hydrated' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
                      @click="setActiveTab(idx, 'hydrated')"
                    >
                      1. Esquema Final (Fase 0)
                    </button>
                    <button
                      type="button"
                      class="rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'raw' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
                      @click="setActiveTab(idx, 'raw')"
                    >
                      2. Payload Crudo → Fase 0
                    </button>
                    <button
                      type="button"
                      class="rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'voice' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'"
                      @click="setActiveTab(idx, 'voice')"
                    >
                      3. Salida Gemini v1.0
                    </button>
                  </div>
                  <button
                    type="button"
                    class="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    @click="copyJson(getTabData(op, idx), `op-${idx}-${getActiveTab(idx)}`)"
                  >
                    {{ copiedKey === `op-${idx}-${getActiveTab(idx)}` ? 'Copiado' : 'Copiar JSON' }}
                  </button>
                </div>
                <pre class="max-h-96 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-emerald-200">{{ formatJson(getTabData(op, idx)) }}</pre>
              </div>
            </div>
          </article>

          <!-- Unsupported Operations -->
          <div
            v-for="(uop, uIdx) in preview?.unsupportedOperations || []"
            :key="`unsup-${uIdx}`"
            class="rounded-2xl border border-amber-300 bg-amber-50/70 p-4 shadow-sm"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-lg bg-amber-600 px-2 py-0.5 text-[11px] font-bold text-white">
                Fuera de v1
              </span>
              <code class="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{{ uop.reason }}</code>
            </div>
            <p class="mt-2 text-sm font-semibold text-amber-950">{{ uop.summary }}</p>
            <p class="mt-0.5 text-xs italic text-amber-800">"{{ uop.sourceFragment }}"</p>
            <pre v-if="uop.prefillHint" class="mt-3 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] text-amber-200">{{ formatJson(uop.prefillHint) }}</pre>
          </div>
        </section>

        <!-- Full Raw Response Collapsible -->
        <section class="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <button
            type="button"
            class="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
            @click="showFullJson = !showFullJson"
          >
            <span>Respuesta completa cruda de <code>processVoiceTransaction</code></span>
            <span>{{ showFullJson ? 'Ocultar' : 'Mostrar' }}</span>
          </button>
          <div v-if="showFullJson" class="border-t border-slate-100 p-4">
            <div class="mb-2 flex justify-end">
              <button
                type="button"
                class="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                @click="copyJson(response, 'full-response')"
              >
                {{ copiedKey === 'full-response' ? 'Copiado' : 'Copiar todo' }}
              </button>
            </div>
            <pre class="max-h-96 overflow-auto rounded-xl bg-slate-900 p-3 text-[11px] leading-relaxed text-slate-200">{{ formatJson(response) }}</pre>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, collection, getDocs } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { auth, db, functions } from '@/firebaseInit';
import { previewVoiceTransactions } from '@/services/voice/voicePreviewHydrator.js';

const PERU_BUSINESS_ID = '2a2272b5-d5a7-4035-8dc2-84131ab652b6';
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
const MAX_AUDIO_DURATION_SEC = 60;

const textPresets = [
  {
    label: 'Venta + Gasto (PERU)',
    text: 'Vendí 2 ceviches mero a Rosa por Yape y pagué 45 soles del recibo de agua con Yape',
  },
  {
    label: 'Compra materiales (fuera v1)',
    text: 'Compré 5 kilos de harina para producción por 30 soles en efectivo',
  },
  {
    label: 'Transferencia',
    text: 'Deposité 200 soles de caja al banco',
  },
];

const currentUser = ref(auth.currentUser);
const isEmulatorHost =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const businessId = ref(PERU_BUSINESS_ID);
const mode = ref('audio');
const textInput = ref(textPresets[0].text);

const loadingCatalog = ref(false);
const catalogLoaded = ref(false);
const catalogError = ref('');
const catalogMeta = ref({
  name: '',
  owner: '',
  businessType: null,
  industry: null,
  deliveryPlatforms: null,
  ownerSalaryAmount: null,
  voiceEnabled: false,
  voiceDailyLimit: 40,
});
const catalogMaps = ref({
  productsById: new Map(),
  clientsById: new Map(),
  suppliersById: new Map(),
  expensesById: new Map(),
});
const catalogCounts = ref({
  products: 0,
  clients: 0,
  suppliers: 0,
  expenses: 0,
});

// Audio state
const isRecording = ref(false);
const recordingElapsedSec = ref(0);
const audioBlob = ref(null);
const audioPreviewUrl = ref('');
const audioMeta = ref({
  bytes: 0,
  durationSec: 0,
  rawMimeType: '',
  normalizedMimeType: '',
});
let mediaRecorder = null;
let mediaStream = null;
let recordedChunks = [];
let recordTimer = null;
let recordStartedAt = 0;

// Call state
const processing = ref(false);
const submitError = ref('');
const response = ref(null);
const preview = ref(null);
const callWallMs = ref(0);
const activeTabs = ref({});
const showFullJson = ref(false);
const copiedKey = ref('');
let authUnsub = null;

const normalizeMime = (raw) => {
  const base = String(raw || '').split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4') return 'audio/m4a';
  return base || 'audio/webm';
};

const pickSupportedRecorderMime = () => {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) || '';
};

const canSubmit = computed(() => {
  if (processing.value || !currentUser.value || !businessId.value) return false;
  if (mode.value === 'text') {
    const len = textInput.value.trim().length;
    return len > 0 && len <= 2000;
  }
  return (
    Boolean(audioBlob.value) &&
    !isRecording.value &&
    audioMeta.value.bytes > 0 &&
    audioMeta.value.bytes <= MAX_AUDIO_BYTES &&
    audioMeta.value.durationSec > 0 &&
    audioMeta.value.durationSec <= MAX_AUDIO_DURATION_SEC
  );
});

const resetToPeru = () => {
  businessId.value = PERU_BUSINESS_ID;
  if (currentUser.value) {
    loadBusinessCatalog();
  }
};

const loadBusinessCatalog = async () => {
  if (!businessId.value || !currentUser.value) return;
  loadingCatalog.value = true;
  catalogError.value = '';
  try {
    const id = businessId.value;
    const [bizSnap, cfgSnap, profileSnap, prodSnap, cliSnap, supSnap, expSnap] = await Promise.all([
      getDoc(doc(db, `businesses/${id}`)),
      getDoc(doc(db, `businesses/${id}/settings/config`)),
      getDoc(doc(db, `businesses/${id}/settings/businessProfile`)),
      getDocs(collection(db, `businesses/${id}/products`)),
      getDocs(collection(db, `businesses/${id}/clients`)),
      getDocs(collection(db, `businesses/${id}/suppliers`)),
      getDocs(collection(db, `businesses/${id}/expenses`)),
    ]);

    const bizData = bizSnap.exists() ? bizSnap.data() || {} : {};
    const cfgData = cfgSnap.exists() ? cfgSnap.data() || {} : {};
    const profileData = profileSnap.exists() ? profileSnap.data() || {} : {};

    const productsById = new Map();
    prodSnap.forEach((d) => {
      const data = d.data() || {};
      const key = data.uuid || data.id || d.id;
      productsById.set(key, { id: d.id, uuid: data.uuid || d.id, ...data });
    });

    const clientsById = new Map();
    cliSnap.forEach((d) => {
      const data = d.data() || {};
      const key = data.uuid || data.id || d.id;
      clientsById.set(key, { id: d.id, uuid: data.uuid || d.id, ...data });
    });

    const suppliersById = new Map();
    supSnap.forEach((d) => {
      const data = d.data() || {};
      const key = data.uuid || data.id || d.id;
      suppliersById.set(key, { id: d.id, uuid: data.uuid || d.id, ...data });
    });

    const expensesById = new Map();
    expSnap.forEach((d) => {
      const data = d.data() || {};
      const key = data.uuid || data.id || d.id;
      expensesById.set(key, { id: d.id, uuid: data.uuid || d.id, ...data });
    });

    catalogMeta.value = {
      name: profileData.businessName || bizData.name || bizData.businessName || id,
      owner: bizData.owner || bizData.gerenteId || bizData.userId || bizData.createdBy || '',
      businessType: bizData.businessType || bizData.type || null,
      industry: bizData.industry || profileData.industry || null,
      deliveryPlatforms: Array.isArray(cfgData.deliveryPlatforms) && cfgData.deliveryPlatforms.length
        ? cfgData.deliveryPlatforms
        : null,
      ownerSalaryAmount: profileData.ownerSalaryAmount ?? bizData.ownerSalaryAmount ?? null,
      voiceEnabled: cfgData.voiceTransactionsEnabled === true,
      voiceDailyLimit:
        Number.isInteger(cfgData.voiceDailyLimit) && cfgData.voiceDailyLimit > 0
          ? cfgData.voiceDailyLimit
          : 40,
    };

    catalogMaps.value = { productsById, clientsById, suppliersById, expensesById };
    catalogCounts.value = {
      products: productsById.size,
      clients: clientsById.size,
      suppliers: suppliersById.size,
      expenses: expensesById.size,
    };
    catalogLoaded.value = true;
  } catch (err) {
    catalogLoaded.value = false;
    catalogError.value = `No se pudo leer el negocio en Firestore: ${err.message || err}`;
  } finally {
    loadingCatalog.value = false;
  }
};

const clearAudio = () => {
  if (audioPreviewUrl.value) {
    URL.revokeObjectURL(audioPreviewUrl.value);
  }
  audioBlob.value = null;
  audioPreviewUrl.value = '';
  audioMeta.value = { bytes: 0, durationSec: 0, rawMimeType: '', normalizedMimeType: '' };
};

const cleanupStream = () => {
  if (recordTimer) {
    clearInterval(recordTimer);
    recordTimer = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((track) => track.stop());
    mediaStream = null;
  }
};

const startRecording = async () => {
  submitError.value = '';
  clearAudio();
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const preferredMime = pickSupportedRecorderMime();
    recordedChunks = [];
    mediaRecorder = preferredMime
      ? new MediaRecorder(mediaStream, { mimeType: preferredMime })
      : new MediaRecorder(mediaStream);

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const elapsedSec = Math.max(0.5, (Date.now() - recordStartedAt) / 1000);
      const actualMime = mediaRecorder.mimeType || preferredMime || 'audio/webm';
      const blob = new Blob(recordedChunks, { type: actualMime });
      audioBlob.value = blob;
      audioPreviewUrl.value = URL.createObjectURL(blob);
      audioMeta.value = {
        bytes: blob.size,
        durationSec: Math.min(elapsedSec, 600),
        rawMimeType: actualMime,
        normalizedMimeType: normalizeMime(actualMime),
      };
      isRecording.value = false;
      cleanupStream();
    };

    recordStartedAt = Date.now();
    recordingElapsedSec.value = 0;
    mediaRecorder.start(250);
    isRecording.value = true;

    recordTimer = setInterval(() => {
      const elapsed = (Date.now() - recordStartedAt) / 1000;
      recordingElapsedSec.value = elapsed;
      if (elapsed >= MAX_AUDIO_DURATION_SEC) {
        stopRecording();
      }
    }, 200);
  } catch (err) {
    cleanupStream();
    isRecording.value = false;
    submitError.value = `No se pudo acceder al micrófono: ${err.message || err}`;
  }
};

const stopRecording = () => {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
};

const readAudioDuration = (objectUrl) =>
  new Promise((resolve) => {
    const el = new Audio();
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      resolve(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 1);
    };
    el.onerror = () => resolve(1);
    el.src = objectUrl;
  });

const inferMimeFromFile = (file) => {
  if (file.type) return file.type;
  const name = String(file.name || '').toLowerCase();
  if (name.endsWith('.m4a') || name.endsWith('.mp4')) return 'audio/mp4';
  if (name.endsWith('.mp3')) return 'audio/mpeg';
  if (name.endsWith('.ogg')) return 'audio/ogg';
  if (name.endsWith('.wav')) return 'audio/wav';
  return 'audio/webm';
};

const handleFileUpload = async (event) => {
  const file = event.target?.files?.[0];
  if (!file) return;
  submitError.value = '';
  clearAudio();
  const url = URL.createObjectURL(file);
  const durationSec = await readAudioDuration(url);
  const rawMime = inferMimeFromFile(file);
  audioBlob.value = file;
  audioPreviewUrl.value = url;
  audioMeta.value = {
    bytes: file.size,
    durationSec,
    rawMimeType: rawMime,
    normalizedMimeType: normalizeMime(rawMime),
  };
  event.target.value = '';
};

const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de audio.'));
    reader.readAsDataURL(blob);
  });

const submitToGemini = async () => {
  if (!canSubmit.value) return;
  processing.value = true;
  submitError.value = '';
  response.value = null;
  preview.value = null;
  activeTabs.value = {};

  try {
    if (!catalogLoaded.value) {
      await loadBusinessCatalog();
    }

    let payload;
    if (mode.value === 'audio') {
      const audioBase64 = await blobToBase64(audioBlob.value);
      payload = {
        businessId: businessId.value,
        modality: 'audio',
        audioBase64,
        mimeType: audioMeta.value.rawMimeType,
        durationSec: Number(audioMeta.value.durationSec.toFixed(2)),
      };
    } else {
      payload = {
        businessId: businessId.value,
        modality: 'text',
        text: textInput.value.trim(),
      };
    }

    const callable = httpsCallable(functions, 'processVoiceTransaction', { timeout: 65000 });
    const t0 = performance.now();
    const res = await callable(payload);
    callWallMs.value = Math.round(performance.now() - t0);

    const data = res.data;
    response.value = data;
    preview.value = previewVoiceTransactions(data.result, {
      businessId: businessId.value,
      businessType: catalogMeta.value.businessType,
      industry: catalogMeta.value.industry,
      deliveryPlatforms: catalogMeta.value.deliveryPlatforms,
      ownerSalaryAmount: catalogMeta.value.ownerSalaryAmount,
      productsById: catalogMaps.value.productsById,
      clientsById: catalogMaps.value.clientsById,
      suppliersById: catalogMaps.value.suppliersById,
      expensesById: catalogMaps.value.expensesById,
      user: currentUser.value,
    });
  } catch (err) {
    const code = err?.code ? `[${err.code}] ` : '';
    submitError.value = `${code}${err?.message || 'Error al procesar con Gemini.'}`;
  } finally {
    processing.value = false;
  }
};

const getActiveTab = (idx) => activeTabs.value[idx] || 'hydrated';
const setActiveTab = (idx, tab) => {
  activeTabs.value = { ...activeTabs.value, [idx]: tab };
};
const getTabData = (op, idx) => {
  const tab = getActiveTab(idx);
  if (tab === 'raw') return op.rawPayload;
  if (tab === 'voice') return op.voiceOperation;
  return op.hydratedPayload;
};

const formatJson = (val) => JSON.stringify(val, null, 2);
const formatBytes = (bytes) => {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};
const formatDuration = (sec) => `${Math.floor(sec)}s`;
const formatConfidence = (c) =>
  typeof c === 'number' && Number.isFinite(c) ? `${(c * 100).toFixed(0)}%` : 'N/A';
const money = (v) => Number(v || 0).toFixed(2);

const statusBadgeClass = (status) => {
  if (status === 'ok') return 'bg-emerald-100 text-emerald-800';
  if (status === 'needs_clarification') return 'bg-amber-100 text-amber-800';
  if (status === 'inaudible') return 'bg-rose-100 text-rose-800';
  return 'bg-slate-200 text-slate-700';
};

const typeBadgeClass = (type) => {
  if (type === 'income') return 'bg-emerald-100 text-emerald-800';
  if (type === 'expense') return 'bg-rose-100 text-rose-800';
  if (type === 'transfer') return 'bg-indigo-100 text-indigo-800';
  return 'bg-slate-200 text-slate-700';
};

const typeLabel = (type) => {
  if (type === 'income') return 'Venta / Ingreso';
  if (type === 'expense') return 'Gasto / Egreso';
  if (type === 'transfer') return 'Transferencia';
  return type;
};

const copyJson = async (value, key) => {
  try {
    await navigator.clipboard.writeText(formatJson(value));
    copiedKey.value = key;
    setTimeout(() => {
      if (copiedKey.value === key) copiedKey.value = '';
    }, 1500);
  } catch {
    // ignore clipboard errors
  }
};

watch(currentUser, (user) => {
  if (user && businessId.value) {
    loadBusinessCatalog();
  }
});

onMounted(() => {
  authUnsub = onAuthStateChanged(auth, (user) => {
    currentUser.value = user;
  });
  if (currentUser.value) {
    loadBusinessCatalog();
  }
});

onBeforeUnmount(() => {
  if (authUnsub) authUnsub();
  cleanupStream();
  clearAudio();
});
</script>
