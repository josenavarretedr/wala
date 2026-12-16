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
          class="flex items-start justify-between gap-3 pb-3 border-b border-wala-divider shrink-0"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <Trophy
              class="w-4 h-4 text-wala-in mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Productos
              </p>
              <h2
                class="font-display text-base font-bold text-wala-ink leading-snug"
              >
                {{ title }}
              </h2>
            </div>
          </div>

          <span
            v-if="rows.length"
            class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0"
          >
            Top {{ limit }}
          </span>
        </div>

        <!-- Lista abierta con divisores -->
        <div
          class="flex-1 flex flex-col"
          :class="[contentClasses, { 'pointer-events-none': isLocked }]"
        >
          <div v-if="isLoading" class="py-2 flex-1">
            <AppSkeleton variant="rows" :rows="4" />
          </div>

          <div v-else-if="rows.length" class="divide-y divide-wala-divider">
            <div
              v-for="(row, idx) in rows"
              :key="row.key"
              class="py-2 first:pt-2.5 last:pb-0"
            >
              <button
                type="button"
                :tabindex="isLocked ? -1 : undefined"
                class="w-full min-h-[44px] text-left px-2 py-2 hover:bg-wala-paper rounded-lg transition-colors wala-focus block"
                @click="!isLocked && $emit('select', row)"
              >
                <div class="flex items-center justify-between gap-3 mb-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span
                      class="font-mono text-xs text-wala-ink-muted w-5 shrink-0 tabular-nums"
                    >
                      {{ idx + 1 }}.
                    </span>
                    <span
                      class="text-sm font-semibold text-wala-ink truncate"
                      :title="row.label"
                    >
                      {{ row.label }}
                    </span>
                  </div>

                  <div class="flex items-center gap-1.5 shrink-0">
                    <span
                      class="font-display text-sm font-bold text-wala-in tabular-nums"
                    >
                      {{ formatCurrency(row.revenue) }}
                    </span>
                    <NavArrowRight
                      v-if="isNavigableProduct(row.key)"
                      class="w-4 h-4 text-wala-ink-muted shrink-0"
                      stroke-width="1.8"
                    />
                  </div>
                </div>

                <!-- Barra de proporción -->
                <div class="w-full h-2 rounded-full bg-wala-muted overflow-hidden">
                  <div
                    class="h-full rounded-full bg-wala-in transition-all duration-300"
                    :style="{ width: row.pct + '%' }"
                    role="progressbar"
                    :aria-valuenow="row.revenue"
                    aria-valuemin="0"
                    :aria-valuemax="maxRevenue"
                  />
                </div>

                <!-- Subtítulo discreto -->
                <div
                  class="mt-1.5 flex items-center gap-1.5 text-xs text-wala-ink-muted tabular-nums"
                >
                  <span>{{ formatNumber(row.units) }} unid.</span>
                  <span aria-hidden="true">&middot;</span>
                  <span>
                    {{ row.txCount }}
                    {{ row.txCount === 1 ? "venta" : "ventas" }}
                  </span>
                </div>
              </button>
            </div>
          </div>

          <!-- Estado vacío -->
          <div
            v-else
            class="flex-1 flex items-center justify-center text-xs text-wala-ink-muted text-center py-8"
          >
            Aún no hay ventas con detalle de productos en este período.
          </div>
        </div>
      </div>
    </template>
  </PremiumLockWrapper>
</template>

<script setup>
import { computed, ref, watch, onMounted } from "vue";
import { Trophy, NavArrowRight } from "@iconoir/vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import { useInventoryStore } from "@/stores/inventoryStore";

const inventoryStore = useInventoryStore();
const { allItemsInInventory, getItemsInInventory } = inventoryStore;

const props = defineProps({
  transactions: { type: Array, required: true },
  sellLogs: { type: Array, default: () => [] },
  title: { type: String, default: "Top 5 por ingresos" },
  limit: { type: Number, default: 5 },
  isPremium: { type: Boolean, default: true },
  isLocked: { type: Boolean, default: false },
  itemKeys: {
    type: Object,
    default: () => ({
      uuid: "uuid",
      description: "description",
      quantity: "quantity",
      price: "price",
    }),
  },
  logKeys: {
    type: Object,
    default: () => ({
      uuid: "productUuid",
      description: "description",
      quantity: "quantity",
      price: "price",
      type: "type",
    }),
  },
});

defineEmits(["select", "locked-click"]);

const isLoading = ref(true);

const formatCurrency = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatNumber = (value) =>
  new Intl.NumberFormat("es-PE", {
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const isNavigableProduct = (productId) => {
  if (!productId || typeof productId !== "string") return false;
  return (
    !productId.includes(" ") &&
    productId.length >= 10 &&
    !productId.endsWith("*")
  );
};

const getUpdatedProductName = (
  productUuid,
  fallbackName = "Producto sin nombre",
) => {
  if (!productUuid) return fallbackName;
  const product = allItemsInInventory.value?.find(
    (p) => p.uuid === productUuid,
  );
  return product?.description || fallbackName;
};

const buildAggFromTransactions = (txs) => {
  const map = new Map();
  const {
    uuid: K_UUID,
    description: K_DESC,
    quantity: K_QTY,
    price: K_PRICE,
  } = props.itemKeys;

  for (const tx of txs || []) {
    const items = Array.isArray(tx?.items) ? tx.items : [];
    for (const it of items) {
      const key = (it?.[K_UUID] ?? it?.[K_DESC] ?? "").toString().trim();
      if (!key) continue;

      const qty = Number(it?.[K_QTY] ?? 0);
      const price = Number(it?.[K_PRICE] ?? 0);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const revenue = price * qty;

      const originalName =
        it?.[K_DESC]?.toString()?.trim() || "Producto sin nombre";
      const updatedName = it?.[K_UUID]
        ? getUpdatedProductName(it[K_UUID], originalName)
        : originalName;

      const label = updatedName + (it?.[K_UUID] ? "" : " *");

      const agg = map.get(key) || {
        key,
        label,
        revenue: 0,
        units: 0,
        txCount: 0,
      };
      agg.revenue += revenue;
      agg.units += qty;
      agg.txCount += 1;
      map.set(key, agg);
    }
  }
  return Array.from(map.values());
};

const buildAggFromLogs = (logs) => {
  const map = new Map();
  const {
    uuid: K_UUID,
    description: K_DESC,
    quantity: K_QTY,
    price: K_PRICE,
    type: K_TYPE,
  } = props.logKeys;

  for (const log of logs || []) {
    if (log?.[K_TYPE] !== "sell") continue;
    const key = (log?.[K_UUID] ?? log?.[K_DESC] ?? "").toString().trim();
    if (!key) continue;

    const qty = Number(log?.[K_QTY] ?? 0);
    const price = Number(log?.[K_PRICE] ?? 0);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    const revenue = price * qty;

    const originalName =
      log?.[K_DESC]?.toString()?.trim() || "Producto sin nombre";
    const updatedName = log?.[K_UUID]
      ? getUpdatedProductName(log[K_UUID], originalName)
      : originalName;

    const label = updatedName + (log?.[K_UUID] ? "" : " *");

    const agg = map.get(key) || {
      key,
      label,
      revenue: 0,
      units: 0,
      txCount: 0,
    };
    agg.revenue += revenue;
    agg.units += qty;
    agg.txCount += 1;
    map.set(key, agg);
  }
  return Array.from(map.values());
};

const rowsRaw = computed(() => {
  if (Array.isArray(props.sellLogs) && props.sellLogs.length > 0) {
    return buildAggFromLogs(props.sellLogs);
  }
  return buildAggFromTransactions(props.transactions);
});

const maxRevenue = computed(() => {
  if (!rowsRaw.value.length) return 0;
  return Math.max(...rowsRaw.value.map((r) => r.revenue));
});

const rows = computed(() => {
  const max = maxRevenue.value || 1;
  return [...rowsRaw.value]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, props.limit)
    .map((r) => ({
      ...r,
      pct: Math.max(4, Math.min(100, (r.revenue / max) * 100)),
    }));
});

onMounted(async () => {
  if (!allItemsInInventory.value || allItemsInInventory.value.length === 0) {
    await getItemsInInventory();
  }
});

watch(
  () => [props.transactions, props.sellLogs, allItemsInInventory.value],
  () => {
    isLoading.value = true;
    setTimeout(() => {
      isLoading.value = false;
    }, 300);
  },
  { immediate: true, deep: true },
);
</script>
