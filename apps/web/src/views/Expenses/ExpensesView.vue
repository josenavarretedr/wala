<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Header editorial + Selector de período -->
    <header
      class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="flex flex-col items-start gap-0.5 min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <router-link
            :to="{
              name: 'BusinessDashboard',
              params: { businessId: route.params.businessId },
            }"
            class="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink wala-focus rounded-lg pr-2 transition-colors"
          >
            <NavArrowLeft class="w-4 h-4 shrink-0" stroke-width="1.8" />
            <span>Inicio</span>
          </router-link>
          <span class="h-3.5 w-px bg-wala-divider" aria-hidden="true" />
          <router-link
            :to="{
              name: 'SalesView',
              params: { businessId: route.params.businessId },
              query: { range: selectedTimeRange },
            }"
            class="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink wala-focus rounded-lg px-2 transition-colors"
          >
            <span>Ver Ingresos</span>
            <ArrowRight class="w-4 h-4 shrink-0" stroke-width="1.8" />
          </router-link>
        </div>
        <h1
          class="font-display text-2xl font-extrabold text-wala-ink tracking-[-0.02em]"
        >
          Análisis de Gastos
        </h1>
      </div>

      <!-- Selector de período segmentado -->
      <div
        role="group"
        aria-label="Seleccionar período de análisis"
        class="bg-wala-surface border border-wala-divider rounded-xl p-1 inline-flex flex-wrap sm:flex-nowrap gap-1 max-w-full self-start sm:self-auto"
      >
        <button
          v-for="option in timeOptions"
          :key="option.value"
          type="button"
          @click="selectTimeRange(option.value)"
          :aria-pressed="selectedTimeRange === option.value"
          :class="[
            'min-h-[44px] px-3.5 py-2 text-xs sm:text-sm rounded-lg transition-colors wala-focus whitespace-nowrap',
            selectedTimeRange === option.value
              ? 'bg-wala-ink text-white font-semibold'
              : 'text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted/60 font-medium',
          ]"
        >
          {{ option.label }}
        </button>
      </div>
    </header>

    <!-- Fila 1: Banda KPI unificada (1 sola tarjeta plana) -->
    <PremiumLockWrapper
      :is-premium="isPremium"
      :is-locked="!isPremium && selectedTimeRange !== 'today'"
      @locked-click="handleLockedClick('totalExpenses')"
      class="rounded-xl"
    >
      <template #content="{ contentClasses }">
        <section
          aria-label="Resumen de gastos"
          class="bg-wala-surface border border-wala-divider rounded-xl"
        >
          <div
            class="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-wala-divider"
          >
            <TotalExpensesWidget
              :transactions="filteredTransactionsExpensesNotAdjusted"
              :previous-transactions="
                filteredPreviousTransactionsExpensesNotAdjusted
              "
              :period-label="currentPeriodLabel"
              :empty-comparison-text="emptyComparisonText"
              :content-classes="contentClasses"
            />
            <TicketsWidget
              :transactions="filteredTransactionsExpensesNotAdjusted"
              :previous-transactions="
                filteredPreviousTransactionsExpensesNotAdjusted
              "
              :period-label="currentPeriodLabel"
              :empty-comparison-text="emptyComparisonText"
              :content-classes="contentClasses"
            />
            <TicketsPricePromWidget
              :transactions="filteredTransactionsExpensesNotAdjusted"
              :previous-transactions="
                filteredPreviousTransactionsExpensesNotAdjusted
              "
              :period-label="currentPeriodLabel"
              :empty-comparison-text="emptyComparisonText"
              :content-classes="contentClasses"
            />
          </div>
        </section>
      </template>
    </PremiumLockWrapper>

    <!-- Fila 2: Distribución de Gastos (7 cols) + Mix por método de pago (5 cols) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      <div class="lg:col-span-7 min-w-0">
        <ExpensesCategoryWidget
          :transactions="filteredTransactionsExpensesNotAdjusted"
          :is-premium="isPremium"
          :is-locked="!isPremium && selectedTimeRange !== 'today'"
          @locked-click="handleLockedClick('category')"
        />
      </div>

      <div class="lg:col-span-5 min-w-0">
        <ExpensesAccountsWidget
          :transactions="filteredTransactionsExpensesNotAdjusted"
          title="Mix por método de pago"
          :is-premium="isPremium"
          :is-locked="!isPremium && selectedTimeRange !== 'today'"
          @locked-click="handleLockedClick('accounts')"
        />
      </div>
    </div>

    <!-- Fila 3: Tendencia de gastos (ancho completo) -->
    <div class="w-full min-w-0">
      <SparkLineChart
        :transactions="filteredTransactionsExpensesNotAdjusted"
        :previous-transactions="filteredPreviousTransactionsExpensesNotAdjusted"
        type="expense"
        :is-premium="isPremium"
        :is-locked="!isPremium && selectedTimeRange !== 'today'"
        @locked-click="handleLockedClick('sparkline')"
      />
    </div>
  </div>
</template>

<script setup>
import { NavArrowLeft, ArrowRight } from "@iconoir/vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import TotalExpensesWidget from "@/components/Expenses/TotalExpensesWidget.vue";
import TicketsWidget from "@/components/Expenses/TicketsWidget.vue";
import TicketsPricePromWidget from "@/components/Expenses/TicketsPricePromWidget.vue";
import ExpensesAccountsWidget from "@/components/Expenses/ExpensesAccountsWidget.vue";
import ExpensesCategoryWidget from "@/components/Expenses/ExpensesCategoryWidget.vue";
import SparkLineChart from "@/components/Expenses/SparkLineChart.vue";

import { ref, onMounted, watch, computed } from "vue";
import { useRoute } from "vue-router";
import { useTransaccion } from "@/composables/useTransaction";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";

const route = useRoute();
const { getTransactionsTodayCmps, getTransactionsRange } = useTransaccion();
const { isPremium } = useSubscription();
const { premium } = useToast();

const VALID_TIME_RANGES = ["today", "last15d", "last30d"];

const getInitialTimeRange = () => {
  const queryRange = route.query.range;
  return typeof queryRange === "string" && VALID_TIME_RANGES.includes(queryRange)
    ? queryRange
    : "today";
};

const selectedTimeRange = ref(getInitialTimeRange());

const timeOptions = [
  { value: "today", label: "Hoy" },
  { value: "last15d", label: "15 días" },
  { value: "last30d", label: "30 días" },
];

const transactions = ref([]);
const previousTransactions = ref([]);

const selectTimeRange = (value) => {
  // Si no es premium y selecciona un período que no sea "today"
  if (!isPremium.value && value !== "today") {
    const periodLabels = {
      last15d: "15 días",
      last30d: "30 días",
    };
    premium(
      `Los datos de ${
        periodLabels[value] || "períodos extendidos"
      } no pueden ser analizados.`,
      {
        actionLink: {
          text: "Actualiza a Wala Pro",
          route: `/business/${route.params.businessId}/pro`,
        },
      },
    );
    // Permitir el cambio visual pero los datos estarán bloqueados
  }

  selectedTimeRange.value = value;
};

// Manejar click en widgets bloqueados con mensajes contextuales
const handleLockedClick = (widgetType) => {
  const periodLabels = {
    today: "hoy",
    last15d: "últimos 15 días",
    last30d: "últimos 30 días",
  };

  const messages = {
    totalExpenses: `Análisis de gastos totales de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
    tickets: `Análisis de registros de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
    avgTicket: `Análisis de promedio por gasto de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
    accounts: `Desglose de métodos de pago de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
    category: `Desglose por categoría de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
    sparkline: `Gráfico de tendencias de ${
      periodLabels[selectedTimeRange.value]
    } no disponible.`,
  };

  premium(
    messages[widgetType] ||
      `Análisis de ${periodLabels[selectedTimeRange.value]} no disponible.`,
    {
      actionLink: {
        text: "Actualiza a Wala Pro",
        route: `/business/${route.params.businessId}/pro`,
      },
    },
  );
};

const filteredTransactionsExpensesNotAdjusted = computed(() => {
  return transactions.value.filter((transaction) => {
    return (
      transaction.type === "expense" && transaction.category !== "adjustment"
    );
  });
});

const filteredPreviousTransactionsExpensesNotAdjusted = computed(() => {
  return previousTransactions.value.filter((transaction) => {
    return (
      transaction.type === "expense" && transaction.category !== "adjustment"
    );
  });
});

const currentPeriodLabel = computed(() => {
  const labels = {
    today: "ayer",
    last15d: "15 días previos",
    last30d: "30 días previos",
  };
  return labels[selectedTimeRange.value] || "período anterior";
});

const emptyComparisonText = computed(() =>
  selectedTimeRange.value === "today"
    ? "Sin datos de ayer"
    : "Sin período previo",
);

watch(
  () => route.query.range,
  (newRange) => {
    if (
      typeof newRange === "string" &&
      VALID_TIME_RANGES.includes(newRange) &&
      newRange !== selectedTimeRange.value
    ) {
      selectedTimeRange.value = newRange;
    }
  },
);

watch(selectedTimeRange, () => {
  fetchTransactions();
});

onMounted(() => {
  fetchTransactions();
});

const fetchTransactions = async () => {
  const today = new Date();
  let currentStart, currentEnd, previousStart, previousEnd;

  if (selectedTimeRange.value === "today") {
    // Período actual: hoy
    currentStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );
    currentEnd = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1,
    );

    // Período anterior: ayer
    previousStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 1,
    );
    previousEnd = currentStart;

    // Para "today" usamos getTransactionsTodayCmps para el período actual
    transactions.value = await getTransactionsTodayCmps();

    // Y obtenemos ayer por separado
    previousTransactions.value = await getTransactionsRange(
      previousStart,
      previousEnd,
    );
  } else if (selectedTimeRange.value === "last15d") {
    // Período actual: últimos 15 días (hoy - 14 días hasta hoy)
    currentStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 14,
    );
    currentEnd = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1,
    );

    // Período anterior: 15 días previos
    previousStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 29,
    );
    previousEnd = currentStart;

    // Una consulta grande para ambos períodos
    const allTransactions = await getTransactionsRange(
      previousStart,
      currentEnd,
    );

    // Separar en cliente
    transactions.value = allTransactions.filter((tx) => {
      const txDate = tx.createdAt?.toDate?.() || new Date(tx.createdAt);
      return txDate >= currentStart && txDate < currentEnd;
    });

    previousTransactions.value = allTransactions.filter((tx) => {
      const txDate = tx.createdAt?.toDate?.() || new Date(tx.createdAt);
      return txDate >= previousStart && txDate < previousEnd;
    });
  } else if (selectedTimeRange.value === "last30d") {
    // Período actual: últimos 30 días
    currentStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 29,
    );
    currentEnd = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + 1,
    );

    // Período anterior: 30 días previos
    previousStart = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - 59,
    );
    previousEnd = currentStart;

    // Una consulta grande para ambos períodos
    const allTransactions = await getTransactionsRange(
      previousStart,
      currentEnd,
    );

    // Separar en cliente
    transactions.value = allTransactions.filter((tx) => {
      const txDate = tx.createdAt?.toDate?.() || new Date(tx.createdAt);
      return txDate >= currentStart && txDate < currentEnd;
    });

    previousTransactions.value = allTransactions.filter((tx) => {
      const txDate = tx.createdAt?.toDate?.() || new Date(tx.createdAt);
      return txDate >= previousStart && txDate < previousEnd;
    });
  }
};
</script>
