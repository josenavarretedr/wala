<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-wala-ink/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
      @click.self="closeModal"
    >
      <div
        class="bg-wala-surface border border-wala-divider rounded-t-2xl sm:rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto wala-sheet sm:wala-slide"
      >
        <!-- Header -->
        <div
          class="sticky top-0 z-10 bg-wala-surface border-b border-wala-divider px-5 py-4 flex items-center justify-between"
        >
          <h2 id="payment-modal-title" class="font-display text-xl font-bold text-wala-ink">
            Registrar Pago
          </h2>
          <button
            type="button"
            @click="closeModal"
            aria-label="Cerrar modal"
            class="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted inline-flex items-center justify-center transition-colors wala-focus"
          >
            <Xmark class="w-5 h-5" />
          </button>
        </div>

        <div class="p-5 space-y-5">
          <!-- Comprobante resumen superior -->
          <div class="bg-wala-paper border border-wala-divider rounded-xl p-4 divide-y divide-wala-divider">
            <div class="flex items-center justify-between gap-3 pb-2.5 text-sm">
              <span class="text-wala-ink-muted">Cliente</span>
              <span class="font-semibold text-wala-ink text-right truncate">
                {{ transaction?.clientName || "Sin cliente" }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span class="text-wala-ink-muted">Total de la venta</span>
              <span class="font-mono font-semibold text-wala-ink tabular-nums">
                S/ {{ formatAmount(getTotal()) }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span class="text-wala-ink-muted">Ya pagado</span>
              <span class="font-mono font-semibold text-wala-in tabular-nums">
                S/ {{ formatAmount(transaction?.totalPaid || 0) }}
              </span>
            </div>
            <div class="flex items-center justify-between gap-3 pt-3">
              <span class="text-sm font-semibold text-wala-ink">Saldo pendiente</span>
              <span class="font-display text-xl font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(balance) }}
              </span>
            </div>
          </div>

          <!-- Selector de método de pago -->
          <div>
            <label class="block text-sm font-medium text-wala-ink mb-2.5">
              Método de pago
            </label>
            <div class="grid grid-cols-2 gap-3">
              <button
                type="button"
                @click="selectedMethod = 'cash'"
                :class="[
                  'rounded-xl p-4 min-h-[44px] flex flex-col items-center justify-center gap-2 text-center transition-colors wala-focus',
                  selectedMethod === 'cash'
                    ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
                    : 'border border-wala-divider bg-wala-surface hover:bg-wala-paper text-wala-ink-secondary',
                ]"
              >
                <Cash
                  :class="[
                    'w-6 h-6 shrink-0',
                    selectedMethod === 'cash' ? 'text-wala-in' : 'text-wala-ink-secondary',
                  ]"
                />
                <div>
                  <span class="font-display text-base font-bold text-wala-ink block">Efectivo</span>
                  <span class="text-xs text-wala-ink-muted">Dinero físico</span>
                </div>
              </button>

              <button
                type="button"
                @click="selectedMethod = 'bank'"
                :class="[
                  'rounded-xl p-4 min-h-[44px] flex flex-col items-center justify-center gap-2 text-center transition-colors wala-focus',
                  selectedMethod === 'bank'
                    ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                    : 'border border-wala-divider bg-wala-surface hover:bg-wala-paper text-wala-ink-secondary',
                ]"
              >
                <SmartphoneDevice
                  :class="[
                    'w-6 h-6 shrink-0',
                    selectedMethod === 'bank' ? 'text-wala-system' : 'text-wala-ink-secondary',
                  ]"
                />
                <div>
                  <span class="font-display text-base font-bold text-wala-ink block">Yape / Plin</span>
                  <span class="text-xs text-wala-ink-muted">Pago digital</span>
                </div>
              </button>
            </div>
          </div>

          <!-- Bloque progresivo tras elegir método -->
          <div v-if="selectedMethod" class="space-y-4 wala-slide">
            <div>
              <label class="block text-sm font-medium text-wala-ink mb-2.5">
                ¿Cuánto pagará el cliente?
              </label>

              <div class="space-y-2.5">
                <!-- Pago Completo -->
                <button
                  type="button"
                  @click="setPaymentType('complete')"
                  :class="[
                    'w-full p-3.5 rounded-xl min-h-[44px] flex items-center justify-between gap-3 transition-colors wala-focus',
                    paymentType === 'complete'
                      ? 'border-2 border-wala-in bg-wala-in-soft/60'
                      : 'border border-wala-divider bg-wala-surface hover:bg-wala-paper',
                  ]"
                >
                  <div class="flex items-center gap-3 text-left">
                    <span
                      :class="[
                        'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentType === 'complete' ? 'border-wala-in' : 'border-wala-divider',
                      ]"
                    >
                      <span
                        v-if="paymentType === 'complete'"
                        class="w-2.5 h-2.5 rounded-full bg-wala-in"
                      ></span>
                    </span>
                    <div>
                      <div class="text-sm font-semibold text-wala-ink">Pago Completo</div>
                      <div class="text-xs text-wala-ink-muted">Liquidar el saldo total</div>
                    </div>
                  </div>
                  <span class="font-display text-base font-extrabold text-wala-in tabular-nums shrink-0">
                    S/ {{ formatAmount(balance) }}
                  </span>
                </button>

                <!-- Abono Parcial -->
                <button
                  type="button"
                  @click="setPaymentType('partial')"
                  :class="[
                    'w-full p-3.5 rounded-xl min-h-[44px] flex items-center justify-between gap-3 transition-colors wala-focus',
                    paymentType === 'partial'
                      ? 'border-2 border-wala-ink bg-wala-paper'
                      : 'border border-wala-divider bg-wala-surface hover:bg-wala-paper',
                  ]"
                >
                  <div class="flex items-center gap-3 text-left">
                    <span
                      :class="[
                        'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentType === 'partial' ? 'border-wala-ink' : 'border-wala-divider',
                      ]"
                    >
                      <span
                        v-if="paymentType === 'partial'"
                        class="w-2.5 h-2.5 rounded-full bg-wala-ink"
                      ></span>
                    </span>
                    <div>
                      <div class="text-sm font-semibold text-wala-ink">Abono Parcial</div>
                      <div class="text-xs text-wala-ink-muted">El cliente abonará una parte</div>
                    </div>
                  </div>
                  <span class="font-display text-sm font-bold text-wala-ink shrink-0">
                    Parcial
                  </span>
                </button>
              </div>
            </div>

            <!-- Input de monto parcial -->
            <div
              v-if="paymentType === 'partial'"
              class="bg-wala-paper border border-wala-divider rounded-xl p-4 space-y-3 wala-slide"
            >
              <label for="partial-amount-input" class="block text-sm font-medium text-wala-ink">
                Monto del abono
              </label>
              <div class="relative">
                <span
                  class="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-wala-ink-muted pointer-events-none"
                >
                  S/
                </span>
                <input
                  id="partial-amount-input"
                  ref="partialAmountInput"
                  v-model="partialAmountInputValue"
                  type="number"
                  step="0.01"
                  min="0.01"
                  inputmode="decimal"
                  :placeholder="`Máx. S/ ${formatAmount(balance)}`"
                  @input="handlePartialAmountInput"
                  class="w-full pl-9 pr-4 min-h-[44px] rounded-xl border border-wala-divider bg-wala-surface text-base sm:text-sm font-semibold text-wala-ink placeholder:text-wala-ink-muted placeholder:font-normal tabular-nums focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>

              <!-- Aviso inline si cubre el saldo total -->
              <div
                v-if="coversFullBalance"
                class="bg-wala-highlight border border-wala-divider rounded-xl px-3.5 py-2.5 text-xs text-wala-ink flex items-center gap-2"
              >
                <InfoCircle class="w-4 h-4 text-wala-ink shrink-0" />
                <span>Cubre el saldo total — se registrará como Pago Completo</span>
              </div>

              <!-- Desglose de saldo -->
              <div
                v-if="numericPartialAmount > 0"
                class="space-y-1.5 pt-2 border-t border-wala-divider text-xs sm:text-sm"
              >
                <div class="flex justify-between text-wala-ink-secondary">
                  <span>Saldo actual</span>
                  <span class="font-mono tabular-nums">S/ {{ formatAmount(balance) }}</span>
                </div>
                <div class="flex justify-between text-wala-ink-secondary">
                  <span>Abono a registrar</span>
                  <span class="font-mono font-semibold text-wala-ink tabular-nums">
                    S/ {{ formatAmount(effectivePaymentAmount) }}
                  </span>
                </div>
                <div class="flex justify-between font-semibold text-wala-ink pt-1.5 border-t border-wala-divider">
                  <span>Nuevo saldo</span>
                  <span
                    :class="[
                      'font-display font-bold tabular-nums',
                      newBalance > 0 ? 'text-wala-out' : 'text-wala-in',
                    ]"
                  >
                    S/ {{ formatAmount(newBalance) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Error de validación -->
            <div
              v-if="validationError"
              class="bg-wala-out-soft border border-wala-out/30 rounded-xl px-3.5 py-2.5 text-xs text-wala-out flex items-center gap-2"
            >
              <WarningTriangle class="w-4 h-4 shrink-0" />
              <span>{{ validationError }}</span>
            </div>

            <!-- Campo de notas opcional (dentro del bloque progresivo) -->
            <div>
              <label for="payment-notes-input" class="block text-sm font-medium text-wala-ink mb-1.5">
                Notas (opcional)
              </label>
              <textarea
                id="payment-notes-input"
                v-model="notes"
                data-preserve-case="true"
                rows="2"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 py-2.5 text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none resize-none wala-focus"
                placeholder="Ej: Segundo abono acordado, pago con Yape..."
              ></textarea>
            </div>
          </div>
        </div>

        <!-- Footer sticky con acciones -->
        <div
          class="sticky bottom-0 bg-wala-surface border-t border-wala-divider px-5 py-4 flex items-center gap-3"
        >
          <button
            type="button"
            @click="closeModal"
            :disabled="isLoading"
            class="border border-wala-divider bg-wala-surface text-wala-ink hover:bg-wala-muted min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 wala-focus"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="handleRegisterPayment"
            :disabled="!isValid || isLoading"
            class="flex-1 bg-wala-primary hover:bg-wala-primary-hover text-white min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 wala-focus"
          >
            <Refresh v-if="isLoading" class="w-4 h-4 wala-spin" />
            <span>{{ isLoading ? "Registrando..." : "Registrar Pago" }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick } from "vue";
import {
  Cash,
  InfoCircle,
  Refresh,
  SmartphoneDevice,
  WarningTriangle,
  Xmark,
} from "@iconoir/vue";
import { useAccountsReceivable } from "@/composables/useAccountsReceivable";

const props = defineProps({
  isOpen: {
    type: Boolean,
    required: true,
  },
  transaction: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(["close", "success"]);

const { addPaymentToTransaction } = useAccountsReceivable();

// Estado local
const selectedMethod = ref(null);
const paymentType = ref("complete"); // 'complete' | 'partial'
const partialAmountInputValue = ref("");
const notes = ref("");
const isLoading = ref(false);
const validationError = ref("");
const partialAmountInput = ref(null);
const hasTypedPartial = ref(false);

const balance = computed(() => Number(props.transaction?.balance || 0));

const numericPartialAmount = computed(() => {
  const parsed = Number(partialAmountInputValue.value);
  return Number.isFinite(parsed) ? parsed : 0;
});

const coversFullBalance = computed(() => {
  return (
    paymentType.value === "partial" &&
    balance.value > 0 &&
    numericPartialAmount.value >= balance.value
  );
});

const effectivePaymentAmount = computed(() => {
  if (paymentType.value === "complete") {
    return balance.value;
  }
  if (numericPartialAmount.value <= 0) return 0;
  return Math.min(numericPartialAmount.value, balance.value);
});

const newBalance = computed(() => {
  if (!props.transaction) return 0;
  return Math.max(balance.value - effectivePaymentAmount.value, 0);
});

const isValid = computed(() => {
  return (
    Boolean(selectedMethod.value) &&
    effectivePaymentAmount.value > 0 &&
    effectivePaymentAmount.value <= balance.value &&
    !validationError.value
  );
});

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getTotal() {
  return Number(props.transaction?.total || props.transaction?.amount || 0);
}

function setPaymentType(type) {
  paymentType.value = type;
  validationError.value = "";

  if (type === "partial") {
    partialAmountInputValue.value = "";
    hasTypedPartial.value = false;
    nextTick(() => {
      if (partialAmountInput.value) {
        partialAmountInput.value.focus();
      }
    });
  }
}

function handlePartialAmountInput() {
  hasTypedPartial.value = true;
  validationError.value = "";

  if (partialAmountInputValue.value === "" || partialAmountInputValue.value === null) {
    return;
  }

  if (numericPartialAmount.value <= 0) {
    validationError.value = "El monto debe ser mayor a 0";
  }
}

async function handleRegisterPayment() {
  if (!isValid.value) return;

  isLoading.value = true;
  validationError.value = "";

  try {
    await addPaymentToTransaction(props.transaction.uuid, {
      amount: effectivePaymentAmount.value,
      account: selectedMethod.value,
      notes: notes.value,
    });

    emit("success");
    resetForm();
  } catch (error) {
    console.error("Error registrando pago:", error);
    validationError.value =
      error.message || "Error al registrar el pago. Inténtalo de nuevo.";
  } finally {
    isLoading.value = false;
  }
}

function closeModal() {
  if (!isLoading.value) {
    resetForm();
    emit("close");
  }
}

function resetForm() {
  selectedMethod.value = null;
  paymentType.value = "complete";
  partialAmountInputValue.value = "";
  hasTypedPartial.value = false;
  notes.value = "";
  validationError.value = "";
}

watch(
  () => props.isOpen,
  (isOpen) => {
    if (!isOpen) {
      resetForm();
    }
  }
);
</script>

<style scoped>
/* Ocultar flechas de input number */
input::-webkit-outer-spin-button,
input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type="number"] {
  -moz-appearance: textfield;
}
</style>
