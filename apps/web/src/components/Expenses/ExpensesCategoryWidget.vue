<template>
  <PremiumLockWrapper
    :is-premium="isPremium"
    :is-locked="isLocked"
    @locked-click="$emit('locked-click')"
    class="h-full rounded-xl"
  >
    <template #content="{ contentClasses }">
      <div
        class="w-full h-full bg-wala-surface border border-wala-divider rounded-xl p-5 flex flex-col"
      >
        <!-- Header unificado (sin blur en título) -->
        <div
          class="flex items-start justify-between gap-3 pb-3 mb-4 border-b border-wala-divider shrink-0"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <StatsReport
              class="w-4 h-4 text-wala-out mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Egresos
              </p>
              <h2
                class="font-display text-base font-bold text-wala-ink leading-snug"
              >
                Distribución de Gastos
              </h2>
            </div>
          </div>

          <div
            v-if="hasData && !isLoading"
            class="text-right shrink-0"
            :class="contentClasses"
          >
            <p class="text-xs text-wala-ink-muted">Total</p>
            <p class="font-display text-sm font-bold text-wala-ink tabular-nums">
              {{ formatCurrency(totalExpensesAmount) }}
            </p>
          </div>
        </div>

        <!-- Selector de pestañas segmentado editorial -->
        <div
          role="tablist"
          aria-label="Vistas de distribución de gastos"
          class="bg-wala-paper border border-wala-divider rounded-xl p-1 inline-flex flex-wrap gap-1 mb-4 self-start max-w-full shrink-0"
        >
          <button
            v-for="tab in tabs"
            :key="tab.value"
            type="button"
            role="tab"
            :aria-selected="activeTab === tab.value"
            @click="!isLocked && (activeTab = tab.value)"
            :class="[
              'min-h-[44px] px-3 py-2 text-xs rounded-lg transition-colors wala-focus whitespace-nowrap',
              activeTab === tab.value
                ? 'bg-wala-ink text-white font-semibold'
                : 'text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted/60 font-medium',
            ]"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- Contenido principal (con blur cuando locked) -->
        <div
          class="relative flex-1 min-h-0 flex flex-col"
          :class="[contentClasses, { 'pointer-events-none': isLocked }]"
        >
          <!-- Loading State -->
          <div
            v-if="isLoading"
            class="flex-1 min-h-[180px] flex items-center justify-center"
            role="status"
            aria-label="Cargando distribución de gastos"
          >
            <SpinnerIcon size="md" class="text-wala-out" />
          </div>

          <!-- Estado vacío -->
          <div
            v-else-if="!hasData"
            class="flex-1 min-h-[180px] flex items-center justify-center text-sm text-wala-ink-muted text-center px-4"
          >
            Sin egresos registrados en este período
          </div>

          <!-- Vistas de Pestañas -->
          <div v-show="!isLoading && hasData" class="w-full flex-1 flex flex-col">
            <!-- PESTAÑA 1: Categorías Principales (Doughnut + Lista abierta) -->
            <div
              v-show="activeTab === 'categories'"
              class="w-full flex-1 flex items-center"
            >
              <div
                class="w-full grid grid-cols-1 md:grid-cols-12 gap-5 items-center"
              >
                <!-- Doughnut Chart Container -->
                <div
                  class="md:col-span-5 relative h-44 sm:h-48 w-full max-w-[200px] mx-auto flex items-center justify-center"
                >
                  <canvas ref="chartCanvas"></canvas>
                  <div
                    v-if="dominantCategory"
                    class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6"
                  >
                    <span
                      class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums leading-none"
                    >
                      {{ Math.round(dominantCategory.percentage) }}%
                    </span>
                    <span
                      class="text-xs text-wala-ink-muted truncate max-w-[100px] mt-1"
                    >
                      {{ dominantCategory.shortName }}
                    </span>
                  </div>
                </div>

                <!-- Lista lateral abierta sin cajas anidadas -->
                <div class="md:col-span-7 min-w-0 divide-y divide-wala-divider">
                  <div
                    v-for="cat in categoriesData"
                    :key="cat.type"
                    class="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span
                        class="w-2.5 h-2.5 rounded-full shrink-0"
                        :style="{ backgroundColor: cat.color }"
                        aria-hidden="true"
                      ></span>
                      <div class="min-w-0">
                        <p
                          class="text-sm font-medium text-wala-ink truncate leading-snug"
                        >
                          {{ cat.name }}
                        </p>
                        <p
                          class="text-xs font-mono text-wala-ink-muted tabular-nums"
                        >
                          {{ cat.percentage.toFixed(1) }}% del total
                        </p>
                      </div>
                    </div>

                    <span
                      class="font-display text-sm font-bold text-wala-ink tabular-nums shrink-0"
                    >
                      {{ formatCurrency(cat.amount) }}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <!-- PESTAÑA 2: Subcategorías Detalladas (Lista abierta) -->
            <div
              v-show="activeTab === 'subcategories'"
              class="w-full max-h-[320px] overflow-y-auto"
            >
              <div class="divide-y divide-wala-divider">
                <div
                  v-for="sub in visibleSubcategories"
                  :key="`${sub.parent}:${sub.name}`"
                  class="py-3 first:pt-0 last:pb-0 space-y-2"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <span class="text-xs font-medium text-wala-ink-muted block">
                        {{ sub.parent }}
                      </span>
                      <h3
                        class="text-sm font-medium text-wala-ink truncate leading-snug"
                      >
                        {{ sub.name }}
                      </h3>
                    </div>

                    <div class="text-right shrink-0">
                      <span
                        class="font-display text-sm font-bold text-wala-ink tabular-nums block leading-snug"
                      >
                        {{ formatCurrency(sub.amount) }}
                      </span>
                      <span
                        class="text-xs font-mono text-wala-ink-muted tabular-nums"
                      >
                        {{ sub.percentage.toFixed(1) }}%
                      </span>
                    </div>
                  </div>

                  <!-- Barra delgada de proporción -->
                  <div
                    class="w-full h-2 bg-wala-muted rounded-full overflow-hidden"
                  >
                    <div
                      class="h-full rounded-full transition-all duration-300"
                      :style="{
                        width: `${Math.min(100, sub.percentage)}%`,
                        backgroundColor: sub.color,
                      }"
                    ></div>
                  </div>
                </div>
              </div>

              <!-- Botón ver más / menos -->
              <div
                v-if="subcategoriesData.length > 5"
                class="mt-3 pt-3 border-t border-wala-divider text-center"
              >
                <button
                  type="button"
                  @click="!isLocked && (showAllSubcategories = !showAllSubcategories)"
                  class="min-h-[44px] px-4 py-2 text-xs font-semibold text-wala-ink bg-wala-paper hover:bg-wala-muted border border-wala-divider rounded-xl transition-colors wala-focus"
                >
                  {{
                    showAllSubcategories
                      ? "Ver menos subcategorías"
                      : `Ver ${subcategoriesData.length - 5} más`
                  }}
                </button>
              </div>
            </div>

            <!-- PESTAÑA 3: Impacto en Negocio (Lista abierta, 100% Iconoir) -->
            <div
              v-show="activeTab === 'impact'"
              class="w-full max-h-[320px] overflow-y-auto"
            >
              <div class="divide-y divide-wala-divider">
                <div
                  v-for="imp in impactData"
                  :key="imp.id"
                  class="py-3.5 first:pt-0 last:pb-0 space-y-2"
                >
                  <div class="flex items-start justify-between gap-3">
                    <div class="flex items-start gap-2.5 min-w-0">
                      <component
                        :is="imp.iconComponent"
                        :class="['w-5 h-5 shrink-0 mt-0.5', imp.iconColorClass]"
                        stroke-width="1.8"
                      />
                      <div class="min-w-0">
                        <h3 class="text-sm font-semibold text-wala-ink">
                          {{ imp.name }}
                        </h3>
                        <p class="text-xs text-wala-ink-muted leading-relaxed">
                          {{ imp.description }}
                        </p>
                      </div>
                    </div>

                    <div class="text-right shrink-0">
                      <span
                        class="font-display text-sm font-bold text-wala-ink tabular-nums block leading-snug"
                      >
                        {{ formatCurrency(imp.amount) }}
                      </span>
                      <span
                        class="text-xs font-mono text-wala-ink-muted tabular-nums"
                      >
                        {{ imp.percentage.toFixed(1) }}%
                      </span>
                    </div>
                  </div>

                  <!-- Barra de progreso editorial -->
                  <div
                    class="w-full h-2 bg-wala-muted rounded-full overflow-hidden"
                  >
                    <div
                      :class="[
                        'h-full rounded-full transition-all duration-300',
                        imp.barColorClass,
                      ]"
                      :style="{ width: `${Math.min(100, imp.percentage)}%` }"
                    ></div>
                  </div>
                </div>
              </div>
            </div>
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
import SpinnerIcon from "@/components/ui/SpinnerIcon.vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import { Package, Building, DeliveryTruck, StatsReport } from "@iconoir/vue";

// Paleta editorial fija WALA para el gráfico Doughnut y leyenda
const WALA_CHART_PALETTE = [
  "#DC2626",
  "#E35336",
  "#2F6F73",
  "#111827",
  "#6B7280",
  "#D6CFC4",
];

// ---------- Props ----------
const props = defineProps({
  transactions: { type: Array, required: true },
  isPremium: { type: Boolean, default: true },
  isLocked: { type: Boolean, default: false },
});

defineEmits(["locked-click"]);

// ---------- Refs / estado ----------
const chartCanvas = ref(null);
let chartInstance = null;
const isLoading = ref(true);
const activeTab = ref("categories");
const showAllSubcategories = ref(false);

const tabs = [
  { value: "categories", label: "Categorías" },
  { value: "subcategories", label: "Subcategorías" },
  { value: "impact", label: "Impacto en Negocio" },
];

// ---------- Utils ----------
const formatCurrency = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

// ---------- Computeds de Datos ----------
const hasData = computed(
  () => Array.isArray(props.transactions) && props.transactions.length > 0,
);

const totalExpensesAmount = computed(() => {
  return props.transactions
    .filter((t) => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
});

// Pestaña 1: Categorías Principales
const categoriesData = computed(() => {
  const txs = props.transactions.filter((t) => t.type === "expense");
  const total = totalExpensesAmount.value || 1;
  const groups = {
    materials: { name: "Materiales e Insumos", amount: 0, type: "materials" },
    labor: { name: "Salarios del equipo", amount: 0, type: "labor" },
    overhead: {
      name: "Gastos Generales (Overhead)",
      amount: 0,
      type: "overhead",
    },
    owner_draw: {
      name: "Retiros Personales (Dueño)",
      amount: 0,
      type: "owner_draw",
    },
    otros: { name: "Otros", amount: 0, type: "otros" },
  };

  for (const tx of txs) {
    let cat = tx.category || "otros";
    if (!groups[cat]) cat = "otros";
    groups[cat].amount += Number(tx.amount || 0);
  }

  return Object.values(groups)
    .filter((g) => g.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((g, index) => ({
      ...g,
      color: WALA_CHART_PALETTE[index % WALA_CHART_PALETTE.length],
      percentage: (g.amount / total) * 100,
    }));
});

// Etiquetas breves para el centro informativo del Doughnut
const SHORT_CATEGORY_LABELS = {
  materials: "Materiales",
  labor: "Salarios",
  overhead: "Overhead",
  owner_draw: "Retiros",
  otros: "Otros",
};

const dominantCategory = computed(() => {
  const top = categoriesData.value[0];
  if (!top) return null;
  return {
    ...top,
    shortName: SHORT_CATEGORY_LABELS[top.type] || "Otros",
  };
});

// Mapa de color por tipo de categoría según orden actual de la paleta WALA
const categoryColorMap = computed(() => {
  const map = {};
  for (const cat of categoriesData.value) {
    map[cat.type] = cat.color;
  }
  return map;
});

// Pestaña 2: Subcategorías Detalladas
const subcategoriesData = computed(() => {
  const txs = props.transactions.filter((t) => t.type === "expense");
  const total = totalExpensesAmount.value || 1;
  const map = new Map();
  const colors = categoryColorMap.value;

  const getSubcategoryNameAndParent = (tx) => {
    const category = tx.category || "otros";

    if (category === "owner_draw" || tx.subcategory === "personal_withdrawal") {
      return {
        name: "Retiro personal del dueño",
        parent: "Negocio y Dueño",
        color: colors.owner_draw || WALA_CHART_PALETTE[3],
      };
    }

    if (category === "materials") {
      return {
        name: "Insumos y Materiales",
        parent: "Materiales",
        color: colors.materials || WALA_CHART_PALETTE[0],
      };
    }

    if (category === "labor") {
      const laborColor = colors.labor || WALA_CHART_PALETTE[1];
      if (tx.subcategory === "owner_salary") {
        return {
          name: "Salario del dueño",
          parent: "Salarios del equipo",
          color: laborColor,
        };
      }
      if (tx.subcategory === "family_salary") {
        return {
          name: "Salario de los familiares",
          parent: "Salarios del equipo",
          color: laborColor,
        };
      }
      const paylabor = tx.paylabor;
      if (paylabor === "DIRECT_SERVICE") {
        return {
          name: "Atención y Servicio Directo",
          parent: "Salarios del equipo",
          color: laborColor,
        };
      }
      if (paylabor === "PRODUCTION_SUPPORT") {
        return {
          name: "Apoyo a la Producción",
          parent: "Salarios del equipo",
          color: laborColor,
        };
      }
      if (paylabor === "ADMIN_SUPPORT") {
        return {
          name: "Personal Administrativo",
          parent: "Salarios del equipo",
          color: laborColor,
        };
      }
      return {
        name: "Costos de Personal (Otros)",
        parent: "Salarios del equipo",
        color: laborColor,
      };
    }

    if (category === "overhead") {
      const overheadColor = colors.overhead || WALA_CHART_PALETTE[2];
      const subcat = tx.subsubcategory || tx.subcategory;
      if (subcat === "platform_commission") {
        return {
          name: "Comisiones de Plataforma",
          parent: "Gastos Generales",
          color: overheadColor,
        };
      }
      if (subcat === "delivery_cost") {
        return {
          name: "Logística y Delivery",
          parent: "Gastos Generales",
          color: overheadColor,
        };
      }

      const namesMap = {
        Administración: "Administración y Gestión",
        Alquileres: "Alquileres y Espacios",
        "Servicios Públicos": "Servicios Públicos (Luz/Agua)",
        Comunicaciones: "Comunicaciones (Internet/Celular)",
        "Insumos de Limpieza": "Insumos de Limpieza",
        "Servicios de Limpieza": "Servicios de Limpieza",
        Digital: "Marketing Digital y Ads",
        Físico: "Publicidad y Merchandising",
        "Finanzas y Legal": "Servicios Contables/Legales",
        "Consultoría y Soporte": "Consultorías y Soporte TI",
        "Software y Licencias": "Software y Licencias",
        "Banca y Cuentas": "Comisiones y Gastos Bancarios",
        "Municipal y Local": "Tasas e Impuestos Municipales",
        Seguros: "Seguros y Alarmas",
        "Útiles y Materiales": "Papelería y Útiles de Oficina",
        Infraestructura: "Mantenimiento y Reparación local",
        "Movilidad y Gestión": "Movilidad Administrativa/Refrigerios",
      };
      return {
        name: namesMap[subcat] || subcat || "Gastos Operativos",
        parent: "Gastos Generales",
        color: overheadColor,
      };
    }

    return {
      name: "Otros",
      parent: "Otros",
      color: colors.otros || WALA_CHART_PALETTE[4],
    };
  };

  for (const tx of txs) {
    const amount = Number(tx.amount || 0);
    if (!amount) continue;

    const { name, parent, color } = getSubcategoryNameAndParent(tx);
    const key = `${parent}:${name}`;

    if (!map.has(key)) {
      map.set(key, { name, parent, color, amount: 0 });
    }
    map.get(key).amount += amount;
  }

  return Array.from(map.values())
    .map((s) => ({
      ...s,
      percentage: (s.amount / total) * 100,
    }))
    .sort((a, b) => b.amount - a.amount);
});

const visibleSubcategories = computed(() => {
  if (showAllSubcategories.value) {
    return subcategoriesData.value;
  }
  return subcategoriesData.value.slice(0, 5);
});

// Pestaña 3: Impacto en el Negocio (Destino del Gasto)
const impactData = computed(() => {
  const txs = props.transactions.filter((t) => t.type === "expense");
  const total = totalExpensesAmount.value || 1;

  let produceAmount = 0;
  let adminAmount = 0;
  let logisticsAmount = 0;

  for (const tx of txs) {
    const amount = Number(tx.amount || 0);
    if (!amount) continue;

    if (tx.category === "materials") {
      produceAmount += amount;
    } else if (tx.category === "labor") {
      if (
        tx.paylabor === "DIRECT_SERVICE" ||
        tx.paylabor === "PRODUCTION_SUPPORT"
      ) {
        produceAmount += amount;
      } else if (tx.paylabor === "ADMIN_SUPPORT") {
        adminAmount += amount;
      } else {
        if (tx.bucket === "DIRECT_LABOR" || tx.bucket === "MANUFACTURING_OH") {
          produceAmount += amount;
        } else {
          adminAmount += amount;
        }
      }
    } else if (tx.category === "overhead") {
      if (tx.overheadUsage === "PRODUCE") {
        produceAmount += amount;
      } else if (tx.overheadUsage === "ADMIN") {
        adminAmount += amount;
      } else if (tx.overheadUsage === "LOGISTICS") {
        logisticsAmount += amount;
      } else if (tx.overheadUsage === "MIXED") {
        if (Array.isArray(tx.splits) && tx.splits.length > 0) {
          for (const split of tx.splits) {
            if (split.bucket === "MANUFACTURING_OH") {
              produceAmount += Number(split.amount || 0);
            } else if (split.bucket === "OVERHEAD") {
              adminAmount += Number(split.amount || 0);
            }
          }
        } else {
          produceAmount += amount * 0.5;
          adminAmount += amount * 0.5;
        }
      } else {
        if (
          tx.subcategory === "platform_commission" ||
          tx.subcategory === "delivery_cost"
        ) {
          logisticsAmount += amount;
        } else if (tx.bucket === "MANUFACTURING_OH") {
          produceAmount += amount;
        } else {
          adminAmount += amount;
        }
      }
    } else {
      adminAmount += amount;
    }
  }

  const items = [
    {
      id: "produce",
      name: "Producción e Insumos",
      description:
        "Materias primas, personal productivo, CIF y servicios directos.",
      amount: produceAmount,
      barColorClass: "bg-wala-out",
      iconColorClass: "text-wala-out",
      iconComponent: Package,
    },
    {
      id: "admin",
      name: "Gestión y Operaciones",
      description:
        "Alquileres, servicios base, administración, ventas y marketing.",
      amount: adminAmount,
      barColorClass: "bg-wala-system",
      iconColorClass: "text-wala-system",
      iconComponent: Building,
    },
    {
      id: "logistics",
      name: "Logística y Delivery",
      description:
        "Costos de despacho y comisiones de pasarelas/plataformas.",
      amount: logisticsAmount,
      barColorClass: "bg-wala-ink",
      iconColorClass: "text-wala-ink",
      iconComponent: DeliveryTruck,
    },
  ];

  return items
    .filter((i) => i.amount > 0)
    .map((i) => ({
      ...i,
      percentage: (i.amount / total) * 100,
    }))
    .sort((a, b) => b.amount - a.amount);
});

// ---------- Chart render ----------
const renderChart = async () => {
  isLoading.value = true;
  await nextTick();
  const el = chartCanvas.value;
  if (!el) {
    isLoading.value = false;
    return;
  }

  const dataForChart = categoriesData.value;

  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const ctx = el.getContext("2d");

  chartInstance = new Chart(ctx, {
    type: "doughnut",
    data: {
      labels: dataForChart.map((c) => c.name),
      datasets: [
        {
          label: "Gastos",
          data: dataForChart.map((c) => c.amount),
          backgroundColor: dataForChart.map((c) => c.color),
          borderWidth: 2,
          borderColor: "#FFFFFF",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const label = ctx.label || "";
              const value = ctx.parsed || 0;
              const total = dataForChart.reduce((a, b) => a + b.amount, 0);
              const pct = total ? ((value / total) * 100).toFixed(1) : "0.0";
              return ` ${label}: ${formatCurrency(value)} (${pct}%)`;
            },
          },
        },
      },
      cutout: "68%",
    },
  });

  isLoading.value = false;
};

// ---------- Ciclo de vida y Watchers ----------
onMounted(() => {
  if (hasData.value) {
    renderChart();
  } else {
    isLoading.value = false;
  }
});

onBeforeUnmount(() => {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
});

watch(
  () => props.transactions,
  () => {
    if (hasData.value && activeTab.value === "categories") {
      renderChart();
    } else if (!hasData.value) {
      if (chartInstance) {
        chartInstance.destroy();
        chartInstance = null;
      }
      isLoading.value = false;
    }
  },
  { deep: true },
);

watch(activeTab, (newTab) => {
  if (newTab === "categories" && hasData.value) {
    renderChart();
  }
});
</script>
