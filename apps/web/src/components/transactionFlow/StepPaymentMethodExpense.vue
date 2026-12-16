<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Método de Pago
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona cómo se financiará este gasto
      </p>
      <p
        v-if="totalAmount > 0"
        class="text-base font-semibold text-wala-ink pt-1 tabular-nums"
      >
        Monto total:
        <span class="text-wala-out">S/ {{ totalAmount.toFixed(2) }}</span>
      </p>
    </div>

    <!-- Opciones de método de pago (Semántica unificada: Efectivo wala-in, Yape/Plin wala-system) -->
    <div class="grid grid-cols-2 gap-3.5 max-w-lg mx-auto">
      <!-- Efectivo -->
      <button
        type="button"
        @click="selectPaymentMethod('cash')"
        :disabled="!canSelectCash"
        :class="[
          'p-5 rounded-xl transition-colors flex flex-col items-center gap-3 w-full wala-focus',
          selectedMethod === 'cash'
            ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
            : !canSelectCash
            ? 'bg-wala-muted/60 text-wala-ink-muted cursor-not-allowed opacity-60 border border-wala-divider'
            : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-in/50 hover:text-wala-ink border border-wala-divider',
        ]"
      >
        <Coins :class="['w-8 h-8', selectedMethod === 'cash' ? 'text-wala-in' : 'text-wala-in/80']" />
        <div class="text-center">
          <span class="font-display text-base font-bold block text-wala-ink">Efectivo</span>
          <span class="text-xs text-wala-ink-muted block tabular-nums">Disponible: S/ {{ cashBalance.toFixed(2) }}</span>
        </div>
      </button>

      <!-- Yape / Plin (Banco) -->
      <button
        type="button"
        @click="selectPaymentMethod('bank')"
        :disabled="!canSelectBank"
        :class="[
          'p-5 rounded-xl transition-colors flex flex-col items-center gap-3 w-full wala-focus',
          selectedMethod === 'bank'
            ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
            : !canSelectBank
            ? 'bg-wala-muted/60 text-wala-ink-muted cursor-not-allowed opacity-60 border border-wala-divider'
            : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/50 hover:text-wala-ink border border-wala-divider',
        ]"
      >
        <SmartphoneDevice :class="['w-8 h-8', selectedMethod === 'bank' ? 'text-wala-system' : 'text-wala-system/80']" />
        <div class="text-center">
          <span class="font-display text-base font-bold block text-wala-ink">Yape / Plin</span>
          <span class="text-xs text-wala-ink-muted block tabular-nums">Disponible: S/ {{ bankBalance.toFixed(2) }}</span>
        </div>
      </button>
    </div>

    <!-- Advertencia de saldo general insuficiente -->
    <div
      v-if="!hasAnyValidAccount"
      class="max-w-md mx-auto bg-wala-out-soft border border-wala-out/30 rounded-xl p-4 text-center text-sm text-wala-out flex items-start gap-2.5"
    >
      <WarningTriangle class="w-5 h-5 shrink-0 mt-0.5" />
      <span>
        Fondos insuficientes en ambas cuentas (Efectivo: S/ {{ cashBalance.toFixed(2) }}, Yape/Plin: S/ {{ bankBalance.toFixed(2) }}) para realizar este pago.
      </span>
    </div>

    <!-- Tipo de pago: Completo o Abono -->
    <div v-if="selectedMethod" class="max-w-lg mx-auto space-y-4">
      <div class="bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider p-4 rounded-xl border border-wala-divider">
        <label class="block text-sm font-semibold text-wala-ink mb-3">
          ¿Se pagó el monto completo de este gasto?
        </label>

        <div class="space-y-2.5">
          <!-- Pago Completo -->
          <button
            type="button"
            @click="setPaymentType('complete')"
            :disabled="!canPayComplete"
            :class="[
              'w-full p-3.5 rounded-xl transition-colors flex items-center justify-between wala-focus',
              paymentType === 'complete'
                ? 'border-2 border-wala-in bg-wala-in-soft/50'
                : !canPayComplete
                ? 'bg-wala-muted/60 text-wala-ink-muted cursor-not-allowed opacity-60 border border-wala-divider'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-ink/30',
            ]"
          >
            <div class="flex items-center gap-3">
              <div
                :class="[
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                  paymentType === 'complete' ? 'border-wala-in' : 'border-wala-divider',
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
                  Se paga el total ahora
                </div>
              </div>
            </div>
            <span class="text-base font-bold text-wala-in tabular-nums"
              >S/ {{ totalAmount.toFixed(2) }}</span
            >
          </button>

          <!-- Abono / Pago Parcial -->
          <button
            type="button"
            @click="setPaymentType('partial')"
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
                  paymentType === 'partial' ? 'border-wala-primary' : 'border-wala-divider',
                ]"
              >
                <div
                  v-if="paymentType === 'partial'"
                  class="w-2.5 h-2.5 rounded-full bg-wala-primary"
                ></div>
              </div>
              <div class="text-left">
                <div class="font-semibold text-sm text-wala-ink">
                  Abono / Pago Parcial (A Crédito)
                </div>
                <div class="text-xs text-wala-ink-muted">
                  Se hace un abono inicial y el resto a cuenta por pagar
                </div>
              </div>
            </div>
          </button>

          <!-- Crédito Total -->
          <button
            type="button"
            @click="setPaymentType('credit')"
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
                  paymentType === 'credit' ? 'border-wala-out' : 'border-wala-divider',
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
                  Se compra a crédito sin realizar abono inicial (100% por pagar)
                </div>
              </div>
            </div>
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
            v-model.number="partialAmount"
            type="number"
            step="0.01"
            min="0"
            :max="totalAmount"
            class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-wala-divider bg-wala-surface focus:border-wala-primary wala-focus text-base sm:text-lg font-semibold text-wala-ink tabular-nums transition-colors"
            placeholder="0.00"
            @input="handlePartialAmountInput"
          />
        </div>

        <!-- Validación y cálculo de saldo -->
        <div class="space-y-2 text-sm tabular-nums pt-1">
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Total del gasto:</span>
            <span class="font-medium text-wala-ink">S/ {{ totalAmount.toFixed(2) }}</span>
          </div>
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Abono inicial:</span>
            <span class="font-semibold text-wala-primary"
              >S/ {{ (partialAmount || 0).toFixed(2) }}</span
            >
          </div>
          <div
            class="flex justify-between text-wala-ink font-semibold border-t border-wala-divider pt-2"
          >
            <span>Por pagar (Deuda):</span>
            <span class="text-wala-out">
              S/ {{ balance.toFixed(2) }}
            </span>
          </div>
        </div>
      </div>

      <!-- Resumen de crédito total -->
      <div
        v-if="paymentType === 'credit'"
        class="bg-wala-out-soft/40 p-4 rounded-xl space-y-2.5 text-sm border border-wala-out/25 tabular-nums"
      >
        <div class="flex justify-between text-wala-ink-secondary">
          <span>Total del gasto:</span>
          <span class="font-medium text-wala-ink">S/ {{ totalAmount.toFixed(2) }}</span>
        </div>
        <div class="flex justify-between text-wala-ink-secondary">
          <span>Abono inicial:</span>
          <span class="font-medium text-wala-out">S/ 0.00 (Crédito Total)</span>
        </div>
        <div
          class="flex justify-between text-wala-ink font-semibold border-t border-wala-out/20 pt-2"
        >
          <span>Por pagar (Deuda):</span>
          <span class="text-wala-out">S/ {{ totalAmount.toFixed(2) }}</span>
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
import { ref, computed, watch, onMounted } from "vue";
import { Coins, SmartphoneDevice, WarningTriangle, WarningCircle, Check } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAddStockFlowStore } from "@/stores/Inventory/AddStockFlow";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useToast } from "@/composables/useToast";
import { useRoute } from "vue-router";
import { round2 } from "@/utils/mathUtils";

const route = useRoute();
const transactionStore = useTransactionStore();
const addStockFlow = useAddStockFlowStore();
const accountsBalanceStore = useAccountsBalanceStore();
const { warning, success } = useToast();

const isAddStockFlow = computed(() => route.name === "AddStock");

// Estado local
const selectedMethod = ref(null);
const paymentType = ref("complete"); // 'complete' | 'partial' | 'credit'
const partialAmount = ref(0);
const validationError = ref("");

const methodLabels = {
  cash: "Efectivo",
  bank: "Banco",
};

// Cargar saldos de cuentas al montar
onMounted(async () => {
  await accountsBalanceStore.loadFromDailySummary();
  
  // Precargar método si ya estaba seleccionado en AddStock
  if (isAddStockFlow.value && addStockFlow.addStockData.account) {
    selectedMethod.value = addStockFlow.addStockData.account;
  } else if (!isAddStockFlow.value && transactionStore.transactionToAdd.value.account) {
    selectedMethod.value = transactionStore.transactionToAdd.value.account;
  }
});

// Balances
const cashBalance = computed(() => accountsBalanceStore.expectedFinalCash || 0);
const bankBalance = computed(() => accountsBalanceStore.expectedFinalBank || 0);

const activeBalance = computed(() => {
  if (selectedMethod.value === "cash") return cashBalance.value;
  if (selectedMethod.value === "bank") return bankBalance.value;
  return 0;
});

// Monto Total
const totalAmount = computed(() => {
  if (isAddStockFlow.value) {
    const qty = Number(addStockFlow.addStockData.quantity) || 0;
    const cost = Number(addStockFlow.addStockData.cost) || 0;
    return round2(qty * cost);
  }

  // Flujo normal de gasto
  const items = transactionStore.transactionToAdd.value.materialItems || [];
  if (items.length > 0) {
    return round2(items.reduce((sum, item) => sum + (Number(item.cost) || 0) * (Number(item.quantity) || 0), 0));
  }
  return round2(transactionStore.transactionToAdd.value.amount || 0);
});

const balance = computed(() => {
  if (paymentType.value === "credit") {
    return totalAmount.value;
  }
  if (paymentType.value === "partial") {
    return Math.max(totalAmount.value - (partialAmount.value || 0), 0);
  }
  return 0;
});

// Validaciones de selección de cuenta
const canSelectCash = computed(() => {
  // Siempre permitir, pero avisar en validación si no cubre el abono
  return true;
});

const canSelectBank = computed(() => {
  return true;
});

const hasAnyValidAccount = computed(() => {
  return cashBalance.value > 0 || bankBalance.value > 0;
});

const canPayComplete = computed(() => {
  if (!selectedMethod.value) return true;
  return activeBalance.value >= totalAmount.value;
});

// Funciones
function selectPaymentMethod(method) {
  selectedMethod.value = method;
  validationError.value = "";
  
  // Si seleccionó un método pero no puede pagar completo, auto-cambiar a parcial
  if (activeBalance.value < totalAmount.value) {
    paymentType.value = "partial";
    partialAmount.value = activeBalance.value;
    warning("Saldo insuficiente para pago completo, cambiado a Pago Parcial");
  } else {
    // Si puede pagar completo y el tipo estaba en complete
    if (paymentType.value === "complete") {
      partialAmount.value = 0;
    } else {
      // Si estaba en parcial, mantener
      partialAmount.value = Math.min(partialAmount.value, totalAmount.value - 0.01);
    }
  }
}

function setPaymentType(type) {
  if (type === "complete" && activeBalance.value < totalAmount.value) {
    warning("No tienes suficiente saldo disponible para realizar un Pago Completo");
    return;
  }
  paymentType.value = type;
  validationError.value = "";
  
  if (type === "credit") {
    partialAmount.value = 0;
  }
}

function handlePartialAmountInput() {
  if (partialAmount.value > totalAmount.value) {
    partialAmount.value = totalAmount.value;
    warning(`El máximo posible es S/ ${totalAmount.value.toFixed(2)}`);
  }
}

// Validaciones en tiempo real
watch([selectedMethod, paymentType, partialAmount, totalAmount], () => {
  validationError.value = "";

  if (!selectedMethod.value) {
    validationError.value = "Debes seleccionar un método de pago";
    return;
  }

  const currentPaid = paymentType.value === "complete" ? totalAmount.value : (partialAmount.value || 0);

  if (paymentType.value === "partial") {
    if (currentPaid <= 0) {
      validationError.value = "El abono inicial debe ser mayor a 0";
    } else if (currentPaid >= totalAmount.value) {
      paymentType.value = "complete";
      partialAmount.value = 0;
      success("Cambiado a Pago Completo automáticamente");
      return;
    }
  } else if (paymentType.value === "credit") {
    // Para crédito total, el pago inicial es 0 y es válido
    return;
  }

  // Validar contra saldo disponible en la cuenta (solo si se desembolsa dinero ahora)
  if (paymentType.value !== "credit" && currentPaid > activeBalance.value) {
    validationError.value = `Saldo insuficiente en ${methodLabels[selectedMethod.value]} (Disponible: S/ ${activeBalance.value.toFixed(2)})`;
  }
});

// Guardar información en stores correspondientes
watch(
  [selectedMethod, paymentType, partialAmount, validationError],
  () => {
    if (validationError.value) {
      // Si hay error de validación, invalidar la selección en el store
      if (isAddStockFlow.value) {
        addStockFlow.addStockData.account = null;
      } else {
        transactionStore.transactionToAdd.value.account = null;
      }
      return;
    }

    if (selectedMethod.value && paymentType.value) {
      const isPartial = paymentType.value === "partial" || paymentType.value === "credit";
      const paid = paymentType.value === "partial" ? partialAmount.value : (paymentType.value === "credit" ? 0 : totalAmount.value);
      const remains = paymentType.value === "partial" ? balance.value : (paymentType.value === "credit" ? totalAmount.value : 0);

      if (isAddStockFlow.value) {
        addStockFlow.addStockData.account = selectedMethod.value;
        addStockFlow.addStockData.paymentType = paymentType.value;
        addStockFlow.addStockData.paidAmount = paid;
        addStockFlow.addStockData.balance = remains;
        addStockFlow.addStockData.isPartial = isPartial;
      } else {
        // Guardar en el transactionStore normal
        transactionStore.setPaymentInfo(selectedMethod.value, isPartial, isPartial ? paid : null);
        transactionStore.transactionToAdd.value.amount = totalAmount.value;
      }
      
      console.log("💰 [StepPaymentMethodExpense] Guardados datos de pago:", {
        isAddStockFlow: isAddStockFlow.value,
        account: selectedMethod.value,
        paymentType: paymentType.value,
        paid,
        remains
      });
    }
  },
  { deep: true }
);
</script>

<style scoped>
button {
  transition: all 0.2s ease;
}
button:active:not(:disabled) {
  transform: scale(0.95);
}
</style>
