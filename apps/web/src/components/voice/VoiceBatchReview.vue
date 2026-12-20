<template>
  <div class="flex h-full flex-col">
    <!-- Scrollable Body -->
    <div class="flex-1 space-y-4 overflow-y-auto px-4 pb-6 pt-3 sm:px-5">
      <!-- DONE STATE -->
      <section
        v-if="currentStatus === 'done'"
        class="wala-fade space-y-4 rounded-2xl border border-wala-in/30 bg-wala-in-soft p-5 text-center"
      >
        <div
          class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-wala-surface text-wala-in border border-wala-in/30"
        >
          <CheckCircle class="h-6 w-6" />
        </div>
        <div>
          <h3 class="font-display text-lg font-bold text-wala-ink">
            {{
              savedCount === 1
                ? 'Registro guardado'
                : `${savedCount} registros guardados`
            }}
          </h3>
          <p class="mt-1 text-xs text-wala-ink-secondary">
            Tus movimientos ya aparecen en el historial de hoy y tus saldos se están actualizando.
          </p>
        </div>

        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            class="wala-focus min-h-[44px] rounded-xl border border-wala-divider bg-wala-surface px-4 py-2 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
            @click="$emit('record-again')"
          >
            Dictar otro
          </button>
          <button
            type="button"
            class="wala-focus min-h-[44px] rounded-xl bg-wala-primary px-5 py-2 text-xs font-semibold text-wala-surface hover:bg-wala-primary-hover"
            @click="$emit('close')"
          >
            Listo
          </button>
        </div>
      </section>

      <!-- Pending Unsupported Items after done -->
      <template v-if="currentStatus === 'done' && unsupportedItems.length > 0">
        <p class="text-xs font-semibold text-wala-ink-secondary">
          Pendiente por completar manualmente:
        </p>
        <VoiceUnsupportedCard
          v-for="(uop, uIdx) in unsupportedItems"
          :key="`done-unsup-${uIdx}`"
          :item="uop"
          :index="uIdx"
          @open-manual="$emit('open-unsupported', $event)"
        />
      </template>

      <!-- REVIEW / SAVING STATE -->
      <template v-else-if="currentStatus !== 'done'">
        <!-- Transcript Card -->
        <section
          v-if="transcript"
          class="rounded-2xl border border-wala-divider bg-wala-surface p-3.5"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-bold uppercase tracking-wide text-wala-ink-muted">
              Lo que escuchamos
            </span>
            <button
              v-if="isLongTranscript"
              type="button"
              class="wala-focus inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-wala-ink-secondary hover:bg-wala-muted"
              @click="transcriptExpanded = !transcriptExpanded"
            >
              <span>{{ transcriptExpanded ? 'Ocultar' : 'Ver todo' }}</span>
              <NavArrowUp v-if="transcriptExpanded" class="h-3.5 w-3.5" />
              <NavArrowDown v-else class="h-3.5 w-3.5" />
            </button>
          </div>
          <p
            class="mt-1.5 text-sm leading-relaxed text-wala-ink"
            :class="{ 'line-clamp-2': isLongTranscript && !transcriptExpanded }"
          >
            "{{ transcript }}"
          </p>
        </section>

        <!-- Low Confidence / Global Ambiguities Banner -->
        <div
          v-if="showGlobalCaution"
          class="rounded-2xl border border-wala-divider bg-wala-highlight p-3.5 text-xs text-wala-ink"
        >
          <div class="flex items-start gap-2">
            <WarningTriangle class="mt-0.5 h-4 w-4 shrink-0 text-wala-ink" />
            <div class="space-y-1">
              <p class="font-semibold">Revisa los datos antes de confirmar</p>
              <p
                v-if="overallConfidence !== null && overallConfidence < 0.65"
                class="text-wala-ink-secondary"
              >
                El audio tuvo ruido o poca claridad. Verifica montos y productos en cada tarjeta.
              </p>
              <ul v-if="globalAmbiguities.length > 0" class="list-disc space-y-0.5 pl-4 text-wala-ink-secondary">
                <li v-for="(amb, gIdx) in globalAmbiguities" :key="gIdx">
                  {{ amb.message }}
                </li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Empty States (inaudible / no_operations) -->
        <section
          v-if="showEmptyState"
          class="space-y-3 rounded-2xl border border-wala-divider bg-wala-surface p-5 text-center"
        >
          <div
            class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-wala-divider bg-wala-highlight text-wala-ink"
          >
            <WarningCircle class="h-5 w-5" />
          </div>
          <div>
            <h3 class="font-display text-base font-bold text-wala-ink">
              {{ emptyCopy.title }}
            </h3>
            <p class="mt-1 text-xs leading-relaxed text-wala-ink-secondary">
              {{ emptyCopy.message }}
            </p>
          </div>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              class="wala-focus min-h-[42px] rounded-xl bg-wala-primary px-4 py-2 text-xs font-semibold text-wala-surface hover:bg-wala-primary-hover"
              @click="$emit('record-again')"
            >
              Grabar de nuevo
            </button>
            <button
              type="button"
              class="wala-focus min-h-[42px] rounded-xl border border-wala-divider bg-wala-surface px-4 py-2 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
              @click="$emit('edit-as-text')"
            >
              Escribir / editar texto
            </button>
          </div>
        </section>

        <!-- Partial Failure Banner -->
        <div
          v-if="hasFailedItems"
          class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-wala-out/30 bg-wala-out-soft p-3.5 text-xs text-wala-out"
        >
          <div class="flex items-start gap-2">
            <WarningCircle class="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p class="font-semibold">Algunas operaciones no se pudieron guardar</p>
              <p class="mt-0.5 text-wala-out/90">
                Las operaciones ya guardadas no se repetirán al reintentar.
              </p>
            </div>
          </div>
          <button
            type="button"
            class="wala-focus inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-wala-out px-3.5 py-1.5 text-xs font-semibold text-wala-surface hover:opacity-90 disabled:opacity-50"
            :disabled="currentStatus === 'saving'"
            @click="$emit('retry-failed')"
          >
            <Refresh class="h-3.5 w-3.5" />
            Reintentar fallidos
          </button>
        </div>

        <!-- Cumulative Batch Balance Deficit Alert -->
        <div
          v-if="deficitMessages.length > 0"
          class="rounded-2xl border border-wala-out/30 bg-wala-out-soft p-3.5 text-xs text-wala-out"
        >
          <p class="font-semibold">Saldo insuficiente para guardar todo el lote</p>
          <ul class="mt-1 list-disc space-y-0.5 pl-4">
            <li v-for="entry in deficitMessages" :key="entry.account">
              {{ entry.message }}
            </li>
          </ul>
        </div>

        <!-- Operation Cards -->
        <div v-if="draftItems.length > 0" class="space-y-3">
          <div v-if="isMultiMode" class="flex items-center justify-between text-xs text-wala-ink-secondary">
            <span class="font-semibold">
              {{ draftItems.length }} operaciones detectadas
            </span>
            <span class="font-mono tabular-nums text-wala-ink-muted">
              {{ readyCount }} listas
              <template v-if="needsInputCount > 0"> · {{ needsInputCount }} falta dato</template>
              <template v-if="blockedCount > 0"> · {{ blockedCount }} bloqueadas</template>
            </span>
          </div>

          <VoiceOperationCard
            v-for="(item, idx) in draftItems"
            :key="item.id || idx"
            :item="item"
            :index="idx"
            :multi-mode="isMultiMode"
            :catalog="catalog"
            :delivery-platforms="deliveryPlatforms"
            @patch="$emit('patch-item', { index: idx, patch: $event })"
            @toggle-select="$emit('toggle-item', $event)"
            @remove="$emit('remove-item', $event)"
            @open-manual="$emit('open-manual', $event)"
          />
        </div>

        <!-- Unsupported Operations -->
        <div v-if="unsupportedItems.length > 0" class="space-y-3">
          <VoiceUnsupportedCard
            v-for="(uop, uIdx) in unsupportedItems"
            :key="`unsup-${uIdx}`"
            :item="uop"
            :index="uIdx"
            @open-manual="$emit('open-unsupported', $event)"
          />
        </div>
      </template>
    </div>

    <!-- Bottom Action Dock (hidden in done or empty states) -->
    <footer
      v-if="showConfirmDock"
      class="border-t border-wala-divider bg-wala-surface px-4 py-3 sm:px-5"
    >
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div class="text-xs text-wala-ink-secondary">
          <template v-if="!batchBalanceValidation.valid">
            <span class="font-semibold text-wala-out">Ajusta el saldo acumulado del lote</span>
          </template>
          <template v-else-if="selectedDraftItems.length === 0">
            <span>Selecciona al menos una operación para guardar</span>
          </template>
          <template v-else-if="selectedNotReadyCount > 0">
            <span class="font-semibold text-wala-ink">
              Completa {{ selectedNotReadyCount }} {{ selectedNotReadyCount === 1 ? 'operación pendiente' : 'operaciones pendientes' }}
            </span>
          </template>
          <template v-else>
            <span class="font-semibold text-wala-in">
              {{
                selectedDraftItems.length === 1
                  ? '1 operación lista para guardar'
                  : `${selectedDraftItems.length} operaciones listas para guardar`
              }}
            </span>
          </template>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="wala-focus min-h-[46px] rounded-xl border border-wala-divider bg-wala-paper px-3.5 py-2 text-xs font-semibold text-wala-ink-secondary hover:bg-wala-muted"
            :disabled="currentStatus === 'saving'"
            @click="$emit('record-again')"
          >
            Grabar otro
          </button>
          <button
            type="button"
            class="wala-focus inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-wala-primary px-5 py-2.5 text-sm font-semibold text-wala-surface transition hover:bg-wala-primary-hover disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
            :disabled="!canConfirmSave"
            @click="$emit('confirm-save')"
          >
            <Refresh v-if="currentStatus === 'saving'" class="wala-spin h-4 w-4" />
            <Check v-else class="h-4 w-4" />
            <span>{{ primaryCtaLabel }}</span>
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { ref, computed, unref } from 'vue';
import {
  Check,
  CheckCircle,
  WarningTriangle,
  WarningCircle,
  Refresh,
  NavArrowDown,
  NavArrowUp,
} from '@iconoir/vue';
import VoiceOperationCard from './VoiceOperationCard.vue';
import VoiceUnsupportedCard from './VoiceUnsupportedCard.vue';
import {
  buildPrimarySaveCtaLabel,
  buildBatchDeficitSummary,
  getVoiceReviewEmptyMessage,
} from '@/services/voice/voiceUiHelpers.js';

const props = defineProps({
  state: {
    type: Object,
    required: true,
  },
  catalog: {
    type: Object,
    default: () => ({}),
  },
  deliveryPlatforms: {
    type: Array,
    default: () => [],
  },
});

defineEmits([
  'confirm-save',
  'retry-failed',
  'patch-item',
  'toggle-item',
  'remove-item',
  'open-manual',
  'open-unsupported',
  'record-again',
  'edit-as-text',
  'close',
]);

const transcriptExpanded = ref(false);

const currentStatus = computed(() => unref(props.state?.status) || 'review');
const transcript = computed(() => String(unref(props.state?.transcript) || '').trim());
const overallConfidence = computed(() => unref(props.state?.overallConfidence) ?? null);
const voiceStatus = computed(() => unref(props.state?.voiceStatus) || null);
const draftItems = computed(() => unref(props.state?.draftItems) || []);
const unsupportedItems = computed(() => unref(props.state?.unsupportedItems) || []);
const globalAmbiguities = computed(() => unref(props.state?.globalAmbiguities) || []);
const selectedDraftItems = computed(() => unref(props.state?.selectedDraftItems) || []);
const batchBalanceValidation = computed(
  () => unref(props.state?.batchBalanceValidation) || { valid: true, deficits: [] }
);
const canConfirmSave = computed(() => Boolean(unref(props.state?.canConfirmSave)));
const readyCount = computed(() => Number(unref(props.state?.readyCount) || 0));
const needsInputCount = computed(() => Number(unref(props.state?.needsInputCount) || 0));
const blockedCount = computed(() => Number(unref(props.state?.blockedCount) || 0));
const hasFailedItems = computed(() => Boolean(unref(props.state?.hasFailedItems)));
const lastSaveReport = computed(() => unref(props.state?.lastSaveReport) || null);

const isLongTranscript = computed(() => transcript.value.length > 140);
const isMultiMode = computed(() => draftItems.value.length > 1);

const savedCount = computed(() => {
  if (lastSaveReport.value?.succeededCount > 0) {
    return lastSaveReport.value.succeededCount;
  }
  return draftItems.value.filter((item) => item?.saveStatus === 'saved').length;
});

const showGlobalCaution = computed(
  () =>
    globalAmbiguities.value.length > 0 ||
    (overallConfidence.value !== null && overallConfidence.value < 0.65)
);

const emptyCopy = computed(() => {
  const fromStatus = getVoiceReviewEmptyMessage(voiceStatus.value);
  if (fromStatus) return fromStatus;
  if (draftItems.value.length === 0 && unsupportedItems.value.length === 0) {
    return getVoiceReviewEmptyMessage('no_operations');
  }
  return null;
});

const showEmptyState = computed(
  () =>
    Boolean(emptyCopy.value) &&
    draftItems.value.length === 0 &&
    unsupportedItems.value.length === 0
);

const deficitMessages = computed(() =>
  buildBatchDeficitSummary(batchBalanceValidation.value)
);

const selectedNotReadyCount = computed(
  () =>
    selectedDraftItems.value.filter((item) => item?.readiness !== 'ready').length
);

const showConfirmDock = computed(
  () => currentStatus.value !== 'done' && draftItems.value.length > 0
);

const primaryCtaLabel = computed(() =>
  buildPrimarySaveCtaLabel({
    selectedCount: selectedDraftItems.value.length,
    saving: currentStatus.value === 'saving',
  })
);
</script>
