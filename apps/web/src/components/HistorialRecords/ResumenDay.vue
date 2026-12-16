<template>
  <div
    class="w-full bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-6"
    ref="resumenDayRef"
  >
    <!-- Header siempre visible (Regla de 3 segundos incluso colapsado) -->
    <button
      type="button"
      class="w-full flex items-center justify-between gap-3 text-left rounded-lg transition-colors wala-focus toggle-container"
      @click="handleToggleResume"
    >
      <div class="flex items-center gap-3 min-w-0">
        <span
          class="w-9 h-9 rounded-lg bg-wala-paper border border-wala-divider text-wala-ink flex items-center justify-center shrink-0"
        >
          <component
            :is="showResume ? EyeClosed : Eye"
            class="w-4 h-4"
          />
        </span>
        <div class="min-w-0">
          <h3 class="font-display text-base font-bold text-wala-ink">
            Resumen día
          </h3>
          <p class="text-xs text-wala-ink-muted truncate">
            {{
              showResume
                ? "Toca para contraer"
                : opening
                  ? "Mira cómo te fue hoy"
                  : "Apertura el día para ver detalle"
            }}
          </p>
        </div>
      </div>

      <!-- KPI visible incluso colapsado -->
      <div class="flex items-center gap-2.5 shrink-0">
        <div v-if="!showResume && opening" class="text-right hidden sm:block">
          <span
            class="block font-display text-base font-extrabold text-wala-ink tabular-nums"
          >
            S/ {{ saldoActual.toFixed(2) }}
          </span>
        </div>
        <span
          v-if="opening"
          :class="[
            'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold tabular-nums',
            resultadoOperacional > 0
              ? 'bg-wala-in-soft text-wala-in'
              : resultadoOperacional < 0
                ? 'bg-wala-out-soft text-wala-out'
                : 'bg-wala-muted text-wala-ink-secondary',
          ]"
        >
          {{ resultadoOperacional > 0 ? "+" : resultadoOperacional < 0 ? "-" : "" }}S/
          {{ Math.abs(resultadoOperacional).toFixed(2) }}
        </span>
      </div>
    </button>

    <!-- Contenedor completo expandido (sin cajas tintadas anidadas) -->
    <div
      v-if="showResume"
      class="mt-5 pt-5 border-t border-wala-divider space-y-5 wala-slide"
    >
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p
            class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
          >
            Saldo actual
          </p>
          <p
            class="font-display text-3xl sm:text-4xl font-extrabold text-wala-ink tabular-nums mt-0.5"
          >
            S/ {{ saldoActual.toFixed(2) }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">
            Saldo inicial + resultado operativo de hoy
          </p>
        </div>

        <!-- Pills neutros por cuenta -->
        <div v-if="opening" class="flex flex-wrap gap-2">
          <span
            class="px-3 py-1 rounded-full bg-wala-paper border border-wala-divider text-xs font-medium text-wala-ink-secondary tabular-nums"
          >
            Efectivo · S/ {{ saldoActualCash.toFixed(2) }}
          </span>
          <span
            class="px-3 py-1 rounded-full bg-wala-paper border border-wala-divider text-xs font-medium text-wala-ink-secondary tabular-nums"
          >
            Bancos · S/ {{ saldoActualBank.toFixed(2) }}
          </span>
          <span
            v-if="showDetractionAccount"
            class="px-3 py-1 rounded-full bg-wala-highlight border border-wala-divider text-xs font-medium text-wala-ink tabular-nums"
          >
            Detracciones · S/ {{ saldoActualDetraction.toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- Fila horizontal limpia con divide-x -->
      <div
        v-if="opening"
        class="grid grid-cols-3 divide-x divide-wala-divider border-y border-wala-divider py-3.5"
      >
        <div class="pr-3">
          <span class="block text-xs text-wala-ink-muted">Saldo inicial</span>
          <span
            class="font-display text-sm sm:text-base font-bold text-wala-ink tabular-nums"
          >
            S/ {{ saldoInicial.toFixed(2) }}
          </span>
        </div>
        <div class="px-3">
          <span class="block text-xs text-wala-ink-muted">Ingresos</span>
          <span
            class="font-display text-sm sm:text-base font-bold text-wala-in tabular-nums"
          >
            +S/ {{ totalIngresos.toFixed(2) }}
          </span>
        </div>
        <div class="pl-3">
          <span class="block text-xs text-wala-ink-muted">Salidas</span>
          <span
            class="font-display text-sm sm:text-base font-bold text-wala-out tabular-nums"
          >
            -S/ {{ totalEgresos.toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- Ajustes por arqueo (solo si existe descuadre) -->
      <div
        v-if="opening && totalAjustesCierre && totalAjustesCierre !== 0"
        class="bg-wala-highlight/70 border border-wala-divider rounded-xl p-3.5 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <WarningCircle class="w-5 h-5 text-wala-ink shrink-0" />
          <div class="min-w-0">
            <h4 class="text-xs sm:text-sm font-semibold text-wala-ink">
              Correcciones por descuadre
            </h4>
            <p class="text-xs text-wala-ink-secondary">
              No son ventas ni salidas operativas
            </p>
          </div>
        </div>
        <div class="text-right shrink-0">
          <p class="text-xs text-wala-ink-muted">Ajuste neto</p>
          <p class="font-display text-base font-bold text-wala-ink tabular-nums">
            {{ totalAjustesCierre >= 0 ? "+" : "" }}S/
            {{ (totalAjustesCierre || 0).toFixed(2) }}
          </p>
        </div>
      </div>

      <!-- Footer y Compartir -->
      <div
        class="no-share-item flex flex-wrap items-center justify-between gap-3 text-xs text-wala-ink-muted"
      >
        <span>Basado en tus movimientos registrados hoy</span>
        <ShareButtonCloud
          :target-ref="resumenDayRef"
          file-name="resumen-dia-wala.png"
          share-title="Resumen del Día"
          component-type="resumen-dia"
          variant="card"
          button-description="Descarga o comparte tu resumen del día (Cloud)"
          :modifications="{
            hideElements: ['.share-button-container', '.toggle-container'],
            styleChanges: {
              '[ref=resumenDayRef]': {
                padding: '24px',
                backgroundColor: '#ffffff',
              },
            },
          }"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import {
  Eye,
  EyeClosed,
  WarningCircle,
} from "@iconoir/vue";
import { ref, computed, onMounted, watch, onBeforeUnmount } from "vue";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useAccountsBalanceFlowStore } from "@/stores/AccountsBalanceApp/accountsBalanceFlowStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { useToast } from "@/composables/useToast";
import { useSubscription } from "@/composables/useSubscription";
import { useRoute } from "vue-router";
import { BrightCrown } from "@iconoir/vue";
import ShareButton from "@/components/ShareButton.vue";
import ShareButtonCloud from "@/components/ShareButtonCloud.vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { isInitialPayment } from "@/utils/paymentCalculator";
import { isTimestampToday } from "@/utils/dateHelpers";

const route = useRoute();
const accountsBalanceFlowStore = useAccountsBalanceFlowStore();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const { isPremium } = useSubscription();
const { warning, success, premium } = useToast();

const showResume = ref(false);
const resumenDayRef = ref(null);

const accountsBalanceStore = useAccountsBalanceStore();
const transactionStore = useTransactionStore();

// ===== 🚀 MIGRACIÓN A DAILYSUMMARY =====
// Ahora el store carga datos desde dailySummary automáticamente
// Los computed properties del store ya están configurados para usar
// dailySummary cuando esté disponible (modo híbrido)

const getEffectiveAmount = (tx, targetAccount = null) => {
  if (tx.type === 'payment') {
    return tx.amount || 0;
  }
  if ((tx.type === 'income' || tx.type === 'expense') && tx.payments) {
    if (tx.payments.length > 0) {
      if (!isInitialPayment(tx.payments[0], tx)) {
        return 0;
      }
      const initial = tx.payments[0].amount || 0;
      if (tx.type === "income" && tx.isSubjectToDetraction && targetAccount !== "detraction") {
        return tx.netAmount ?? Math.max(0, initial - (tx.detractionAmount || 0));
      }
      return initial;
    }
    return 0; // Si el array de pagos está definido pero vacío, es 100% crédito y no ha salido dinero
  }
  if (tx.type === "income" && tx.isSubjectToDetraction) {
    if (targetAccount === "detraction") {
      return tx.detractionAmount || 0;
    }
    return tx.netAmount ?? (tx.amount - (tx.detractionAmount || 0));
  }
  return tx.amount || 0;
};

const isTransactionFromToday = (tx) => isTimestampToday(tx?.createdAt);

const todayTransactions = computed(() => {
  return (transactionStore.transactionsInStore.value || []).filter(isTransactionFromToday);
});

// Detección de Rubro / Transacciones con detracción
const isCooperativaAgricola = computed(() => {
  const industry = businessStore.business?.industry || userStore.currentBusiness?.industry;
  return industry === "cooperativa_agricola";
});

const hasDetractionTransactions = computed(() => {
  const txs = todayTransactions.value;
  return txs.some(
    (tx) =>
      tx.isSubjectToDetraction ||
      (tx.detractionOut || 0) > 0 ||
      tx.account === "detraction" ||
      tx.toAccount === "detraction" ||
      tx.fromAccount === "detraction"
  );
});

const showDetractionAccount = computed(() => {
  return isCooperativaAgricola.value || hasDetractionTransactions.value;
});

// Usar los cálculos del store (ahora híbrido con dailySummary)
const opening = computed(() => accountsBalanceStore.openingTransaction);
const saldoInicial = computed(() => accountsBalanceStore.saldoInicial);

const totalIngresos = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.totalIngresos;
  }
  const incomes = txs
    .filter(tx => tx.type === 'income' && tx.category !== 'adjustment')
    .reduce((sum, tx) => sum + (tx.isSubjectToDetraction ? (tx.amount || 0) : getEffectiveAmount(tx)), 0);
  const clientPayments = txs
    .filter(tx => tx.type === 'payment' && (tx.clientId || tx.clientName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  return incomes + clientPayments;
});

const getRefundOutflow = (tx, targetAccount = null) => {
  if (!tx || tx.type !== 'refund') return 0;
  const hasSplit =
    tx.cashOut !== undefined || tx.bankOut !== undefined || tx.detractionOut !== undefined;
  if (hasSplit) {
    if (targetAccount === 'cash') return Number(tx.cashOut || 0);
    if (targetAccount === 'bank') return Number(tx.bankOut || 0);
    if (targetAccount === 'detraction') return Number(tx.detractionOut || 0);
    return Number(tx.cashOut || 0) + Number(tx.bankOut || 0) + Number(tx.detractionOut || 0);
  }
  const amt = Number(tx.amount || 0);
  if (!targetAccount) return amt;
  if (targetAccount === 'cash' && tx.account === 'cash') return amt;
  if (targetAccount === 'detraction' && tx.account === 'detraction') return amt;
  if (targetAccount === 'bank' && (tx.account === 'bank' || tx.account === 'yape' || tx.account === 'plin')) return amt;
  return 0;
};

const totalEgresos = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.totalEgresos;
  }
  const expenses = txs
    .filter(tx => tx.type === 'expense' && tx.category !== 'adjustment')
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const supplierPayments = txs
    .filter(tx => tx.type === 'payment' && (tx.supplierId || tx.supplierName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const refundsOut = txs
    .filter(tx => tx.type === 'refund')
    .reduce((sum, tx) => sum + getRefundOutflow(tx, null), 0);
  return expenses + supplierPayments + refundsOut;
});

const totalAjustesCierre = computed(() => {
  return accountsBalanceStore.totalAjustesCierre;
});

const resultadoOperacional = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.resultadoOperacional;
  }
  return totalIngresos.value - totalEgresos.value;
});

const saldoActualCash = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.saldoActualCash;
  }
  const ingresosIn = txs
    .filter(tx => tx.type === 'income' && tx.account === 'cash' && tx.subcategory !== 'opening_adjustment')
    .reduce((sum, tx) => sum + getEffectiveAmount(tx, 'cash'), 0);
  const cobrosIn = txs
    .filter(tx => tx.type === 'payment' && tx.account === 'cash' && (tx.clientId || tx.clientName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const ingresos = ingresosIn + cobrosIn;

  const egresosOut = txs
    .filter(tx => tx.type === 'expense' && tx.account === 'cash' && tx.category !== 'adjustment')
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const pagosOut = txs
    .filter(tx => tx.type === 'payment' && tx.account === 'cash' && (tx.supplierId || tx.supplierName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const refundsCashOut = txs
    .filter(tx => tx.type === 'refund')
    .reduce((sum, tx) => sum + getRefundOutflow(tx, 'cash'), 0);
  const egresos = egresosOut + pagosOut + refundsCashOut;

  const transfersOut = txs
    .filter(tx => tx.type === 'transfer' && tx.fromAccount === 'cash')
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const transfersIn = txs
    .filter(tx => tx.type === 'transfer' && tx.toAccount === 'cash')
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const inicial = opening.value ? (opening.value.realCashBalance || 0) : accountsBalanceStore.saldoInicialCash;
  return inicial + ingresos - egresos - transfersOut + transfersIn;
});

const saldoActualBank = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.saldoActualBank;
  }
  const ingresosIn = txs
    .filter(tx => tx.type === 'income' && tx.account === 'bank' && tx.subcategory !== 'opening_adjustment')
    .reduce((sum, tx) => sum + getEffectiveAmount(tx, 'bank'), 0);
  const cobrosIn = txs
    .filter(tx => tx.type === 'payment' && tx.account === 'bank' && (tx.clientId || tx.clientName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const ingresos = ingresosIn + cobrosIn;

  const egresosOut = txs
    .filter(tx => tx.type === 'expense' && tx.account === 'bank' && tx.category !== 'adjustment')
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const pagosOut = txs
    .filter(tx => tx.type === 'payment' && tx.account === 'bank' && (tx.supplierId || tx.supplierName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const refundsBankOut = txs
    .filter(tx => tx.type === 'refund')
    .reduce((sum, tx) => sum + getRefundOutflow(tx, 'bank'), 0);
  const egresos = egresosOut + pagosOut + refundsBankOut;

  const transfersOut = txs
    .filter(tx => tx.type === 'transfer' && tx.fromAccount === 'bank')
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const transfersIn = txs
    .filter(tx => tx.type === 'transfer' && tx.toAccount === 'bank')
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const inicial = opening.value ? (opening.value.realBankBalance || 0) : accountsBalanceStore.saldoInicialBank;
  return inicial + ingresos - egresos - transfersOut + transfersIn;
});

const saldoActualDetraction = computed(() => {
  const txs = todayTransactions.value;
  const fromIncomes = txs
    .filter((tx) => tx.type === "income" && tx.isSubjectToDetraction)
    .reduce((sum, tx) => sum + (tx.detractionAmount || 0), 0);
  const directIncomes = txs
    .filter((tx) => tx.type === "income" && tx.account === "detraction" && !tx.isSubjectToDetraction)
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersIn = txs
    .filter((tx) => tx.type === "transfer" && tx.toAccount === "detraction")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  const egresosOut = txs
    .filter((tx) => tx.type === "expense" && tx.account === "detraction" && tx.category !== "adjustment")
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const refundsDetractionOut = txs
    .filter((tx) => tx.type === "refund")
    .reduce((sum, tx) => sum + getRefundOutflow(tx, "detraction"), 0);
  const transfersOut = txs
    .filter((tx) => tx.type === "transfer" && tx.fromAccount === "detraction")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);

  return fromIncomes + directIncomes + transfersIn - egresosOut - refundsDetractionOut - transfersOut;
});

const saldoActual = computed(() => {
  const txs = todayTransactions.value;
  if (txs.length === 0) {
    return accountsBalanceStore.saldoActual;
  }
  return (
    saldoActualCash.value +
    saldoActualBank.value +
    (showDetractionAccount.value ? saldoActualDetraction.value : 0)
  );
});

// 🔄 Watch para detectar cambios en transacciones y recargar automáticamente
watch(
  () => accountsBalanceStore.transactions,
  async (newTransactions) => {
    if (newTransactions && newTransactions.length > 0) {
      console.log(
        "🔄 ResumenDay - Detectados cambios en transacciones, recargando...",
      );
      await accountsBalanceStore.forceReloadSummary();
    }
  },
  { deep: true },
);

// 🔄 Watch para detectar cambios en dailySummary directamente
watch(
  () => accountsBalanceStore.dailySummary,
  (newSummary, oldSummary) => {
    if (newSummary) {
      console.log("✅ ResumenDay - DailySummary actualizado automáticamente");

      // Log de diagnóstico cuando cambia
      if (oldSummary && newSummary !== oldSummary) {
        console.log("📊 Valores actualizados en ResumenDay:");
        console.log("   - Saldo inicial:", saldoInicial.value);
        console.log("   - Total ingresos:", totalIngresos.value);
        console.log("   - Total egresos:", totalEgresos.value);
        console.log("   - Resultado operacional:", resultadoOperacional.value);
        console.log("   - Saldo actual:", saldoActual.value);
      }
    }
  },
  { deep: true },
);

// Inicialización
onMounted(async () => {
  console.log("📊 ResumenDay - Montando componente...");

  // 🔥 NUEVO: Iniciar listener en tiempo real
  console.log("🔥 Iniciando listener en tiempo real de dailySummary...");
  accountsBalanceStore.startDailySummaryListener();

  // OPCIÓN A: Cargar dailySummary inicial
  const loaded = await accountsBalanceStore.loadFromDailySummary();

  if (loaded) {
    console.log("✅ ResumenDay - DailySummary cargado exitosamente");
    console.log("   Fuente de datos: Backend pre-calculado (dailySummary)");
    console.log("   🔥 Listener activo - se actualizará automáticamente");

    // ⚡ OPTIMIZACIÓN: Marcar datos como cargados para AccountBalanceApp
    accountsBalanceFlowStore.markDataAsLoaded();
  } else {
    console.log(
      "ℹ️ ResumenDay - DailySummary no disponible, usando cálculo manual",
    );
    console.log("   Fuente de datos: Transacciones locales (fallback)");
    console.log("   🔥 Listener activo - esperando primera transacción");
  }

  // Log de diagnóstico
  console.log("📈 Valores cargados:");
  console.log("   - Saldo inicial:", saldoInicial.value);
  console.log("   - Total ingresos:", totalIngresos.value);
  console.log("   - Total egresos:", totalEgresos.value);
  console.log("   - Resultado operacional:", resultadoOperacional.value);
  console.log("   - Saldo actual:", saldoActual.value);
});

// 🛑 Detener listener cuando el componente se desmonta
onBeforeUnmount(() => {
  console.log(
    "🛑 ResumenDay - Desmontando componente y deteniendo listener...",
  );
  accountsBalanceStore.stopDailySummaryListener();
});

// Función para manejar el toggle del resumen
const handleToggleResume = () => {
  if (!opening.value) {
    warning("Debes aperturar el día para ver el resumen.");
    return;
  }
  showResume.value = !showResume.value;
};
</script>
