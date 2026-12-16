<template>
  <div
    v-if="show"
    class="fixed inset-0 z-50 overflow-y-auto bg-wala-ink/40 flex items-center justify-center p-4"
    @click.self="close"
  >
    <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
      <!-- Header -->
      <div class="px-6 py-4 border-b border-wala-divider flex items-center justify-between shrink-0">
        <h3 class="font-display font-bold text-wala-ink text-lg">Registrar Abono</h3>
        <button
          type="button"
          @click="close"
          class="min-h-[44px] min-w-[44px] -mr-2 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors wala-focus"
          aria-label="Cerrar modal"
        >
          <Xmark class="w-5 h-5" />
        </button>
      </div>

      <!-- Body (Scrollable) -->
      <div class="p-6 overflow-y-auto space-y-5 flex-1">
        <!-- Resumen de Deuda -->
        <div class="bg-wala-paper border border-wala-divider rounded-xl p-4">
          <p class="font-display text-xs text-wala-ink-muted uppercase tracking-wider font-bold mb-1">
            Total Pendiente
          </p>
          <p class="font-display text-3xl font-extrabold text-wala-out tabular-nums">
            S/ {{ remaining.toFixed(2) }}
          </p>
          <p class="text-xs text-wala-ink-secondary mt-1">
            Gasto: {{ transaction.description || "Gasto" }}
          </p>
        </div>

        <!-- Ajustar Precio Pactado (solo si es Acopio) -->
        <div
          v-if="transaction.acopioId"
          class="bg-wala-system-soft/60 border border-wala-system/25 rounded-xl p-4 space-y-2.5"
        >
          <div class="flex justify-between items-center gap-2">
            <span class="font-display text-xs text-wala-system uppercase tracking-wider font-bold">
              Gasto por Acopio
            </span>
            <button
              type="button"
              @click="toggleAdjustPrice"
              class="min-h-[44px] px-2 -my-2 text-xs font-semibold text-wala-system hover:underline rounded-lg wala-focus"
            >
              {{ isAdjustingPrice ? "Cancelar Ajuste" : "Ajustar Precio Pactado" }}
            </button>
          </div>

          <p class="text-xs text-wala-ink-secondary">
            Cantidad acopiada:
            <span class="font-semibold text-wala-ink tabular-nums">
              {{ acopioQuantity.toFixed(2) }} {{ acopioUnit }}
            </span>
          </p>

          <div v-if="isAdjustingPrice" class="space-y-2 pt-2.5 border-t border-wala-system/20">
            <label class="block text-sm font-medium text-wala-ink">
              Nuevo Precio Unitario Pactado
            </label>
            <div class="relative">
              <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-wala-ink-muted text-sm">
                S/
              </span>
              <input
                v-model.number="adjustedUnitPrice"
                type="number"
                step="0.01"
                min="0"
                class="w-full pl-9 pr-4 min-h-[44px] border border-wala-divider bg-wala-surface rounded-xl focus:border-wala-primary focus:outline-none text-base sm:text-sm font-bold text-wala-ink tabular-nums wala-focus"
                placeholder="0.00"
              />
            </div>
            <div class="flex justify-between text-xs text-wala-ink-secondary pt-1">
              <span>Nuevo total de deuda:</span>
              <span class="font-bold text-wala-system tabular-nums">
                S/ {{ adjustedTotalAmount.toFixed(2) }}
              </span>
            </div>
          </div>
        </div>

        <!-- Método de pago -->
        <div class="space-y-2">
          <label class="block font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
            Método de Pago
          </label>
          <div class="grid grid-cols-2 gap-3">
            <button
              type="button"
              @click="selectedAccount = 'cash'"
              :class="[
                'min-h-[44px] py-2.5 px-4 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 text-sm wala-focus',
                selectedAccount === 'cash'
                  ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-in'
                  : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:bg-wala-muted'
              ]"
            >
              <Cash class="w-4 h-4 shrink-0" />
              <span>Efectivo</span>
            </button>

            <button
              type="button"
              @click="selectedAccount = 'bank'"
              :class="[
                'min-h-[44px] py-2.5 px-4 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 text-sm wala-focus',
                selectedAccount === 'bank'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-system'
                  : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:bg-wala-muted'
              ]"
            >
              <SmartphoneDevice class="w-4 h-4 shrink-0" />
              <span>Yape / Plin</span>
            </button>
          </div>
        </div>

        <!-- Tipo de abono -->
        <div class="space-y-2">
          <label class="block font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
            Monto del abono
          </label>
          <div class="space-y-2">
            <label class="flex items-center gap-3 p-3.5 min-h-[44px] rounded-xl border border-wala-divider bg-wala-paper hover:bg-wala-muted/50 cursor-pointer transition-colors">
              <input
                v-model="paymentType"
                type="radio"
                value="complete"
                class="w-4 h-4 accent-wala-primary border-wala-divider wala-focus"
              />
              <div class="flex-1">
                <span class="text-sm font-semibold text-wala-ink">Liquidar deuda total</span>
                <span class="text-xs text-wala-ink-muted block tabular-nums">
                  Pagar los S/ {{ remaining.toFixed(2) }} ahora
                </span>
              </div>
            </label>

            <label class="flex items-center gap-3 p-3.5 min-h-[44px] rounded-xl border border-wala-divider bg-wala-paper hover:bg-wala-muted/50 cursor-pointer transition-colors">
              <input
                v-model="paymentType"
                type="radio"
                value="partial"
                class="w-4 h-4 accent-wala-primary border-wala-divider wala-focus"
              />
              <div class="flex-1">
                <span class="text-sm font-semibold text-wala-ink">Abono parcial</span>
                <span class="text-xs text-wala-ink-muted block">Pagar una parte del saldo</span>
              </div>
            </label>
          </div>
        </div>

        <!-- Input Monto Parcial -->
        <div
          v-if="paymentType === 'partial'"
          class="space-y-2 bg-wala-paper p-4 rounded-xl border border-wala-divider"
        >
          <label class="block text-sm font-medium text-wala-ink">Monto a abonar</label>
          <div class="relative">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-wala-ink-muted text-sm">
              S/
            </span>
            <input
              v-model.number="paymentAmount"
              type="number"
              step="0.01"
              min="0.01"
              :max="remaining"
              class="w-full pl-9 pr-4 min-h-[44px] border border-wala-divider bg-wala-surface rounded-xl focus:border-wala-primary focus:outline-none text-base sm:text-sm font-bold text-wala-ink tabular-nums wala-focus"
              placeholder="0.00"
              @input="validateAmount"
            />
          </div>
          <div class="flex justify-between text-xs text-wala-ink-secondary pt-1">
            <span>Nuevo saldo pendiente:</span>
            <span class="font-bold text-wala-out tabular-nums">
              S/ {{ newBalance.toFixed(2) }}
            </span>
          </div>
        </div>

        <!-- Notas -->
        <div>
          <label class="block font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider mb-1.5">
            Notas / Descripción (Opcional)
          </label>
          <textarea
            v-model="notes"
            rows="2"
            data-preserve-case="true"
            placeholder="Ej: Pago de cuota de fin de mes..."
            class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-paper rounded-xl focus:border-wala-primary focus:outline-none text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted wala-focus"
          ></textarea>
        </div>

        <!-- Error / Alerta de Caja -->
        <div
          v-if="validationError"
          class="bg-wala-highlight border border-wala-divider text-wala-ink rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2"
          role="alert"
        >
          <WarningTriangle class="w-4 h-4 text-wala-primary shrink-0" />
          <span>{{ validationError }}</span>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-6 py-4 border-t border-wala-divider flex gap-3 shrink-0">
        <button
          type="button"
          @click="close"
          class="flex-1 min-h-[48px] px-4 border border-wala-divider bg-wala-surface rounded-xl text-wala-ink font-semibold hover:bg-wala-muted transition-colors text-sm wala-focus"
        >
          Cancelar
        </button>
        <button
          type="button"
          @click.prevent="handlePaymentClick"
          :disabled="isSubmitting || (hasOpeningToday && (!!validationError || !selectedAccount))"
          :class="[
            'flex-1 min-h-[48px] px-4 font-semibold rounded-xl transition-colors text-sm flex items-center justify-center gap-2 wala-focus',
            !hasOpeningToday
              ? 'bg-wala-muted text-wala-ink-muted cursor-not-allowed'
              : 'bg-wala-system hover:bg-wala-system-hover text-white disabled:opacity-50 disabled:cursor-not-allowed'
          ]"
        >
          <span v-if="isSubmitting" class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
          <span>Registrar Pago</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onUnmounted } from "vue";
import { useRoute } from "vue-router";
import { Cash, SmartphoneDevice, WarningTriangle, Xmark } from "@iconoir/vue";
import { useAccountsPayable } from "@/composables/useAccountsPayable";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useToast } from "@/composables/useToast";
import { useAcopioStore } from "@/stores/acopioStore";

const props = defineProps({
  show: Boolean,
  transaction: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(["close", "payment-registered"]);

const route = useRoute();
const { addPaymentToExpenseTransaction } = useAccountsPayable();
const transactionStore = useTransactionStore();
const accountsBalanceStore = useAccountsBalanceStore();
const acopioStore = useAcopioStore();
const { success, error, warning } = useToast();

const isSubmitting = ref(false);
const selectedAccount = ref("cash"); // 'cash' | 'bank'
const paymentType = ref("complete"); // 'complete' | 'partial'
const paymentAmount = ref(0);
const notes = ref("");
const validationError = ref("");

// Estado de verificación de apertura de caja
const hasOpeningToday = ref(true); // Default true mientras verifica para no bloquear falsamente
const isCheckingOpening = ref(false);

async function checkOpeningStatus() {
  isCheckingOpening.value = true;
  try {
    // 1. Verificar en stores de memoria local
    if (accountsBalanceStore.dailySummary?.hasOpening || accountsBalanceStore.openingTransaction) {
      hasOpeningToday.value = true;
      return;
    }
    const transactions = transactionStore.transactionsInStore?.value || transactionStore.transactionsInStore || [];
    if (Array.isArray(transactions) && transactions.some((t) => t.type === "opening")) {
      hasOpeningToday.value = true;
      return;
    }

    // 2. Cargar dailySummary desde backend
    const loaded = await accountsBalanceStore.loadFromDailySummary();
    if (loaded && (accountsBalanceStore.dailySummary?.hasOpening || accountsBalanceStore.openingTransaction)) {
      hasOpeningToday.value = true;
      return;
    }

    // 3. Consulta de respaldo directa a Firestore
    const { getFirestore, doc, getDoc, collection, query, where, getDocs, limit } = await import("firebase/firestore");
    const db = getFirestore();
    const businessId = route.params.businessId || transactionStore.businessId || (await import("@/stores/businessStore")).useBusinessStore().getBusinessId;

    if (businessId) {
      const today = new Date();
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, "0");
      const day = String(today.getDate()).padStart(2, "0");
      const dayString = `${year}-${month}-${day}`;

      const summaryRef = doc(db, `businesses/${businessId}/dailySummaries/${dayString}`);
      const summarySnap = await getDoc(summaryRef);

      if (summarySnap.exists() && (summarySnap.data().hasOpening || summarySnap.data().openingData)) {
        hasOpeningToday.value = true;
        return;
      }

      const q = query(
        collection(db, `businesses/${businessId}/transactions`),
        where("type", "==", "opening"),
        limit(1)
      );
      const qSnap = await getDocs(q);
      if (!qSnap.empty) {
        hasOpeningToday.value = true;
        return;
      }
    }

    // Si ninguna fuente encontró apertura, la caja realmente no ha sido aperturada
    hasOpeningToday.value = false;
  } catch (err) {
    console.warn("⚠️ Error al verificar apertura de caja:", err);
    hasOpeningToday.value = true; // Permisivo en caso de error para no bloquear al usuario
  } finally {
    isCheckingOpening.value = false;
  }
}

async function handlePaymentClick() {
  if (!hasOpeningToday.value) {
    warning("Debes aperturar la caja del día antes de registrar un pago o liquidación", { duration: 4000 });
    return;
  }
  await submitPayment();
}

// Cierre del modal con la tecla Esc
function handleKeyDown(e) {
  if (e.key === "Escape" && props.show) {
    close();
  }
}

watch(
  () => props.show,
  (isShown) => {
    if (isShown) {
      checkOpeningStatus();
      window.addEventListener("keydown", handleKeyDown);
    } else {
      window.removeEventListener("keydown", handleKeyDown);
    }
  },
  { immediate: true }
);

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeyDown);
});

// Estado para ajuste de precio de acopios
const isAdjustingPrice = ref(false);
const adjustedUnitPrice = ref(0);

const acopioQuantity = computed(() => {
  return props.transaction.materialItems?.[0]?.quantity || 0;
});

const acopioUnit = computed(() => {
  return props.transaction.materialItems?.[0]?.unit || "uni";
});

const acopioCurrentPrice = computed(() => {
  return props.transaction.materialItems?.[0]?.cost || 0;
});

const adjustedTotalAmount = computed(() => {
  return acopioQuantity.value * (adjustedUnitPrice.value || 0);
});

function toggleAdjustPrice() {
  isAdjustingPrice.value = !isAdjustingPrice.value;
  if (isAdjustingPrice.value) {
    adjustedUnitPrice.value = acopioCurrentPrice.value;
  }
}

watch(
  () => props.transaction,
  (newVal) => {
    isAdjustingPrice.value = false;
    adjustedUnitPrice.value = newVal?.materialItems?.[0]?.cost || 0;
  },
  { immediate: true }
);

const remaining = computed(() => {
  if (isAdjustingPrice.value) {
    const totalPaid = props.transaction.totalPaid || 0;
    return Math.max(adjustedTotalAmount.value - totalPaid, 0);
  }
  return props.transaction.balance || 0;
});

const newBalance = computed(() => {
  const amt = paymentType.value === "complete" ? remaining.value : (paymentAmount.value || 0);
  return Math.max(remaining.value - amt, 0);
});

// Validación en tiempo real
watch([paymentType, paymentAmount, selectedAccount, remaining, hasOpeningToday], () => {
  validationError.value = "";

  if (!hasOpeningToday.value) {
    validationError.value = "Debes aperturar la caja antes de registrar un pago o liquidación";
    return;
  }

  if (!selectedAccount.value) {
    validationError.value = "Debes seleccionar una cuenta (Efectivo/Yape o Plin)";
    return;
  }

  if (paymentType.value === "partial") {
    if (!paymentAmount.value || paymentAmount.value <= 0) {
      validationError.value = "El monto del abono debe ser mayor a 0";
    } else if (paymentAmount.value > remaining.value) {
      validationError.value = `El abono no puede superar el saldo pendiente (S/ ${remaining.value.toFixed(2)})`;
    }
  }
});

function validateAmount() {
  if (paymentAmount.value > remaining.value) {
    paymentAmount.value = remaining.value;
  }
}

async function submitPayment() {
  if (!hasOpeningToday.value || validationError.value || !selectedAccount.value) return;

  isSubmitting.value = true;

  // 1. Si está ajustando el precio, actualizar el acopio primero
  if (isAdjustingPrice.value && props.transaction.acopioId) {
    try {
      await acopioStore.updateAcopioPrice(props.transaction.acopioId, adjustedUnitPrice.value);
    } catch (err) {
      error("Error al ajustar precio acordado del acopio: " + err.message);
      isSubmitting.value = false;
      return;
    }
  }

  const amountToPay = paymentType.value === "complete" ? remaining.value : paymentAmount.value;

  try {
    await addPaymentToExpenseTransaction(props.transaction.uuid, {
      amount: amountToPay,
      account: selectedAccount.value,
      notes: notes.value.trim() || `Abono de S/ ${amountToPay.toFixed(2)} registrado`,
    });

    success("Abono registrado con éxito");
    emit("payment-registered");
    close();
  } catch (err) {
    error("Error al registrar pago: " + err.message);
  } finally {
    isSubmitting.value = false;
  }
}

function close() {
  emit("close");
  paymentType.value = "complete";
  paymentAmount.value = 0;
  notes.value = "";
  validationError.value = "";
  isAdjustingPrice.value = false;
}
</script>
