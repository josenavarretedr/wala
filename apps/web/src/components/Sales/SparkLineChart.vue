<template>
  <PremiumLockWrapper
    :is-premium="isPremium"
    :is-locked="isLocked"
    @locked-click="$emit('locked-click')"
  >
    <template #content="{ contentClasses }">
      <div
        class="w-full h-full bg-wala-surface border border-wala-divider rounded-xl p-5 flex flex-col"
      >
        <!-- Header unificado (sin blur) -->
        <div
          class="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-wala-divider shrink-0"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <GraphUp
              class="w-4 h-4 text-wala-in mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Evolución
              </p>
              <h2
                class="font-display text-base font-bold text-wala-ink leading-snug"
              >
                Tendencia de ingresos
              </h2>
            </div>
          </div>

          <span
            v-if="maxSale > 0"
            class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0 text-right"
            :class="contentClasses"
          >
            Máx: {{ formatCurrency(maxSale) }}
          </span>
        </div>

        <!-- Gráfico (con blur cuando locked) -->
        <div
          class="relative flex-1 min-h-[12rem] h-48 sm:h-56 w-full"
          :class="contentClasses"
        >
          <canvas ref="chartCanvas"></canvas>

          <!-- Estado de carga -->
          <div
            v-if="isLoading"
            class="absolute inset-0 flex items-center justify-center bg-wala-surface/90"
          >
            <SpinnerIcon size="md" class="text-wala-system" />
          </div>

          <!-- Estado vacío -->
          <div
            v-else-if="!hasData"
            class="absolute inset-0 flex items-center justify-center text-xs text-wala-ink-muted text-center px-4"
          >
            Sin datos en el período
          </div>
        </div>
      </div>
    </template>
  </PremiumLockWrapper>
</template>

<script setup>
import {
  ref,
  onMounted,
  onBeforeUnmount,
  watch,
  computed,
  nextTick,
} from "vue";
import Chart from "chart.js/auto";
import { GraphUp } from "@iconoir/vue";
import SpinnerIcon from "@/components/ui/SpinnerIcon.vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";

const props = defineProps({
  transactions: {
    type: Array,
    required: true,
  },
  previousTransactions: {
    type: Array,
    default: () => [],
  },
  type: {
    type: String,
    default: "income",
  },
  isPremium: {
    type: Boolean,
    default: true,
  },
  isLocked: {
    type: Boolean,
    default: false,
  },
});

defineEmits(["locked-click"]);

const chartCanvas = ref(null);
let chartInstance = null;
const isLoading = ref(true);

const formatCurrency = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

// Firestore Timestamp | Date | string -> ms
const toMs = (v) => {
  try {
    if (!v) return null;
    if (typeof v?.toDate === "function") return v.toDate().getTime();
    if (v instanceof Date) return v.getTime();
    if (typeof v === "number") return v;
    const d = new Date(v);
    return isNaN(d.getTime()) ? null : d.getTime();
  } catch {
    return null;
  }
};

const getAmount = (tx) => Number(tx.amount ?? 0);

const isSameDayRange = (msList) => {
  if (msList.length === 0) return true;
  const d0 = new Date(msList[0]);
  return msList.every((ms) => {
    const d = new Date(ms);
    return (
      d.getFullYear() === d0.getFullYear() &&
      d.getMonth() === d0.getMonth() &&
      d.getDate() === d0.getDate()
    );
  });
};

// Agrupar: si es mismo día -> por hora; si no -> por día (YYYY-MM-DD)
const buildSeries = (txs) => {
  const normalized = txs
    .map((t) => ({ ms: toMs(t.createdAt), amount: getAmount(t) }))
    .filter((t) => t.ms !== null)
    .sort((a, b) => a.ms - b.ms);

  if (normalized.length === 0) {
    return { labels: [], data: [] };
  }

  const sameDay = isSameDayRange(normalized.map((t) => t.ms));
  const bucketMap = new Map();

  for (const { ms, amount } of normalized) {
    const d = new Date(ms);
    const key = sameDay
      ? `${d.getHours().toString().padStart(2, "0")}:00`
      : `${d.getFullYear()}-${(d.getMonth() + 1)
          .toString()
          .padStart(2, "0")}-${d.getDate().toString().padStart(2, "0")}`;

    bucketMap.set(key, (bucketMap.get(key) || 0) + amount);
  }

  return {
    labels: Array.from(bucketMap.keys()),
    data: Array.from(bucketMap.values()),
  };
};

const hasData = computed(
  () => Array.isArray(props.transactions) && props.transactions.length > 0,
);

const maxSale = computed(() => {
  const { data } = buildSeries(props.transactions || []);
  return data.length ? Math.max(...data) : 0;
});

const renderChart = async () => {
  isLoading.value = true;
  await nextTick();
  const el = chartCanvas.value;
  if (!el) {
    isLoading.value = false;
    return;
  }

  const currentData = buildSeries(props.transactions || []);
  const previousData = buildSeries(props.previousTransactions || []);

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const ctx = el.getContext("2d");

  // Colores semánticos WALA para canvas Chart.js (wala-in / wala-out / wala-divider)
  const strokeColor = props.type === "income" ? "#059669" : "#DC2626";
  const fillColor =
    props.type === "income"
      ? "rgba(5, 150, 105, 0.08)"
      : "rgba(220, 38, 38, 0.08)";

  const datasets = [
    {
      label: "Período actual",
      data: currentData.data,
      borderColor: strokeColor,
      backgroundColor: fillColor,
      borderWidth: 2,
      tension: 0.35,
      pointRadius: 0,
      pointHoverRadius: 4,
      pointHoverBackgroundColor: strokeColor,
      fill: true,
    },
  ];

  if (props.previousTransactions && props.previousTransactions.length > 0) {
    datasets.push({
      label: "Período anterior",
      data: previousData.data,
      borderColor: "#D6CFC4",
      backgroundColor: "transparent",
      borderWidth: 1.5,
      borderDash: [5, 5],
      tension: 0.35,
      pointRadius: 0,
      fill: false,
    });
  }

  chartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: currentData.labels,
      datasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display:
            props.previousTransactions && props.previousTransactions.length > 0,
          position: "top",
          align: "end",
          labels: {
            color: "#6B7280",
            font: { size: 12 },
            usePointStyle: true,
            pointStyle: "line",
            boxWidth: 20,
            boxHeight: 2,
          },
        },
        tooltip: {
          mode: "index",
          intersect: false,
          callbacks: {
            label: (context) => {
              const label = context.dataset.label || "";
              return ` ${label}: ${formatCurrency(context.parsed.y)}`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { color: "#D6CFC4" },
          ticks: {
            maxTicksLimit: 6,
            color: "#6B7280",
            font: { size: 12 },
          },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: "rgba(214, 207, 196, 0.45)" },
          ticks: {
            maxTicksLimit: 4,
            color: "#6B7280",
            font: { size: 12 },
            callback: (v) => {
              const n = Number(v);
              if (n >= 1000) return `S/ ${(n / 1000).toFixed(1)}k`;
              return `S/ ${n}`;
            },
          },
        },
      },
      interaction: { mode: "nearest", intersect: false },
    },
  });

  isLoading.value = false;
};

onMounted(() => {
  renderChart();
});

onBeforeUnmount(() => {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
});

watch(
  () => [props.transactions, props.previousTransactions],
  () => {
    renderChart();
  },
  { deep: true },
);
</script>
