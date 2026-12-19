<template>
  <div class="min-h-screen bg-wala-paper text-wala-ink">
    <!-- Top Bar -->
    <header class="sticky top-0 z-20 border-b border-wala-divider bg-wala-surface/95 backdrop-blur">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div class="flex items-center gap-3">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-wala-system text-wala-surface">
            <Microphone class="h-5 w-5" />
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="font-display text-base font-bold leading-tight text-wala-ink sm:text-lg">
                Pruebas de Voz WALA
              </h1>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                :class="
                  allowRealEmulatorSave && isEmulatorHost
                    ? 'bg-wala-out-soft text-wala-out border border-wala-out/30'
                    : 'bg-wala-highlight text-wala-ink border border-wala-divider'
                "
              >
                {{
                  allowRealEmulatorSave && isEmulatorHost
                    ? 'Guardado en emulador ACTIVO'
                    : 'Solo preview · NO guarda en Firestore'
                }}
              </span>
            </div>
            <p class="text-xs text-wala-ink-muted">
              End-to-end: <code class="font-mono">useVoiceRecorder</code> → <code class="font-mono">useVoiceTransactionHydrator</code> → Fase 0
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 text-xs">
          <span
            v-if="isEmulatorHost"
            class="rounded-full border border-wala-in/30 bg-wala-in-soft px-2.5 py-1 font-medium text-wala-in"
          >
            Emuladores locales
          </span>
          <span
            v-if="currentUser"
            class="max-w-[200px] truncate rounded-full border border-wala-divider bg-wala-muted px-2.5 py-1 font-medium text-wala-ink-secondary"
            :title="currentUser.email || currentUser.uid"
          >
            {{ currentUser.email || currentUser.uid }}
          </span>
          <router-link
            v-else
            to="/auth/login"
            class="wala-focus rounded-xl bg-wala-primary px-3 py-1.5 font-semibold text-wala-surface hover:bg-wala-primary-hover"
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
        class="rounded-2xl border border-wala-divider bg-wala-highlight p-4 text-sm text-wala-ink"
      >
        <p class="font-semibold">Debes iniciar sesión para invocar <code class="font-mono">processVoiceTransaction</code>.</p>
        <p class="mt-1 text-xs text-wala-ink-secondary">
          Inicia sesión con el usuario dueño de <strong>PERU</strong> en
          <router-link to="/auth/login" class="font-semibold underline">/auth/login</router-link>
          y luego vuelve a <code class="font-mono">/pruebasvoz</code>.
        </p>
      </div>

      <!-- Target Business & Emulator Save Toggle -->
      <section class="rounded-2xl border border-wala-divider bg-wala-surface p-4 sm:p-5">
        <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div class="flex-1 space-y-2">
            <label for="businessIdInput" class="block text-xs font-semibold uppercase tracking-wide text-wala-ink-muted">
              Negocio objetivo (Firestore)
            </label>
            <div class="flex flex-wrap items-center gap-2">
              <input
                id="businessIdInput"
                v-model.trim="businessId"
                type="text"
                data-preserve-case="true"
                class="wala-focus w-full max-w-md rounded-xl border border-wala-divider bg-wala-paper px-3 py-2 font-mono text-xs text-wala-ink"
                placeholder="businessId"
              />
              <button
                type="button"
                class="wala-focus rounded-xl border border-wala-divider bg-wala-surface px-3 py-2 text-xs font-semibold text-wala-ink hover:bg-wala-muted disabled:opacity-50"
                :disabled="loadingCatalog || !currentUser || !businessId"
                @click="loadBusinessCatalog"
              >
                {{ loadingCatalog ? 'Cargando...' : 'Recargar catálogo' }}
              </button>
              <button
                type="button"
                class="wala-focus rounded-xl border border-wala-system/30 bg-wala-system-soft px-3 py-2 text-xs font-semibold text-wala-system hover:opacity-90"
                @click="resetToPeru"
              >
                Usar PERU
              </button>
            </div>
          </div>

          <div v-if="catalogLoaded" class="flex flex-wrap items-center gap-2 text-xs">
            <span class="rounded-lg border border-wala-divider bg-wala-muted px-2.5 py-1 font-semibold text-wala-ink">
              {{ catalogMeta.name || 'Sin nombre' }}
            </span>
            <span
              class="rounded-lg border px-2.5 py-1 font-semibold"
              :class="
                catalogMeta.voiceEnabled
                  ? 'border-wala-in/30 bg-wala-in-soft text-wala-in'
                  : 'border-wala-out/30 bg-wala-out-soft text-wala-out'
              "
            >
              flag: {{ catalogMeta.voiceEnabled }}
            </span>
            <span class="rounded-lg border border-wala-divider bg-wala-muted px-2.5 py-1 font-mono tabular-nums text-wala-ink-secondary">
              {{ catalogCounts.products }}P · {{ catalogCounts.clients }}C · {{ catalogCounts.suppliers }}S · {{ catalogCounts.expenses }}G
            </span>
          </div>
        </div>

        <!-- Emulator real save switch (off by default) -->
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-wala-divider/70 pt-3">
          <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-wala-ink">
            <input
              v-model="allowRealEmulatorSave"
              type="checkbox"
              :disabled="!isEmulatorHost"
              class="h-4 w-4 rounded border-wala-divider accent-wala-primary disabled:opacity-50"
            />
            <span>Permitir guardado real en emulador</span>
          </label>
          <span class="text-[11px] text-wala-ink-muted">
            {{
              isEmulatorHost
                ? 'Apagado por defecto. Actívalo solo para probar confirmAndSaveSelected() contra emuladores locales.'
                : 'Deshabilitado fuera de localhost/emuladores por seguridad.'
            }}
          </span>
        </div>

        <p v-if="catalogError" class="mt-3 rounded-xl border border-wala-out/30 bg-wala-out-soft px-3 py-2 text-xs text-wala-out">
          {{ catalogError }}
        </p>
        <p
          v-else-if="catalogLoaded && catalogMeta.owner && currentUser && catalogMeta.owner !== currentUser.uid"
          class="mt-3 rounded-xl border border-wala-divider bg-wala-highlight px-3 py-2 text-xs text-wala-ink"
        >
          Aviso: el usuario actual (<code class="font-mono">{{ currentUser.uid }}</code>) no es el <code class="font-mono">owner</code> principal (<code class="font-mono">{{ catalogMeta.owner }}</code>).
        </p>
      </section>

      <!-- Capture & Submit Card -->
      <section class="rounded-2xl border border-wala-divider bg-wala-surface p-4 sm:p-5">
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div class="inline-flex rounded-xl border border-wala-divider bg-wala-muted p-1">
            <button
              type="button"
              class="wala-focus rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
              :class="mode === 'audio' ? 'bg-wala-surface text-wala-ink' : 'text-wala-ink-muted hover:text-wala-ink'"
              @click="mode = 'audio'"
            >
              Audio (micrófono / archivo)
            </button>
            <button
              type="button"
              class="wala-focus rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
              :class="mode === 'text' ? 'bg-wala-surface text-wala-ink' : 'text-wala-ink-muted hover:text-wala-ink'"
              @click="mode = 'text'"
            >
              Texto dictado
            </button>
          </div>
          <span class="font-mono text-xs tabular-nums text-wala-ink-muted">
            ≤ 60 s · ≤ 2 MB · ≤ 2000 chars
          </span>
        </div>

        <!-- AUDIO MODE -->
        <div v-if="mode === 'audio'" class="space-y-4">
          <div class="flex flex-wrap items-center gap-3">
            <button
              v-if="!recorder.isRecording.value"
              type="button"
              class="wala-focus inline-flex items-center gap-2 rounded-xl bg-wala-primary px-5 py-3 text-sm font-semibold text-wala-surface hover:bg-wala-primary-hover disabled:opacity-50"
              :disabled="isProcessing || recorder.status.value === 'requesting_permission'"
              @click="handleStartRecording"
            >
              <Microphone class="h-4 w-4" />
              {{ recorder.status.value === 'requesting_permission' ? 'Solicitando micrófono...' : 'Grabar audio' }}
            </button>
            <template v-else>
              <button
                type="button"
                class="wala-focus inline-flex items-center gap-2 rounded-xl bg-wala-out px-5 py-3 text-sm font-semibold text-wala-surface hover:opacity-90"
                @click="handleStopRecording"
              >
                <Square class="h-4 w-4" />
                <span class="font-mono tabular-nums">
                  Detener ({{ formatClock(recorder.durationSec.value) }} / 01:00)
                </span>
              </button>
              <button
                type="button"
                class="wala-focus inline-flex items-center gap-1.5 rounded-xl border border-wala-divider bg-wala-surface px-3.5 py-2.5 text-xs font-semibold text-wala-ink-secondary hover:bg-wala-muted"
                @click="handleCancelRecording"
              >
                <Xmark class="h-4 w-4" />
                Cancelar
              </button>
            </template>

            <label class="wala-focus cursor-pointer rounded-xl border border-wala-divider bg-wala-surface px-4 py-3 text-xs font-semibold text-wala-ink hover:bg-wala-muted">
              Subir archivo (.m4a/.mp3/.webm/.wav/.ogg)
              <input
                type="file"
                accept="audio/webm,audio/mp4,audio/m4a,audio/mpeg,audio/mp3,audio/ogg,audio/wav,.m4a,.mp3,.webm,.wav,.ogg"
                class="hidden"
                @change="handleFileUpload"
              />
            </label>

            <button
              v-if="hasAudioReady && !recorder.isRecording.value"
              type="button"
              class="wala-focus rounded-xl px-3 py-2 text-xs font-medium text-wala-ink-muted hover:bg-wala-muted hover:text-wala-ink"
              @click="clearAudioState"
            >
              Limpiar audio
            </button>
          </div>

          <!-- Live Level Meter -->
          <div
            v-if="recorder.isRecording.value"
            class="space-y-2 rounded-xl border border-wala-divider bg-wala-paper p-3"
          >
            <div class="flex items-center justify-between text-xs">
              <span class="font-medium text-wala-ink-secondary">Nivel de voz</span>
              <span
                class="font-mono tabular-nums font-semibold"
                :class="recorder.isNearLimit.value ? 'text-wala-out' : 'text-wala-ink-muted'"
              >
                {{ formatClock(recorder.durationSec.value) }} / 01:00
                <template v-if="recorder.isNearLimit.value"> · ¡Quedan {{ Math.ceil(recorder.remainingSec.value) }}s!</template>
              </span>
            </div>
            <div class="h-2.5 w-full overflow-hidden rounded-full bg-wala-muted">
              <div
                class="h-full rounded-full transition-all duration-100"
                :class="recorder.isNearLimit.value ? 'bg-wala-out' : 'bg-wala-system'"
                :style="{ width: `${Math.max(4, Math.round(recorder.audioLevel.value * 100))}%` }"
              />
            </div>
          </div>

          <!-- Recorder Error Banner -->
          <div
            v-if="recorder.error.value"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-wala-out/30 bg-wala-out-soft px-3.5 py-2.5 text-xs text-wala-out"
          >
            <span>{{ recorder.error.value.userMessage }}</span>
            <button
              v-if="recorder.error.value.fallbackToTextRecommended"
              type="button"
              class="wala-focus rounded-lg border border-wala-out/40 bg-wala-surface px-2.5 py-1 font-semibold text-wala-out hover:bg-wala-muted"
              @click="mode = 'text'"
            >
              Cambiar a texto
            </button>
          </div>

          <!-- Recorded / Uploaded Preview -->
          <div
            v-if="audioPreviewUrl && !recorder.isRecording.value"
            class="space-y-2 rounded-xl border border-wala-divider bg-wala-paper p-3"
          >
            <audio :src="audioPreviewUrl" controls class="w-full" />
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-wala-ink-secondary">
              <span>Duración: <strong class="font-mono tabular-nums">{{ audioMeta.durationSec.toFixed(2) }} s</strong></span>
              <span>Tamaño: <strong class="font-mono tabular-nums">{{ formatBytes(audioMeta.bytes) }}</strong></span>
              <span>MIME cliente: <code class="rounded bg-wala-muted px-1 font-mono">{{ audioMeta.rawMimeType || 'auto' }}</code></span>
              <span>MIME normalizado: <code class="rounded bg-wala-system-soft px-1 font-mono text-wala-system">{{ audioMeta.normalizedMimeType }}</code></span>
              <span v-if="audioMeta.autoStopped" class="font-semibold text-wala-out">Detenido automáticamente a los 60s</span>
            </div>
          </div>
        </div>

        <!-- TEXT MODE -->
        <div v-else class="space-y-3">
          <textarea
            v-model="textInput"
            rows="3"
            maxlength="2000"
            data-preserve-case="true"
            class="wala-focus w-full rounded-xl border border-wala-divider bg-wala-paper p-3 text-sm text-wala-ink"
            placeholder="Ejemplo: Vendí 2 ceviches mero a Rosa por Yape y pagué 45 soles del recibo de agua con Yape"
          />
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="preset in textPresets"
                :key="preset.label"
                type="button"
                class="wala-focus rounded-lg border border-wala-divider bg-wala-paper px-2.5 py-1 text-[11px] font-medium text-wala-ink-secondary hover:bg-wala-muted"
                @click="textInput = preset.text"
              >
                {{ preset.label }}
              </button>
            </div>
            <span class="font-mono text-[11px] tabular-nums text-wala-ink-muted">{{ textInput.length }} / 2000</span>
          </div>
        </div>

        <!-- Submit Row -->
        <div class="mt-4 flex flex-wrap items-center gap-3 border-t border-wala-divider/70 pt-4">
          <button
            type="button"
            class="wala-focus inline-flex items-center gap-2 rounded-xl bg-wala-system px-5 py-2.5 text-sm font-semibold text-wala-surface hover:bg-wala-system-hover disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canSubmit"
            @click="submitToHydrator"
          >
            <Refresh v-if="isProcessing" class="wala-spin h-4 w-4" />
            <SendDiagonal v-else class="h-4 w-4" />
            {{ isProcessing ? 'Procesando con Gemini...' : 'Procesar y evaluar semáforo' }}
          </button>

          <p
            v-if="submitLocalError || hydrator.error.value?.userMessage"
            class="rounded-xl border border-wala-out/30 bg-wala-out-soft px-3 py-2 text-xs font-medium text-wala-out"
          >
            {{ submitLocalError || hydrator.error.value?.userMessage }}
          </p>
        </div>
      </section>

      <!-- Results from useVoiceTransactionHydrator -->
      <template v-if="hydrator.lastMeta.value || hydrator.draftItems.value.length || hydrator.unsupportedItems.value.length">
        <!-- Metrics Strip -->
        <section v-if="hydrator.lastMeta.value" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Modelo final</p>
            <p class="mt-1 truncate font-mono text-xs font-bold text-wala-ink">
              {{ hydrator.lastMeta.value.finalModel || hydrator.lastMeta.value.modelId || 'N/A' }}
            </p>
            <p class="text-[11px] text-wala-ink-muted">thinking: <code class="font-mono">{{ hydrator.lastMeta.value.thinkingLevel }}</code></p>
          </div>
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Fallback</p>
            <p
              class="mt-1 text-xs font-bold"
              :class="hydrator.lastMeta.value.escalated ? 'text-wala-ink' : 'text-wala-in'"
            >
              {{ hydrator.lastMeta.value.escalated ? 'ESCALADO' : 'Directo' }}
            </p>
            <p v-if="hydrator.lastMeta.value.escalationReasons?.length" class="truncate text-[10px] text-wala-ink-muted">
              {{ hydrator.lastMeta.value.escalationReasons.join(', ') }}
            </p>
          </div>
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Latencia</p>
            <p class="mt-1 font-mono text-xs font-bold tabular-nums text-wala-ink">
              {{ Math.round(hydrator.lastMeta.value.latencyMs || 0) }} ms
            </p>
            <p class="font-mono text-[11px] tabular-nums text-wala-ink-muted">wall: {{ callWallMs }} ms</p>
          </div>
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Tokens</p>
            <p class="mt-1 font-mono text-xs font-bold tabular-nums text-wala-ink">
              {{ hydrator.lastMeta.value.usage?.totalTokens ?? 0 }}
            </p>
            <p class="font-mono text-[10px] tabular-nums text-wala-ink-muted">
              in {{ hydrator.lastMeta.value.usage?.inputTokens ?? 0 }} · out {{ hydrator.lastMeta.value.usage?.outputTokens ?? 0 }}
            </p>
          </div>
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Costo est.</p>
            <p class="mt-1 font-mono text-xs font-bold tabular-nums text-wala-ink">
              ${{ Number(hydrator.lastMeta.value.estimatedCostUsd || 0).toFixed(6) }}
            </p>
            <p class="text-[11px] text-wala-ink-muted">USD / llamada</p>
          </div>
          <div class="rounded-2xl border border-wala-divider bg-wala-surface p-3">
            <p class="text-[11px] font-medium uppercase text-wala-ink-muted">Cuota hoy</p>
            <p class="mt-1 font-mono text-xs font-bold tabular-nums text-wala-ink">
              {{ hydrator.quotaRemaining.value ?? '—' }} / {{ hydrator.quotaLimit.value ?? '—' }}
            </p>
            <p class="font-mono text-[11px] text-wala-ink-muted">{{ hydrator.dayKey.value || 'sesión' }}</p>
          </div>
        </section>

        <!-- Transcript -->
        <section class="rounded-2xl border border-wala-divider bg-wala-surface p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs font-semibold uppercase tracking-wide text-wala-ink-muted">Transcripción</span>
              <span class="rounded-full border border-wala-divider bg-wala-muted px-2.5 py-0.5 text-[11px] font-semibold text-wala-ink">
                status: {{ hydrator.voiceStatus.value }}
              </span>
              <span class="rounded-full border border-wala-divider bg-wala-paper px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-wala-ink-secondary">
                conf: {{ formatConfidence(hydrator.overallConfidence.value) }}
              </span>
            </div>
            <div class="flex flex-wrap gap-2 text-xs">
              <span class="rounded-full border border-wala-in/30 bg-wala-in-soft px-2.5 py-0.5 font-semibold text-wala-in">
                {{ hydrator.readyCount.value }} listas
              </span>
              <span
                v-if="hydrator.needsInputCount.value > 0"
                class="rounded-full border border-wala-divider bg-wala-highlight px-2.5 py-0.5 font-semibold text-wala-ink"
              >
                {{ hydrator.needsInputCount.value }} falta dato
              </span>
              <span
                v-if="hydrator.blockedCount.value > 0"
                class="rounded-full border border-wala-out/30 bg-wala-out-soft px-2.5 py-0.5 font-semibold text-wala-out"
              >
                {{ hydrator.blockedCount.value }} bloqueadas
              </span>
            </div>
          </div>
          <p class="mt-2 rounded-xl border border-wala-divider/70 bg-wala-paper px-3.5 py-2.5 text-sm font-medium text-wala-ink">
            {{ hydrator.transcript.value || '(sin transcripción)' }}
          </p>
        </section>

        <!-- Batch Balance Deficit Warning -->
        <div
          v-if="allowRealEmulatorSave && !hydrator.batchBalanceValidation.value.valid"
          class="rounded-2xl border border-wala-out/40 bg-wala-out-soft p-3 text-xs text-wala-out"
        >
          <strong>Saldo acumulado insuficiente en el lote:</strong>
          <ul class="mt-1 list-disc pl-5">
            <li v-for="(d, dIdx) in hydrator.batchBalanceValidation.value.deficits" :key="dIdx">
              Operación #{{ d.operationIndex }} ({{ d.account === 'cash' ? 'Efectivo' : 'Banco' }}): requiere S/ {{ money(d.required) }}, disponible S/ {{ money(d.available) }} (faltan S/ {{ money(d.deficit) }}).
            </li>
          </ul>
        </div>

        <!-- Emulator Save Action Bar -->
        <section
          v-if="allowRealEmulatorSave && isEmulatorHost && hydrator.draftItems.value.length > 0"
          class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-wala-divider bg-wala-surface p-4"
        >
          <div class="text-xs text-wala-ink-secondary">
            <strong>{{ hydrator.selectedDraftItems.value.length }}</strong> seleccionadas ·
            <span v-if="hydrator.lastSaveReport.value" class="font-mono tabular-nums">
              Último guardado: {{ hydrator.lastSaveReport.value.succeededCount }} ok / {{ hydrator.lastSaveReport.value.failedCount }} error
            </span>
            <span v-else>Re-hidratación local instantánea (0 llamadas extra a Gemini).</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <button
              v-if="hydrator.hasFailedItems.value"
              type="button"
              class="wala-focus rounded-xl border border-wala-out/40 bg-wala-out-soft px-4 py-2 text-xs font-semibold text-wala-out hover:opacity-90"
              :disabled="hydrator.status.value === 'saving'"
              @click="hydrator.retryFailedItems()"
            >
              Reintentar fallidos
            </button>
            <button
              type="button"
              class="wala-focus rounded-xl bg-wala-primary px-4 py-2 text-xs font-semibold text-wala-surface hover:bg-wala-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!hydrator.canConfirmSave.value"
              @click="hydrator.confirmAndSaveSelected()"
            >
              {{ hydrator.status.value === 'saving' ? 'Guardando...' : 'Guardar seleccionadas en emulador' }}
            </button>
          </div>
        </section>

        <!-- Draft Cards -->
        <section class="space-y-4">
          <article
            v-for="(op, idx) in hydrator.draftItems.value"
            :key="op.id"
            class="overflow-hidden rounded-2xl border border-wala-divider bg-wala-surface"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-wala-divider/70 bg-wala-paper px-4 py-3">
              <div class="flex flex-wrap items-center gap-2">
                <input
                  v-if="allowRealEmulatorSave && isEmulatorHost && op.saveStatus !== 'saved'"
                  type="checkbox"
                  :checked="op.selected"
                  class="h-4 w-4 rounded border-wala-divider accent-wala-primary"
                  @change="hydrator.toggleDraftSelection(idx)"
                />
                <span class="rounded-lg bg-wala-ink px-2 py-0.5 font-mono text-[11px] font-bold text-wala-surface">
                  #{{ op.operationIndex }}
                </span>
                <span
                  class="rounded-lg px-2 py-0.5 text-xs font-bold uppercase"
                  :class="typeBadgeClass(op.type)"
                >
                  {{ typeLabel(op.type) }}
                </span>
                <span class="font-mono text-sm font-bold tabular-nums text-wala-ink">
                  S/ {{ money(op.hydratedPayload?.amount) }}
                </span>
              </div>
              <div class="flex items-center gap-2">
                <span
                  v-if="op.saveStatus === 'saved'"
                  class="rounded-full border border-wala-in/30 bg-wala-in-soft px-2.5 py-0.5 text-[11px] font-semibold text-wala-in"
                >
                  GUARDADA
                </span>
                <span
                  v-else
                  class="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  :class="readinessBadgeClass(op.readiness)"
                >
                  {{ readinessLabel(op.readiness) }}
                </span>
              </div>
            </div>

            <div class="space-y-3 p-4">
              <p class="text-xs text-wala-ink-muted">
                Fragmento: <span class="italic text-wala-ink-secondary">"{{ op.sourceFragment }}"</span>
              </p>

              <!-- Block Reasons -->
              <div
                v-if="op.blockReasons?.length"
                class="rounded-xl border border-wala-out/30 bg-wala-out-soft p-3 text-xs text-wala-out"
              >
                <p class="font-semibold">Bloqueos:</p>
                <ul class="mt-1 list-disc pl-4">
                  <li v-for="(br, bIdx) in op.blockReasons" :key="bIdx">{{ br.message }}</li>
                </ul>
              </div>

              <!-- Quick Inline Test Fixes -->
              <div
                v-if="op.inlineFixes?.length && op.saveStatus !== 'saved'"
                class="space-y-2.5 rounded-xl border border-wala-divider bg-wala-highlight/50 p-3"
              >
                <p class="text-[11px] font-bold uppercase tracking-wide text-wala-ink">
                  Resolución inline de prueba (0 llamadas extra a Gemini)
                </p>
                <div
                  v-for="(fix, fIdx) in op.inlineFixes"
                  :key="`${fix.type}-${fix.field}-${fIdx}`"
                  class="space-y-1.5 border-t border-wala-divider/60 pt-2 first:border-t-0 first:pt-0"
                >
                  <p class="text-xs font-semibold text-wala-ink">{{ fix.label }}</p>
                  <p class="text-[11px] text-wala-ink-secondary">{{ fix.message }}</p>

                  <!-- Payment method chips -->
                  <div v-if="fix.type === 'payment_method'" class="flex flex-wrap gap-1.5">
                    <button
                      v-for="opt in fix.options"
                      :key="opt.value"
                      type="button"
                      class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                      @click="applyQuickFix(idx, fix, opt)"
                    >
                      {{ opt.label }}
                    </button>
                  </div>

                  <!-- Paylabor / Overhead / Transfer direction -->
                  <div v-else-if="fix.type === 'paylabor' || fix.type === 'overhead_usage' || fix.type === 'transfer_direction'" class="flex flex-wrap gap-1.5">
                    <button
                      v-for="(opt, oIdx) in fix.options"
                      :key="oIdx"
                      type="button"
                      class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                      @click="applyQuickFix(idx, fix, opt)"
                    >
                      {{ opt.label }}
                    </button>
                  </div>

                  <!-- Stock confirm -->
                  <label v-else-if="fix.type === 'stock_confirm'" class="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-wala-ink">
                    <input
                      type="checkbox"
                      class="h-4 w-4 accent-wala-primary"
                      @change="hydrator.patchDraftItem(idx, { stockConfirm: { itemIndex: fix.itemIndex, proceedAnyway: $event.target.checked } })"
                    />
                    Confirmar venta igual (descontar hasta 0)
                  </label>

                  <!-- Delivery address -->
                  <div v-else-if="fix.type === 'delivery_address'" class="flex gap-2">
                    <input
                      type="text"
                      data-preserve-case="true"
                      :value="fix.currentValue || ''"
                      placeholder="Ej. Av. Larco 450, Miraflores"
                      class="wala-focus flex-1 rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1.5 text-xs text-wala-ink"
                      @change="hydrator.patchDraftItem(idx, { deliveryAddress: $event.target.value })"
                    />
                  </div>

                  <!-- Numeric price / amount -->
                  <div v-else-if="fix.type === 'item_price' || fix.type === 'margin_adjust' || fix.type === 'amount'" class="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      :value="fix.currentValue || ''"
                      class="wala-focus w-28 rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1.5 font-mono text-xs tabular-nums text-wala-ink"
                      @change="applyQuickFix(idx, fix, Number($event.target.value))"
                    />
                    <button
                      v-if="fix.floorPrice"
                      type="button"
                      class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                      @click="applyQuickFix(idx, fix, Number(fix.floorPrice))"
                    >
                      Usar piso S/ {{ money(fix.floorPrice) }}
                    </button>
                  </div>

                  <!-- Product / Client / Supplier candidates -->
                  <div v-else-if="fix.candidates?.length" class="flex flex-wrap gap-1.5">
                    <button
                      v-for="cand in fix.candidates"
                      :key="cand.productId || cand.id"
                      type="button"
                      class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                      @click="applyQuickFix(idx, fix, cand)"
                    >
                      {{ cand.description || cand.name }}
                    </button>
                  </div>

                  <!-- Low confidence review -->
                  <button
                    v-else-if="fix.type === 'low_confidence'"
                    type="button"
                    class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                    @click="hydrator.patchDraftItem(idx, { confidenceReviewed: true })"
                  >
                    Los datos se ven bien
                  </button>
                </div>
              </div>

              <!-- Save Error -->
              <p v-if="op.saveError" class="rounded-xl border border-wala-out/30 bg-wala-out-soft px-3 py-2 text-xs text-wala-out">
                Error al guardar: {{ op.saveError }}
              </p>

              <!-- JSON Schema Tabs -->
              <div class="border-t border-wala-divider/60 pt-3">
                <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div class="inline-flex flex-wrap gap-1 rounded-lg border border-wala-divider bg-wala-muted p-1">
                    <button
                      type="button"
                      class="wala-focus rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'hydrated' ? 'bg-wala-surface text-wala-ink' : 'text-wala-ink-muted hover:text-wala-ink'"
                      @click="setActiveTab(idx, 'hydrated')"
                    >
                      1. Esquema Final (Fase 0)
                    </button>
                    <button
                      type="button"
                      class="wala-focus rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'raw' ? 'bg-wala-surface text-wala-ink' : 'text-wala-ink-muted hover:text-wala-ink'"
                      @click="setActiveTab(idx, 'raw')"
                    >
                      2. Payload Crudo → Fase 0
                    </button>
                    <button
                      type="button"
                      class="wala-focus rounded-md px-2.5 py-1 text-[11px] font-semibold transition"
                      :class="getActiveTab(idx) === 'voice' ? 'bg-wala-surface text-wala-ink' : 'text-wala-ink-muted hover:text-wala-ink'"
                      @click="setActiveTab(idx, 'voice')"
                    >
                      3. Salida Gemini v1.0
                    </button>
                  </div>
                  <button
                    type="button"
                    class="wala-focus rounded-lg border border-wala-divider px-2.5 py-1 text-[11px] font-medium text-wala-ink-secondary hover:bg-wala-muted"
                    @click="copyJson(getTabData(op, idx), `op-${idx}-${getActiveTab(idx)}`)"
                  >
                    {{ copiedKey === `op-${idx}-${getActiveTab(idx)}` ? 'Copiado' : 'Copiar JSON' }}
                  </button>
                </div>
                <pre class="max-h-80 overflow-auto rounded-xl border border-wala-divider bg-wala-ink p-3 font-mono text-[11px] leading-relaxed text-wala-in-soft">{{ formatJson(getTabData(op, idx)) }}</pre>
              </div>
            </div>
          </article>

          <!-- Unsupported Operations -->
          <div
            v-for="(uop, uIdx) in hydrator.unsupportedItems.value"
            :key="`unsup-${uIdx}`"
            class="rounded-2xl border border-wala-divider bg-wala-highlight p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <span class="rounded-lg bg-wala-ink px-2 py-0.5 text-[11px] font-bold text-wala-surface">
                  Fuera de v1
                </span>
                <code class="rounded bg-wala-surface px-2 py-0.5 font-mono text-xs font-semibold text-wala-ink">{{ uop.reason }}</code>
              </div>
              <button
                type="button"
                class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-3 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
                @click="hydrator.openUnsupportedInManualWizard(uIdx)"
              >
                Completar manualmente
              </button>
            </div>
            <p class="mt-2 text-sm font-semibold text-wala-ink">{{ uop.summary }}</p>
            <p class="mt-0.5 text-xs italic text-wala-ink-secondary">"{{ uop.sourceFragment }}"</p>
            <pre v-if="uop.prefillHint" class="mt-3 max-h-48 overflow-auto rounded-xl bg-wala-ink p-3 font-mono text-[11px] text-wala-highlight">{{ formatJson(uop.prefillHint) }}</pre>
          </div>
        </section>

        <!-- Full Raw Response Collapsible -->
        <section v-if="lastRawResponse" class="rounded-2xl border border-wala-divider bg-wala-surface">
          <button
            type="button"
            class="wala-focus flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left text-xs font-semibold text-wala-ink-secondary hover:bg-wala-paper"
            @click="showFullJson = !showFullJson"
          >
            <span>Respuesta completa cruda de <code class="font-mono">processVoiceTransaction</code></span>
            <span>{{ showFullJson ? 'Ocultar' : 'Mostrar' }}</span>
          </button>
          <div v-if="showFullJson" class="border-t border-wala-divider/70 p-4">
            <div class="mb-2 flex justify-end">
              <button
                type="button"
                class="wala-focus rounded-lg border border-wala-divider px-2.5 py-1 text-[11px] font-medium text-wala-ink-secondary hover:bg-wala-muted"
                @click="copyJson(lastRawResponse, 'full-response')"
              >
                {{ copiedKey === 'full-response' ? 'Copiado' : 'Copiar todo' }}
              </button>
            </div>
            <pre class="max-h-96 overflow-auto rounded-xl bg-wala-ink p-3 font-mono text-[11px] leading-relaxed text-wala-paper">{{ formatJson(lastRawResponse) }}</pre>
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
import { Microphone, Square, Xmark, Refresh, SendDiagonal } from '@iconoir/vue';
import { auth, db } from '@/firebaseInit';
import { useVoiceRecorder, blobToPureBase64 } from '@/composables/useVoiceRecorder.js';
import { useVoiceTransactionHydrator } from '@/composables/useVoiceTransactionHydrator.js';
import { normalizeVoiceAudioMimeType } from '@/services/voice/voiceTransactionApi.js';

const PERU_BUSINESS_ID = '2a2272b5-d5a7-4035-8dc2-84131ab652b6';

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
const allowRealEmulatorSave = ref(false);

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

// Audio state (recorded via composable or uploaded file for testing)
const uploadedAudio = ref(null);
const audioPreviewUrl = ref('');
const submitLocalError = ref('');
const lastRawResponse = ref(null);
const callWallMs = ref(0);
const activeTabs = ref({});
const showFullJson = ref(false);
const copiedKey = ref('');
let authUnsub = null;

const recorder = useVoiceRecorder({
  onAutoStop(result) {
    if (result?.blob) {
      replacePreviewUrl(result.blob);
    }
  },
});

const hydrator = useVoiceTransactionHydrator({
  businessId,
  async loadContext(targetBizId) {
    if (!catalogLoaded.value || targetBizId !== businessId.value) {
      await loadBusinessCatalog();
    }
    return {
      businessId: targetBizId,
      businessType: catalogMeta.value.businessType,
      industry: catalogMeta.value.industry,
      deliveryPlatforms: catalogMeta.value.deliveryPlatforms,
      ownerSalaryAmount: catalogMeta.value.ownerSalaryAmount,
      productsById: catalogMaps.value.productsById,
      clientsById: catalogMaps.value.clientsById,
      suppliersById: catalogMaps.value.suppliersById,
      expensesById: catalogMaps.value.expensesById,
      user: currentUser.value,
      userId: currentUser.value?.uid || null,
      registeredBy: currentUser.value?.email || currentUser.value?.uid || null,
    };
  },
});

const activeAudioData = computed(() => uploadedAudio.value || recorder.lastResult.value || null);
const hasAudioReady = computed(() => Boolean(activeAudioData.value));
const audioMeta = computed(() => {
  const data = activeAudioData.value;
  if (!data) {
    return { bytes: 0, durationSec: 0, rawMimeType: '', normalizedMimeType: '', autoStopped: false };
  }
  return {
    bytes: data.bytes || 0,
    durationSec: data.durationSec || 0,
    rawMimeType: data.rawMimeType || '',
    normalizedMimeType: data.mimeType || '',
    autoStopped: Boolean(data.autoStopped),
  };
});

const isProcessing = computed(
  () => hydrator.status.value === 'processing' || recorder.status.value === 'processing_audio'
);

const canSubmit = computed(() => {
  if (isProcessing.value || !currentUser.value || !businessId.value) return false;
  if (mode.value === 'text') {
    const len = textInput.value.trim().length;
    return len > 0 && len <= 2000;
  }
  return Boolean(activeAudioData.value?.audioBase64) && !recorder.isRecording.value;
});

function replacePreviewUrl(blob) {
  if (audioPreviewUrl.value) {
    URL.revokeObjectURL(audioPreviewUrl.value);
    audioPreviewUrl.value = '';
  }
  if (blob) {
    audioPreviewUrl.value = URL.createObjectURL(blob);
  }
}

function clearAudioState() {
  replacePreviewUrl(null);
  uploadedAudio.value = null;
  recorder.reset();
}

async function handleStartRecording() {
  submitLocalError.value = '';
  replacePreviewUrl(null);
  uploadedAudio.value = null;
  await recorder.start();
}

async function handleStopRecording() {
  const res = await recorder.stop();
  if (res?.blob) {
    replacePreviewUrl(res.blob);
  }
}

function handleCancelRecording() {
  clearAudioState();
}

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

async function handleFileUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  submitLocalError.value = '';
  recorder.cancel();

  const tempUrl = URL.createObjectURL(file);
  const durationSec = await readAudioDuration(tempUrl);
  const rawMime = inferMimeFromFile(file);
  const mimeCheck = normalizeVoiceAudioMimeType(rawMime);

  try {
    const audioBase64 = await blobToPureBase64(file);
    replacePreviewUrl(file);
    URL.revokeObjectURL(tempUrl);
    uploadedAudio.value = {
      audioBase64,
      mimeType: mimeCheck.normalizedMimeType || 'audio/webm',
      rawMimeType: rawMime,
      durationSec: Math.round(durationSec * 100) / 100,
      bytes: file.size,
      blob: file,
      autoStopped: false,
    };
  } catch {
    URL.revokeObjectURL(tempUrl);
    submitLocalError.value = 'No se pudo leer el archivo de audio seleccionado.';
  }
  event.target.value = '';
}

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

async function submitToHydrator() {
  if (!canSubmit.value) return;
  submitLocalError.value = '';
  lastRawResponse.value = null;
  activeTabs.value = {};

  const t0 = performance.now();
  let outcome;
  if (mode.value === 'audio') {
    const audio = activeAudioData.value;
    outcome = await hydrator.submitVoiceInput({
      businessId: businessId.value,
      audioBase64: audio.audioBase64,
      mimeType: audio.mimeType,
      durationSec: audio.durationSec,
    });
  } else {
    outcome = await hydrator.submitVoiceInput({
      businessId: businessId.value,
      text: textInput.value.trim(),
    });
  }
  callWallMs.value = Math.round(performance.now() - t0);

  if (outcome?.ok) {
    lastRawResponse.value = outcome.response;
  }
}

function applyQuickFix(draftIdx, fix, value) {
  if (fix.type === 'payment_method') {
    hydrator.patchDraftItem(draftIdx, {
      paymentMethod: value.value,
      ...(value.paymentType ? { paymentType: value.paymentType } : {}),
    });
  } else if (fix.type === 'paylabor') {
    hydrator.patchDraftItem(draftIdx, { paylabor: value.value });
  } else if (fix.type === 'overhead_usage') {
    hydrator.patchDraftItem(draftIdx, {
      overheadUsage: value.value,
      ...(value.defaultProducePercentage !== undefined
        ? { producePercentage: value.defaultProducePercentage }
        : {}),
    });
  } else if (fix.type === 'transfer_direction') {
    hydrator.patchDraftItem(draftIdx, {
      fromAccount: value.fromAccount,
      toAccount: value.toAccount,
    });
  } else if (fix.type === 'item_price' || fix.type === 'margin_adjust') {
    hydrator.patchDraftItem(draftIdx, {
      itemPrice: { itemIndex: fix.itemIndex ?? 0, price: value },
    });
  } else if (fix.type === 'amount') {
    hydrator.patchDraftItem(draftIdx, { amount: value });
  } else if (fix.type === 'product_match') {
    hydrator.patchDraftItem(draftIdx, {
      productMatch: { itemIndex: fix.itemIndex ?? 0, ...value },
    });
  } else if (fix.type === 'client') {
    hydrator.patchDraftItem(draftIdx, { client: value });
  } else if (fix.type === 'supplier') {
    hydrator.patchDraftItem(draftIdx, { supplier: value });
  }
}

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
const formatClock = (sec) => {
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
};
const formatConfidence = (c) =>
  typeof c === 'number' && Number.isFinite(c) ? `${(c * 100).toFixed(0)}%` : 'N/A';
const money = (v) => Number(v || 0).toFixed(2);

const typeBadgeClass = (type) => {
  if (type === 'income') return 'bg-wala-in-soft text-wala-in';
  if (type === 'expense') return 'bg-wala-out-soft text-wala-out';
  if (type === 'transfer') return 'bg-wala-system-soft text-wala-system';
  return 'bg-wala-muted text-wala-ink-secondary';
};

const typeLabel = (type) => {
  if (type === 'income') return 'Venta';
  if (type === 'expense') return 'Gasto';
  if (type === 'transfer') return 'Transferencia';
  return type;
};

const readinessBadgeClass = (readiness) => {
  if (readiness === 'ready') return 'border-wala-in/30 bg-wala-in-soft text-wala-in';
  if (readiness === 'needs_input') return 'border-wala-divider bg-wala-highlight text-wala-ink';
  return 'border-wala-out/30 bg-wala-out-soft text-wala-out';
};

const readinessLabel = (readiness) => {
  if (readiness === 'ready') return 'LISTA';
  if (readiness === 'needs_input') return 'FALTA UN DATO';
  return 'BLOQUEADA';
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
  clearAudioState();
});
</script>
