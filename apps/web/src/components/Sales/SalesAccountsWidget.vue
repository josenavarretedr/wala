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
            <Wallet
              class="w-4 h-4 text-wala-ink-secondary mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Flujo de ingresos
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

        <!-- Lista abierta con divisores (con blur cuando locked) -->
        <div
          class="relative flex-1 min-h-[12rem] flex flex-col"
          :class="contentClasses"
        >
          <!-- Estado de carga -->
          <div v-if="isLoading" class="py-2 flex-1">
            <AppSkeleton variant="rows" :rows="3" />
          </div>

          <!-- Estado vacío -->
          <div
            v-else-if="!hasData"
            class="flex-1 flex items-center justify-center text-xs text-wala-ink-muted text-center py-8"
          >
            Sin ingresos en el período
          </div>

          <!-- Filas abiertas separadas por divide-y divide-wala-divider -->
          <ul v-else class="divide-y divide-wala-divider">
            <li
              v-for="item in paymentMethodsData"
              :key="item.method"
              class="py-3.5 first:pt-0 last:pb-0 space-y-2"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <component
                    :is="getPaymentMethodIcon(item.method)"
                    class="w-4 h-4 shrink-0"
                    :class="item.iconClass"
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

              <!-- Barra delgada semántica -->
              <div class="w-full h-2 rounded-full bg-wala-muted overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :class="item.barClass"
                  :style="{ width: `${Math.min(100, Math.max(item.percentage, 2))}%` }"
                />
              </div>
            </li>
          </ul>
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

const props = defineProps({
  transactions: { type: Array, required: true },
  title: { type: String, default: "Mix por método de pago" },
  filterType: { type: String, default: "income" },
  isPremium: { type: Boolean, default: true },
  isLocked: { type: Boolean, default: false },
});

defineEmits(["locked-click"]);

const isLoading = ref(true);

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

const getFriendlyName = (method) => {
  const methodLower = method.toLowerCase();
  if (methodLower === "cash") return "Efectivo";
  if (methodLower === "bank") return "Yape / Plin";
  return method;
};

const getSemanticStyles = (method) => {
  const methodLower = method.toLowerCase();
  if (methodLower === "cash" || methodLower.includes("efectivo")) {
    return {
      barClass: "bg-wala-in",
      iconClass: "text-wala-in",
    };
  }
  if (
    methodLower === "bank" ||
    methodLower.includes("yape") ||
    methodLower.includes("plin") ||
    methodLower.includes("billetera") ||
    methodLower.includes("banco") ||
    methodLower.includes("transfer")
  ) {
    return {
      barClass: "bg-wala-system",
      iconClass: "text-wala-system",
    };
  }
  return {
    barClass: "bg-wala-ink",
    iconClass: "text-wala-ink",
  };
};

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
    const { barClass, iconClass } = getSemanticStyles(method);
    return {
      method,
      name,
      amount,
      percentage,
      barClass,
      iconClass,
    };
  });
});

const getPaymentMethodIcon = (method) => {
  const methodLower = method.toLowerCase();
  if (methodLower === "cash" || methodLower.includes("efectivo")) return Coins;
  if (
    methodLower === "bank" ||
    methodLower.includes("yape") ||
    methodLower.includes("plin") ||
    methodLower.includes("billetera") ||
    methodLower.includes("banco")
  ) {
    return SmartphoneDevice;
  }
  if (
    methodLower === "card" ||
    methodLower.includes("tarjeta") ||
    methodLower.includes("pos")
  ) {
    return CreditCard;
  }
  return HelpCircle;
};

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
