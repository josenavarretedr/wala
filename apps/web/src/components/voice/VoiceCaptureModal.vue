<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="wala-fade fixed inset-0 z-50 flex items-end justify-center bg-wala-ink/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Registrar movimiento por voz"
      @click.self="handleClose"
    >
      <div
        class="wala-sheet flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-wala-divider bg-wala-paper text-wala-ink sm:max-h-[88vh] sm:max-w-xl sm:rounded-2xl"
      >
        <!-- Header -->
        <header
          class="flex items-center justify-between gap-3 border-b border-wala-divider bg-wala-surface px-4 py-3 sm:px-5"
        >
          <div class="min-w-0">
            <h2 class="font-display text-base font-bold text-wala-ink">
              {{ headerTitle }}
            </h2>
            <p
              v-if="quotaRemainingValue !== null && quotaLimitValue !== null"
              class="font-mono text-[11px] tabular-nums text-wala-ink-muted"
            >
              Cuota hoy: {{ quotaRemainingValue }} / {{ quotaLimitValue }}
            </p>
          </div>

          <button
            type="button"
            class="wala-focus flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-wala-divider bg-wala-paper text-wala-ink-secondary hover:bg-wala-muted hover:text-wala-ink"
            aria-label="Cerrar"
            @click="handleClose"
          >
            <Xmark class="h-4 w-4" />
          </button>
        </header>

        <!-- REVIEW / SAVING / DONE -->
        <VoiceBatchReview
          v-if="isReviewFlow"
          class="min-h-0 flex-1"
          :state="activeHydrator"
          :catalog="reviewCatalog"
          :delivery-platforms="reviewDeliveryPlatforms"
          @confirm-save="handleConfirmSave"
          @retry-failed="handleRetryFailed"
          @patch-item="({ index, patch }) => activeHydrator.patchDraftItem(index, patch)"
          @toggle-item="activeHydrator.toggleDraftSelection($event)"
          @remove-item="activeHydrator.removeDraftItem($event)"
          @open-manual="handleOpenManualDraft"
          @open-unsupported="handleOpenManualUnsupported"
          @record-again="handleRecordAgain"
          @edit-as-text="handleEditAsText"
          @close="handleClose"
        />

        <!-- PROCESSING -->
        <div
          v-else-if="hydratorStatus === 'processing'"
          class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center"
        >
          <div
            class="flex h-16 w-16 items-center justify-center rounded-full border border-wala-system/30 bg-wala-system-soft text-wala-system"
          >
            <Refresh class="wala-spin h-7 w-7" />
          </div>
          <div class="space-y-1">
            <h3 class="font-display text-base font-bold text-wala-ink">
              Escuchando y ordenando tus registros...
            </h3>
            <p class="text-xs text-wala-ink-secondary">
              Detectamos productos, clientes, montos y cuentas en unos segundos.
            </p>
          </div>
        </div>

        <!-- ERROR -->
        <div
          v-else-if="hydratorStatus === 'error'"
          class="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-10 text-center"
        >
          <div
            class="flex h-14 w-14 items-center justify-center rounded-2xl border border-wala-out/30 bg-wala-out-soft text-wala-out"
          >
            <WarningCircle class="h-6 w-6" />
          </div>
          <div class="max-w-sm space-y-1.5">
            <h3 class="font-display text-base font-bold text-wala-ink">
              No pudimos procesar tu dictado
            </h3>
            <p class="text-xs leading-relaxed text-wala-ink-secondary">
              {{ hydratorError?.userMessage || 'Intenta nuevamente en unos segundos.' }}
            </p>
          </div>
          <div class="flex flex-wrap justify-center gap-2">
            <button
              v-if="hydratorError?.retryable && lastSubmission"
              type="button"
              class="wala-focus min-h-[44px] rounded-xl bg-wala-primary px-4 py-2 text-xs font-semibold text-wala-surface hover:bg-wala-primary-hover"
              @click="handleRetryLastSubmission"
            >
              Reintentar
            </button>
            <button
              v-if="isQuotaExhaustedError || isServiceUnavailableError"
              type="button"
              class="wala-focus min-h-[44px] rounded-xl bg-wala-ink px-4 py-2 text-xs font-semibold text-wala-surface hover:opacity-90"
              @click="handleManualFallback"
            >
              Registrar manualmente
            </button>
            <button
              v-else
              type="button"
              class="wala-focus min-h-[44px] rounded-xl border border-wala-divider bg-wala-surface px-4 py-2 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
              @click="handleRecordAgain"
            >
              Grabar de nuevo
            </button>
            <button
              type="button"
              class="wala-focus min-h-[44px] rounded-xl border border-wala-divider bg-wala-surface px-4 py-2 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
              @click="switchToTextMode"
            >
              Escribir en texto
            </button>
          </div>
        </div>

        <!-- CAPTURE (AUDIO / TEXT) -->
        <div v-else class="flex-1 overflow-y-auto px-5 py-6">
          <!-- AUDIO MODE -->
          <div v-if="inputMode === 'audio'" class="flex flex-col items-center gap-5">
            <p class="max-w-xs text-center text-xs leading-relaxed text-wala-ink-secondary">
              {{
                isRecording
                  ? 'Habla con calma: puedes dictar ventas, gastos o transferencias en un solo mensaje.'
                  : 'Toca el micrófono y dicta tus movimientos como lo haces cada día.'
              }}
            </p>

            <!-- Big Tactile Mic Button -->
            <div class="relative flex items-center justify-center">
              <span
                v-if="isRecording"
                class="absolute h-28 w-28 rounded-full border-2 border-wala-primary/40 bg-wala-primary-soft transition-transform duration-100"
                :style="{ transform: `scale(${1 + audioLevelValue * 0.25})` }"
              />
              <button
                type="button"
                class="wala-focus relative flex h-24 w-24 items-center justify-center rounded-full border transition active:scale-95"
                :class="
                  isRecording
                    ? 'border-wala-out bg-wala-out text-wala-surface'
                    : 'border-wala-primary bg-wala-primary text-wala-surface hover:bg-wala-primary-hover'
                "
                :disabled="recorderStatus === 'requesting_permission' || recorderStatus === 'processing_audio'"
                :aria-label="isRecording ? 'Detener grabación' : 'Iniciar grabación'"
                @click="toggleRecording"
              >
                <Square v-if="isRecording" class="h-8 w-8" />
                <Refresh v-else-if="recorderStatus === 'processing_audio'" class="wala-spin h-8 w-8" />
                <Microphone v-else class="h-9 w-9" />
              </button>
            </div>

            <!-- Timer & Level Meter -->
            <div class="w-full max-w-xs space-y-2 text-center">
              <p
                class="font-mono text-sm font-bold tabular-nums"
                :class="isNearLimit ? 'text-wala-out' : 'text-wala-ink'"
              >
                {{ formatVoiceDuration(recorderDurationSec) }} / 01:00
              </p>
              <p
                v-if="isNearLimit"
                class="text-[11px] font-semibold text-wala-out"
              >
                Se detendrá automáticamente a los 60 segundos
              </p>
              <div
                v-if="isRecording"
                class="h-2 w-full overflow-hidden rounded-full bg-wala-muted"
              >
                <div
                  class="h-full rounded-full transition-all duration-100"
                  :class="isNearLimit ? 'bg-wala-out' : 'bg-wala-system'"
                  :style="{ width: `${Math.max(5, Math.round(audioLevelValue * 100))}%` }"
                />
              </div>
              <p
                v-else-if="recorderStatus === 'requesting_permission'"
                class="text-xs text-wala-ink-muted"
              >
                Solicitando permiso de micrófono...
              </p>
            </div>

            <!-- Recorder Error -->
            <div
              v-if="recorderError"
              class="w-full max-w-sm rounded-2xl border border-wala-out/30 bg-wala-out-soft p-3 text-center text-xs text-wala-out"
            >
              <p>{{ recorderError.userMessage }}</p>
              <button
                v-if="recorderError.fallbackToTextRecommended"
                type="button"
                class="wala-focus mt-2 rounded-xl border border-wala-out/40 bg-wala-surface px-3 py-1.5 font-semibold text-wala-out hover:bg-wala-muted"
                @click="switchToTextMode"
              >
                Cambiar a modo escrito
              </button>
            </div>

            <!-- Cancel / Switch to Text -->
            <div class="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                v-if="isRecording"
                type="button"
                class="wala-focus min-h-[42px] rounded-xl border border-wala-divider bg-wala-surface px-4 py-2 text-xs font-semibold text-wala-ink-secondary hover:bg-wala-muted"
                @click="handleCancelRecording"
              >
                Cancelar
              </button>
              <button
                v-else
                type="button"
                class="wala-focus inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-wala-system hover:bg-wala-system-soft"
                @click="switchToTextMode"
              >
                <ChatBubble class="h-4 w-4" />
                O escribe rápido
              </button>
            </div>
          </div>

          <!-- TEXT MODE -->
          <div v-else class="space-y-4">
            <div class="flex items-center justify-between gap-2">
              <label for="voiceQuickText" class="text-xs font-semibold text-wala-ink">
                Escribe tu movimiento
              </label>
              <button
                type="button"
                class="wala-focus inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-wala-system hover:bg-wala-system-soft"
                @click="switchToAudioMode"
              >
                <Microphone class="h-3.5 w-3.5" />
                Usar micrófono
              </button>
            </div>

            <textarea
              id="voiceQuickText"
              v-model="textDraft"
              rows="4"
              maxlength="2000"
              data-preserve-case="true"
              class="wala-focus w-full rounded-2xl border border-wala-divider bg-wala-surface p-3.5 text-sm leading-relaxed text-wala-ink placeholder:text-wala-ink-muted"
              placeholder="Ej. Vendí 2 ceviches a Rosa por Yape y pagué 45 de agua con Yape"
            />

            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="example in textExamples"
                  :key="example.label"
                  type="button"
                  class="wala-focus rounded-xl border border-wala-divider bg-wala-surface px-2.5 py-1.5 text-[11px] font-medium text-wala-ink-secondary hover:bg-wala-muted"
                  @click="textDraft = example.text"
                >
                  {{ example.label }}
                </button>
              </div>
              <span class="font-mono text-[11px] tabular-nums text-wala-ink-muted">
                {{ textDraft.length }} / 2000
              </span>
            </div>

            <button
              type="button"
              class="wala-focus inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-wala-primary px-5 py-3 text-sm font-semibold text-wala-surface hover:bg-wala-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!canSubmitText"
              @click="handleSubmitText"
            >
              <SendDiagonal class="h-4 w-4" />
              Ordenar y previsualizar
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, unref, onMounted, onUnmounted } from 'vue';
import {
  Microphone,
  Square,
  Xmark,
  Refresh,
  SendDiagonal,
  WarningCircle,
  ChatBubble,
} from '@iconoir/vue';
import VoiceBatchReview from './VoiceBatchReview.vue';
import { useVoiceRecorder } from '@/composables/useVoiceRecorder.js';
import { useVoiceTransactionHydrator } from '@/composables/useVoiceTransactionHydrator.js';
import {
  VOICE_TEXT_EXAMPLES,
  formatVoiceDuration,
} from '@/services/voice/voiceUiHelpers.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  businessId: {
    type: String,
    default: '',
  },
  hydrator: {
    type: Object,
    default: null,
  },
  recorder: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close', 'saved', 'quota-updated', 'open-manual-fallback']);

const textExamples = VOICE_TEXT_EXAMPLES;
const inputMode = ref('audio');
const textDraft = ref('');
const lastSubmission = ref(null);

const activeRecorder =
  props.recorder ||
  useVoiceRecorder({
    onAutoStop(result) {
      if (result?.audioBase64) {
        submitAudioResult(result);
      }
    },
  });

const activeHydrator =
  props.hydrator ||
  useVoiceTransactionHydrator({
    businessId: () => props.businessId,
  });

const hydratorStatus = computed(() => unref(activeHydrator.status) || 'idle');
const hydratorError = computed(() => unref(activeHydrator.error) || null);
const quotaRemainingValue = computed(() => unref(activeHydrator.quotaRemaining) ?? null);
const quotaLimitValue = computed(() => unref(activeHydrator.quotaLimit) ?? null);

const recorderStatus = computed(() => unref(activeRecorder.status) || 'idle');
const isRecording = computed(() => Boolean(unref(activeRecorder.isRecording)));
const isNearLimit = computed(() => Boolean(unref(activeRecorder.isNearLimit)));
const recorderDurationSec = computed(() => Number(unref(activeRecorder.durationSec) || 0));
const audioLevelValue = computed(() => Number(unref(activeRecorder.audioLevel) || 0));
const recorderError = computed(() => unref(activeRecorder.error) || null);

const isReviewFlow = computed(() =>
  ['review', 'saving', 'done'].includes(hydratorStatus.value)
);

const isQuotaExhaustedError = computed(
  () => hydratorError.value?.code === 'resource-exhausted'
);
const isServiceUnavailableError = computed(
  () =>
    hydratorError.value?.code === 'failed-precondition' ||
    hydratorError.value?.code === 'permission-denied'
);

const activeContext = computed(() => unref(activeHydrator.activeContext) || null);
const reviewCatalog = computed(() => ({
  productsById: activeContext.value?.productsById || null,
  clientsById: activeContext.value?.clientsById || null,
  suppliersById: activeContext.value?.suppliersById || null,
}));
const reviewDeliveryPlatforms = computed(
  () => activeContext.value?.deliveryPlatforms || []
);

const canSubmitText = computed(() => {
  const len = textDraft.value.trim().length;
  return len > 0 && len <= 2000 && hydratorStatus.value !== 'processing';
});

const headerTitle = computed(() => {
  if (hydratorStatus.value === 'processing') return 'Analizando tu dictado';
  if (hydratorStatus.value === 'review') return 'Confirma tus registros';
  if (hydratorStatus.value === 'saving') return 'Guardando registros';
  if (hydratorStatus.value === 'done') return 'Listo';
  if (hydratorStatus.value === 'error') return 'Registro por voz';
  return inputMode.value === 'audio' ? 'Dicta tu movimiento' : 'Escribe tu movimiento';
});

watch([quotaRemainingValue, quotaLimitValue], ([remaining, limit]) => {
  if (remaining !== null || limit !== null) {
    emit('quota-updated', { quotaRemaining: remaining, quotaLimit: limit });
  }
});

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) {
      activeRecorder.cancel();
      lastSubmission.value = null;
    }
  }
);

async function submitAudioResult(result) {
  if (!result?.audioBase64) return;
  const payload = {
    businessId: props.businessId,
    audioBase64: result.audioBase64,
    mimeType: result.mimeType,
    durationSec: result.durationSec,
  };
  lastSubmission.value = payload;
  await activeHydrator.submitVoiceInput(payload);
}

async function toggleRecording() {
  if (isRecording.value) {
    const result = await activeRecorder.stop();
    if (result?.audioBase64 && !result.autoStopped) {
      await submitAudioResult(result);
    }
    return;
  }
  await activeRecorder.start();
}

function handleCancelRecording() {
  activeRecorder.cancel();
}

async function handleSubmitText() {
  if (!canSubmitText.value) return;
  const payload = {
    businessId: props.businessId,
    text: textDraft.value.trim(),
  };
  lastSubmission.value = payload;
  await activeHydrator.submitVoiceInput(payload);
}

async function handleRetryLastSubmission() {
  if (!lastSubmission.value) return;
  await activeHydrator.submitVoiceInput(lastSubmission.value);
}

async function handleConfirmSave() {
  const report = await activeHydrator.confirmAndSaveSelected();
  if (report && report.succeededCount > 0) {
    emit('saved', report);
  }
}

async function handleRetryFailed() {
  const report = await activeHydrator.retryFailedItems();
  if (report && report.succeededCount > 0) {
    emit('saved', report);
  }
}

async function handleOpenManualDraft(index) {
  activeRecorder.cancel();
  await activeHydrator.openDraftInManualWizard(index);
  emit('close');
}

async function handleOpenManualUnsupported(index) {
  activeRecorder.cancel();
  await activeHydrator.openUnsupportedInManualWizard(index);
  emit('close');
}

function handleManualFallback() {
  activeRecorder.cancel();
  emit('open-manual-fallback');
  emit('close');
}

function switchToTextMode() {
  activeRecorder.cancel();
  inputMode.value = 'text';
}

function switchToAudioMode() {
  inputMode.value = 'audio';
}

function handleRecordAgain() {
  activeRecorder.cancel();
  activeHydrator.reset();
  inputMode.value = 'audio';
}

function handleEditAsText() {
  const previousTranscript = String(unref(activeHydrator.transcript) || '').trim();
  if (previousTranscript) {
    textDraft.value = previousTranscript;
  }
  activeRecorder.cancel();
  activeHydrator.reset();
  inputMode.value = 'text';
}

function handleClose() {
  activeRecorder.cancel();
  if (hydratorStatus.value !== 'saving') {
    activeHydrator.reset();
    emit('close');
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && props.open) {
    handleClose();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  activeRecorder.cancel();
});
</script>
