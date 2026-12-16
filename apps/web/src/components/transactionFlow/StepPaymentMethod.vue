<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Método de Pago
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona cómo se realizó el pago de esta venta
      </p>
      <p
        v-if="totalAmount > 0"
        class="text-base font-semibold text-wala-ink pt-1 tabular-nums"
      >
        Monto total:
        <span class="text-wala-in">S/ {{ totalAmount.toFixed(2) }}</span>
      </p>
    </div>

    <!-- Banner de Detracción SPOT para Cooperativa Agrícola (> S/ 700) -->
    <div
      v-if="isSubjectToDetraction"
      class="max-w-lg mx-auto bg-wala-quote rounded-xl border border-wala-divider divide-y divide-wala-divider"
    >
      <!-- Cabecera -->
      <div class="p-4 flex items-start gap-3">
        <ShieldCheck class="w-5 h-5 text-wala-system shrink-0 mt-0.5" />
        <div class="flex-1 min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="font-display text-base font-bold text-wala-ink leading-snug">
              Venta afecta a Detracción SPOT (&gt; S/ 700.00)
            </h3>
            <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system">
              Cooperativa Agrícola
            </span>
          </div>
          <p class="text-xs text-wala-ink-secondary">
            Retiene un porcentaje para la <strong class="font-semibold text-wala-ink">Cuenta de Detracciones (Banco de la Nación)</strong>.
          </p>
        </div>
      </div>

      <!-- Configuración de Tasa de Detracción -->
      <div class="px-4 py-3 flex items-center justify-between gap-3">
        <label
          for="detraction-rate-input"
          class="text-sm font-medium text-wala-ink"
        >
          Tasa de detracción aplicable:
        </label>
        <div class="relative w-28 shrink-0">
          <input
            id="detraction-rate-input"
            v-model.number="detractionRate"
            type="number"
            step="0.1"
            min="0.1"
            max="100"
            class="w-full min-h-[44px] pl-3.5 pr-8 py-2 rounded-xl border border-wala-divider bg-wala-surface text-base sm:text-sm font-bold text-wala-ink text-right tabular-nums focus:border-wala-primary wala-focus transition-colors"
          />
          <span class="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-wala-ink-muted pointer-events-none">%</span>
        </div>
      </div>

      <!-- Desglose de Fondos (Libro contable horizontal) -->
      <div class="grid grid-cols-3 divide-x divide-wala-divider text-center tabular-nums">
        <div class="px-2 py-3">
          <p class="text-xs text-wala-ink-muted">Total Facturado</p>
          <p class="font-display text-sm font-bold text-wala-ink mt-0.5">S/ {{ totalAmount.toFixed(2) }}</p>
        </div>
        <div class="px-2 py-3">
          <p class="text-xs text-wala-ink-muted">Detracción ({{ detractionRate }}%)</p>
          <p class="font-display text-sm font-bold text-wala-system mt-0.5">-S/ {{ detractionAmount.toFixed(2) }}</p>
        </div>
        <div class="px-2 py-3">
          <p class="text-xs text-wala-in font-medium">Neto a {{ selectedMethod ? methodLabels[selectedMethod] : 'Cuenta' }}</p>
          <p class="font-display text-sm font-bold text-wala-in mt-0.5">+S/ {{ netAmount.toFixed(2) }}</p>
        </div>
      </div>
    </div>

    <!-- Opciones de método de pago (Semántica unificada: Efectivo wala-in, Yape/Plin wala-system) -->
    <div class="grid grid-cols-2 gap-3.5 max-w-lg mx-auto">
      <!-- Efectivo -->
      <button
        type="button"
        @click="selectPaymentMethod('cash')"
        :class="[
          'p-5 rounded-xl transition-colors flex flex-col items-center gap-3 wala-focus',
          selectedMethod === 'cash'
            ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
            : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:border-wala-in/50 hover:text-wala-ink',
        ]"
      >
        <Coins :class="['w-8 h-8', selectedMethod === 'cash' ? 'text-wala-in' : 'text-wala-in/80']" />
        <div class="text-center">
          <span class="font-display text-base font-bold block text-wala-ink">Efectivo</span>
          <span class="text-xs text-wala-ink-muted">Dinero físico</span>
        </div>
      </button>

      <!-- Yape / Plin (Banco) -->
      <button
        type="button"
        @click="selectPaymentMethod('bank')"
        :class="[
          'p-5 rounded-xl transition-colors flex flex-col items-center gap-3 wala-focus',
          selectedMethod === 'bank'
            ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
            : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:border-wala-system/50 hover:text-wala-ink',
        ]"
      >
        <SmartphoneDevice :class="['w-8 h-8', selectedMethod === 'bank' ? 'text-wala-system' : 'text-wala-system/80']" />
        <div class="text-center">
          <span class="font-display text-base font-bold block text-wala-ink">Yape / Plin</span>
          <span class="text-xs text-wala-ink-muted">Cuenta digital / banco</span>
        </div>
      </button>
    </div>

    <!-- Tipo de pago: Completo o Abono -->
    <div v-if="selectedMethod" class="max-w-lg mx-auto space-y-4">
      <div class="bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider p-4 rounded-xl border border-wala-divider">
        <label class="block text-sm font-semibold text-wala-ink mb-3">
          ¿El cliente pagó el monto completo?
        </label>

        <div class="space-y-2.5">
          <!-- Pago Completo -->
          <button
            type="button"
            @click="setPaymentType('complete')"
            :class="[
              'w-full p-3.5 rounded-xl transition-colors flex items-center justify-between wala-focus',
              paymentType === 'complete'
                ? 'border-2 border-wala-in bg-wala-in-soft/50'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-ink/30',
            ]"
          >
            <div class="flex items-center gap-3">
              <div
                :class="[
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                  paymentType === 'complete'
                    ? 'border-wala-in'
                    : 'border-wala-divider',
                ]"
              >
                <div
                  v-if="paymentType === 'complete'"
                  class="w-2.5 h-2.5 rounded-full bg-wala-in"
                ></div>
              </div>
              <div class="text-left">
                <div class="font-semibold text-sm text-wala-ink">Pago Completo</div>
                <div class="text-xs text-wala-ink-muted">
                  El cliente pagó todo ahora
                </div>
              </div>
            </div>
            <div class="text-right tabular-nums">
              <span class="text-base font-bold text-wala-in">
                S/ {{ (isSubjectToDetraction ? netAmount : totalAmount).toFixed(2) }}
              </span>
              <span
                v-if="isSubjectToDetraction"
                class="block text-xs text-wala-ink-secondary font-medium"
              >
                (Detracción: S/ {{ detractionAmount.toFixed(2) }})
              </span>
            </div>
          </button>

          <!-- Abono / Pago Parcial -->
          <button
            type="button"
            @click="handlePartialAmountInputFocus()"
            :class="[
              'w-full p-3.5 rounded-xl transition-colors flex items-center justify-between wala-focus',
              paymentType === 'partial'
                ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-ink/30',
            ]"
          >
            <div class="flex items-center gap-3">
              <div
                :class="[
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                  paymentType === 'partial'
                    ? 'border-wala-primary'
                    : 'border-wala-divider',
                ]"
              >
                <div
                  v-if="paymentType === 'partial'"
                  class="w-2.5 h-2.5 rounded-full bg-wala-primary"
                ></div>
              </div>
              <div class="text-left">
                <div class="font-semibold text-sm text-wala-ink">
                  Abono / Pago Parcial
                </div>
                <div class="text-xs text-wala-ink-muted">
                  El cliente pagará en cuotas
                </div>
              </div>
            </div>
            <span
              v-if="!isPremium"
              class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-wala-primary text-white text-xs font-semibold rounded-full shrink-0"
            >
              <BrightCrown class="w-3.5 h-3.5" />
              Pro
            </span>
          </button>

          <!-- Crédito Total -->
          <button
            type="button"
            @click="handleCreditSelect()"
            :class="[
              'w-full p-3.5 rounded-xl transition-colors flex items-center justify-between wala-focus',
              paymentType === 'credit'
                ? 'border-2 border-wala-out bg-wala-out-soft/50'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-ink/30',
            ]"
          >
            <div class="flex items-center gap-3">
              <div
                :class="[
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                  paymentType === 'credit'
                    ? 'border-wala-out'
                    : 'border-wala-divider',
                ]"
              >
                <div
                  v-if="paymentType === 'credit'"
                  class="w-2.5 h-2.5 rounded-full bg-wala-out"
                ></div>
              </div>
              <div class="text-left">
                <div class="font-semibold text-sm text-wala-ink">
                  Crédito Total
                </div>
                <div class="text-xs text-wala-ink-muted">
                  No se registra abono inicial (100% crédito)
                </div>
              </div>
            </div>
            <span
              v-if="!isPremium"
              class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-wala-primary text-white text-xs font-semibold rounded-full shrink-0"
            >
              <BrightCrown class="w-3.5 h-3.5" />
              Pro
            </span>
          </button>
        </div>
      </div>

      <!-- Input de monto parcial -->
      <div
        v-if="paymentType === 'partial'"
        class="bg-wala-surface sm:bg-wala-paper border border-wala-divider p-4 rounded-xl space-y-3"
      >
        <label class="block text-sm font-medium text-wala-ink">
          Monto del abono inicial
        </label>
        <div class="relative">
          <span
            class="absolute left-3.5 top-1/2 -translate-y-1/2 text-wala-ink-muted font-semibold"
            >S/</span
          >
          <input
            ref="partialAmountInput"
            v-model.number="partialAmount"
            type="number"
            step="0.01"
            min="0.01"
            :max="totalAmount"
            class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-wala-divider bg-wala-surface focus:border-wala-primary wala-focus text-base sm:text-lg font-semibold text-wala-ink tabular-nums transition-colors"
            placeholder="0.00"
            @input="handlePartialAmountInput"
            @keydown.enter="handleEnterKey"
          />
        </div>

        <!-- Validación y cálculo de saldo -->
        <div v-if="partialAmount > 0" class="space-y-2 text-sm tabular-nums pt-1">
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Total de la venta:</span>
            <span class="font-medium text-wala-ink">S/ {{ totalAmount.toFixed(2) }}</span>
          </div>
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Abono inicial:</span>
            <span class="font-semibold text-wala-in"
              >S/ {{ partialAmount.toFixed(2) }}</span
            >
          </div>
          <div
            class="flex justify-between text-wala-ink font-semibold border-t border-wala-divider pt-2"
          >
            <span>Saldo pendiente:</span>
            <span :class="[balance > 0 ? 'text-wala-out' : 'text-wala-in']">
              S/ {{ balance.toFixed(2) }}
            </span>
          </div>
        </div>

        <!-- Error de validación -->
        <div
          v-if="validationError"
          class="text-sm text-wala-out flex items-center gap-2"
        >
          <WarningCircle class="w-4 h-4 shrink-0" />
          <span>{{ validationError }}</span>
        </div>
      </div>

      <!-- Resumen de crédito total -->
      <div
        v-if="paymentType === 'credit'"
        class="bg-wala-out-soft/40 border border-wala-out/25 p-4 rounded-xl space-y-2.5 text-sm tabular-nums"
      >
        <div class="flex justify-between text-wala-ink-secondary">
          <span>Total de la venta:</span>
          <span class="font-medium text-wala-ink">S/ {{ totalAmount.toFixed(2) }}</span>
        </div>
        <div class="flex justify-between text-wala-ink-secondary">
          <span>Abono inicial:</span>
          <span class="font-medium text-wala-out">S/ 0.00 (Crédito Total)</span>
        </div>
        <div
          class="flex justify-between text-wala-ink font-semibold border-t border-wala-out/20 pt-2"
        >
          <span>Saldo pendiente:</span>
          <span class="text-wala-out">S/ {{ totalAmount.toFixed(2) }}</span>
        </div>
      </div>

      <!-- Fecha prometida de pago (Crédito / Parcial) -->
      <div
        v-if="paymentType === 'partial' || paymentType === 'credit'"
        class="bg-wala-quote border border-wala-divider rounded-xl p-4 space-y-2.5 text-sm"
      >
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <label class="text-xs font-semibold text-wala-ink">
            Fecha prometida de cobro (Opcional)
          </label>
          <span class="text-xs text-wala-ink-muted">Para seguimiento en Cobranzas</span>
        </div>
        <input
          v-model="promisedPaymentDate"
          type="date"
          class="w-full px-3 py-2 bg-wala-surface border border-wala-divider rounded-lg text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
        />
        <div class="flex flex-wrap gap-1.5">
          <button
            type="button"
            @click="setPromisedDatePreset(7)"
            class="px-2.5 py-1 text-xs font-medium rounded-lg bg-wala-surface border border-wala-divider text-wala-ink hover:bg-wala-muted transition-colors wala-focus"
          >
            En 7 días
          </button>
          <button
            type="button"
            @click="setPromisedDatePreset(15)"
            class="px-2.5 py-1 text-xs font-medium rounded-lg bg-wala-surface border border-wala-divider text-wala-ink hover:bg-wala-muted transition-colors wala-focus"
          >
            En 15 días
          </button>
          <button
            type="button"
            @click="setPromisedDateEndOfMonth"
            class="px-2.5 py-1 text-xs font-medium rounded-lg bg-wala-surface border border-wala-divider text-wala-ink hover:bg-wala-muted transition-colors wala-focus"
          >
            Fin de mes
          </button>
          <button
            v-if="promisedPaymentDate"
            type="button"
            @click="promisedPaymentDate = ''"
            class="px-2.5 py-1 text-xs font-medium rounded-lg text-wala-ink-muted hover:text-wala-ink ml-auto transition-colors wala-focus"
          >
            Limpiar
          </button>
        </div>
      </div>
    </div>

    <!-- Indicador de selección -->
    <div v-if="selectedMethod && paymentType" class="text-center">
      <div
        class="inline-flex items-center gap-2 px-4 py-2 bg-wala-muted rounded-full text-xs font-medium text-wala-ink-secondary"
      >
        <Check class="w-4 h-4 text-wala-in" />
        <span>
          {{ paymentType === "complete" ? "Pago completo" : (paymentType === "credit" ? "Crédito total" : "Abono parcial") }}
          por
          {{ methodLabels[selectedMethod] }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from "vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { useToast } from "@/composables/useToast";
import { useSubscription } from "@/composables/useSubscription";
import { useRoute } from "vue-router";
import { BrightCrown, Coins, SmartphoneDevice, ShieldCheck, WarningCircle, Check } from "@iconoir/vue";
import { round2 } from "@/utils/mathUtils";

const route = useRoute();

const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const { isPremium } = useSubscription();

const { warning, success, premium } = useToast();

// Estado local
const selectedMethod = ref(null);
const paymentType = ref("complete"); // 'complete' | 'partial' | 'credit'
const partialAmount = ref(0);
const validationError = ref("");
const partialAmountInput = ref(null);

// Detracción SPOT
const detractionRate = ref(1.5); // Tasa por defecto 1.5%

// Labels para mostrar
const methodLabels = {
  cash: "Efectivo",
  bank: "Banco",
  yape: "Yape",
  plin: "Plin",
};

// Computed
const totalAmount = computed(() => {
  const items = transactionStore.transactionToAdd.value.items || [];

  if (items.length === 0) {
    return round2(transactionStore.transactionToAdd.value.amount || 0);
  }

  const total = items.reduce((sum, item) => {
    const price = Number(item.price) || 0;
    const quantity = Number(item.quantity) || 0;
    return sum + price * quantity;
  }, 0);

  const packaging = Number(transactionStore.transactionToAdd.value?.packagingCost) || 0;
  const isFree = transactionStore.transactionToAdd.value?.isDeliveryFree === true;
  const isDeliveryWhatsapp = transactionStore.transactionToAdd.value?.salesChannel === 'DELIVERY' && transactionStore.transactionToAdd.value?.deliveryPlatform === 'whatsapp';
  const delivery = (!isFree && isDeliveryWhatsapp) ? (Number(transactionStore.transactionToAdd.value?.deliveryCost) || 0) : 0;
  return round2(total + packaging + delivery);
});

const isCooperativaAgricola = computed(() => {
  const industry = businessStore.business?.industry || userStore.currentBusiness?.industry;
  return industry === 'cooperativa_agricola';
});

const isSubjectToDetraction = computed(() => {
  return isCooperativaAgricola.value && totalAmount.value > 700;
});

const detractionAmount = computed(() => {
  if (!isSubjectToDetraction.value) return 0;
  const rate = Number(detractionRate.value) || 0;
  return round2(totalAmount.value * (rate / 100));
});

const netAmount = computed(() => {
  if (!isSubjectToDetraction.value) return totalAmount.value;
  return round2(Math.max(0, totalAmount.value - detractionAmount.value));
});

const balance = computed(() => {
  if (paymentType.value === "credit") {
    return totalAmount.value;
  }
  if (paymentType.value === "partial" && partialAmount.value > 0) {
    return Math.max(totalAmount.value - partialAmount.value, 0);
  }
  return 0;
});

// Funciones
function selectPaymentMethod(method) {
  selectedMethod.value = method;
  validationError.value = "";
}

function handlePartialAmountInputFocus() {
  setPaymentType("partial");

  if (!isPremium.value) {
    // Auto-cambiar a pago completo y ajustar el monto para mejor UX
    paymentType.value = "complete";
    validationError.value = "";

    // Reducir el partialAmount en 1 para que si el usuario vuelve a "Pago Parcial"
    // tenga un valor válido y no se dispare la validación automáticamente
    partialAmount.value = Math.max(0, totalAmount.value - 1);

    // Mostrar toast informativo con delay para asegurar visibilidad
    nextTick(() => {
      premium("Registra abonos o pagos parciales", {
        actionLink: {
          text: "Actualiza a Wala Pro",
          route: `/business/${route.params.businessId}/pro`,
        },
      });

      console.log("🔔 Toast mostrado");
    });
    return;
  }

  nextTick(() => {
    if (partialAmountInput.value) {
      partialAmountInput.value.blur();
    }
  });
}

function handleCreditSelect() {
  setPaymentType("credit");

  if (!isPremium.value) {
    // Auto-cambiar a pago completo y ajustar el monto para mejor UX
    paymentType.value = "complete";
    validationError.value = "";

    // Mostrar toast informativo con delay para asegurar visibilidad
    nextTick(() => {
      premium("Registra ventas a crédito o pagos parciales", {
        actionLink: {
          text: "Actualiza a Wala Pro",
          route: `/business/${route.params.businessId}/pro`,
        },
      });

      console.log("🔔 Toast mostrado");
    });
    return;
  }

  partialAmount.value = 0;
  validationError.value = "";
}

function setPaymentType(type) {
  paymentType.value = type;
  validationError.value = "";
  // NO resetear partialAmount para mantener el valor si el usuario quiere volver
}

const promisedPaymentDate = ref("");

function toDateInputValue(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function setPromisedDatePreset(days) {
  const target = new Date();
  target.setDate(target.getDate() + days);
  promisedPaymentDate.value = toDateInputValue(target);
}

function setPromisedDateEndOfMonth() {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  promisedPaymentDate.value = toDateInputValue(end);
}

function handlePartialAmountInput() {
  // Limitar automáticamente al máximo permitido
  if (partialAmount.value > totalAmount.value) {
    partialAmount.value = totalAmount.value;

    // Mostrar notificación de límite
    warning(`El máximo posible es S/ ${totalAmount.value.toFixed(2)}`);
  }
}

function handleEnterKey() {
  // Activar el botón "Siguiente" si está habilitado
  const btnNext = document.querySelector("#btn-next button");
  if (btnNext && !btnNext.disabled) {
    btnNext.click();
  }
}

// Validación en tiempo real con auto-cambio a pago completo
watch([partialAmount, paymentType], () => {
  if (paymentType.value === "partial") {
    if (!partialAmount.value || partialAmount.value <= 0) {
      validationError.value = "El monto del abono debe ser mayor a 0";
    } else if (partialAmount.value >= totalAmount.value) {
      // Auto-cambiar a pago completo y ajustar el monto para mejor UX
      paymentType.value = "complete";
      validationError.value = "";

      // Reducir el partialAmount en 1 para que si el usuario vuelve a "Pago Parcial"
      // tenga un valor válido y no se dispare la validación automáticamente
      partialAmount.value = Math.max(0, totalAmount.value - 1);

      // Mostrar toast informativo con delay para asegurar visibilidad
      nextTick(() => {
        success("Cambiado a Pago Completo automáticamente");

        console.log("🔔 Toast mostrado");
      });
    } else {
      validationError.value = "";
    }
  } else if (paymentType.value === "credit") {
    validationError.value = "";
    partialAmount.value = 0;
  }
});

// Al avanzar, guardar la información en el store
watch(
  [selectedMethod, paymentType, partialAmount, detractionRate, isSubjectToDetraction, promisedPaymentDate],
  () => {
    if (selectedMethod.value && paymentType.value) {
      const isPartial = paymentType.value === "partial" || paymentType.value === "credit";
      const amount = paymentType.value === "partial" ? partialAmount.value : (paymentType.value === "credit" ? 0 : null);

      const detractionData = isSubjectToDetraction.value ? {
        isSubjectToDetraction: true,
        detractionRate: Number(detractionRate.value) || 0,
        detractionAmount: detractionAmount.value,
        netAmount: netAmount.value,
        detractionAccount: 'detraction'
      } : null;

      console.log("🔄 StepPaymentMethod watch triggered:", {
        selectedMethod: selectedMethod.value,
        paymentType: paymentType.value,
        isPartial,
        partialAmount: partialAmount.value,
        amount,
        detractionData,
        validationError: validationError.value,
      });

      // Solo guardar si la validación es correcta
      if (isPartial && validationError.value) {
        console.log("⚠️ No se guarda por validationError");
        return;
      }

      transactionStore.setPaymentInfo(selectedMethod.value, isPartial, amount, detractionData);
      transactionStore.transactionToAdd.value.promisedPaymentDate =
        isPartial && promisedPaymentDate.value
          ? new Date(`${promisedPaymentDate.value}T23:59:59`)
          : null;
    }
  },
  { deep: true },
);
</script>

<style scoped>
/* Animaciones sutiles */
button {
  @apply active:scale-95;
}

input[type="number"]::-webkit-inner-spin-button,
input[type="number"]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type="number"] {
  -moz-appearance: textfield;
}
</style>
