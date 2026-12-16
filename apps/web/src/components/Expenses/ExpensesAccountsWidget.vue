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
            <Wallet
              class="w-4 h-4 text-wala-ink-secondary mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Flujo de egresos
              </p>
              <h2
                class="font-display text-base font-bold text-wala-ink leading-snug"
              >
                {{ title }}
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
              {{ formatCurrency(totalAmount) }}
            </p>
          </div>
        </div>

        <!-- Contenido principal (con blur cuando locked) -->
        <div
          class="relative flex-1 min-h-[12rem] flex flex-col"
          :class="contentClasses"
        >
          <!-- Loading State -->
          <div v-if="isLoading" class="py-2 flex-1">
            <AppSkeleton variant="rows" :rows="3" />
          </div>

          <!-- Estado vacío -->
          <div
            v-else-if="!hasData || paymentMethodsData.length === 0"
            class="flex-1 flex items-center justify-center text-xs text-wala-ink-muted text-center py-8"
          >
            Sin egresos en el período
          </div>

          <!-- Lista abierta con divide-y divide-wala-divider (cero sub-tarjetas) -->
          <div
            v-else
            class="w-full max-h-[340px] overflow-y-auto divide-y divide-wala-divider"
          >
            <div
              v-for="item in paymentMethodsData"
              :key="item.method"
              class="py-3.5 first:pt-0 last:pb-0 space-y-2"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <component
                    :is="item.iconComponent"
                    :class="['w-4 h-4 shrink-0', item.iconColorClass]"
                    stroke-width="1.8"
                  />
                  <div class="min-w-0">
                    <p
                      class="text-sm font-medium text-wala-ink truncate leading-snug"
                    >
                      {{ item.name }}
                    </p>
                    <p
                      class="font-mono text-xs text-wala-ink-muted tabular-nums"
                    >
                      {{ item.percentage.toFixed(1) }}% del total
                    </p>
                  </div>
                </div>

                <span
                  class="font-display text-sm font-bold text-wala-ink tabular-nums shrink-0"
                >
                  {{ formatCurrency(item.amount) }}
                </span>
              </div>

              <!-- Barra semántica delgada -->
              <div
                class="w-full h-2 rounded-full bg-wala-muted overflow-hidden"
              >
                <div
                  :class="[
                    'h-full rounded-full transition-all duration-300',
                    item.barColorClass,
                  ]"
                  :style="{ width: `${Math.min(100, item.percentage)}%` }"
                ></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </PremiumLockWrapper>
</template>

<script setup>
import { ref, onMounted, watch, computed } from "vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import {
  Coins,
  SmartphoneDevice,
  CreditCard,
  HelpCircle,
  Wallet,
} from "@iconoir/vue";

// ---------- Props ----------
const props = defineProps({
  transactions: { type: Array, required: true },
  title: { type: String, default: "Mix por método de pago" },
  filterType: { type: String, default: "expense" },
  isPremium: { type: Boolean, default: true },
  isLocked: { type: Boolean, default: false },
});

defineEmits(["locked-click"]);

// ---------- Refs / estado ----------
const isLoading = ref(true);

// ---------- Utils ----------
const formatCurrency = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const getAmount = (tx) => Number(tx?.amount ?? 0);
const getMethod = (tx) =>
  (tx?.account ?? tx?.paymentMethod ?? "Otros").toString().trim() || "Otros";

// Mapeo de nombres internos a nombres amigables
const getFriendlyName = (method) => {
  const methodLower = method.toLowerCase();
  if (methodLower === "cash") return "Efectivo";
  if (methodLower === "bank") return "Yape / Plin";
  return method;
};

// Mapeo semántico WALA por método de pago
const getMethodStyle = (method) => {
  const m = method.toLowerCase();
  if (m === "cash" || m.includes("efectivo")) {
    return {
      barColorClass: "bg-wala-in",
      iconColorClass: "text-wala-in",
      iconComponent: Coins,
    };
  }
  if (
    m === "bank" ||
    m.includes("yape") ||
    m.includes("plin") ||
    m.includes("billetera") ||
    m.includes("banco") ||
    m.includes("transfer")
  ) {
    return {
      barColorClass: "bg-wala-system",
      iconColorClass: "text-wala-system",
      iconComponent: SmartphoneDevice,
    };
  }
  if (m === "card" || m.includes("tarjeta") || m.includes("pos")) {
    return {
      barColorClass: "bg-wala-ink",
      iconColorClass: "text-wala-ink",
      iconComponent: CreditCard,
    };
  }
  return {
    barColorClass: "bg-wala-ink",
    iconColorClass: "text-wala-ink-secondary",
    iconComponent: HelpCircle,
  };
};

// Agrupar montos por método
const buildPie = (txs) => {
  const rows = props.filterType
    ? txs.filter((t) => t?.type === props.filterType)
    : txs;

  const map = new Map();
  for (const tx of rows) {
    const method = getMethod(tx);
    const amount = getAmount(tx);
    if (!amount) continue;
    map.set(method, (map.get(method) || 0) + amount);
  }

  const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);

  return {
    labels: entries.map((e) => getFriendlyName(e[0])),
    data: entries.map((e) => e[1]),
    methods: entries.map((e) => e[0]),
  };
};

// ---------- Derivados ----------
const hasData = computed(
  () => Array.isArray(props.transactions) && props.transactions.length > 0,
);

const totalAmount = computed(() => {
  const { data } = buildPie(props.transactions || []);
  return data.reduce((acc, n) => acc + n, 0);
});

const paymentMethodsData = computed(() => {
  const { labels, data, methods } = buildPie(props.transactions || []);
  const total = totalAmount.value || 1;
  return methods.map((method, index) => {
    const name = labels[index];
    const amount = data[index];
    const percentage = total ? (amount / total) * 100 : 0;
    const style = getMethodStyle(method);
    return {
      method,
      name,
      amount,
      percentage,
      ...style,
    };
  });
});

// ---------- Ciclo de vida y watch ----------
onMounted(() => {
  isLoading.value = false;
});

watch(
  () => [props.transactions, props.filterType],
  () => {
    isLoading.value = false;
  },
  { deep: true },
);
</script>
