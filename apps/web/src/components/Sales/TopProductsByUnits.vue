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
            <Package
              class="w-4 h-4 text-wala-system mt-0.5 shrink-0"
              stroke-width="1.8"
            />
            <div class="min-w-0">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Volumen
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
                      class="font-display text-sm font-bold text-wala-ink tabular-nums"
                    >
                      {{ formatNumber(row.quantity) }}
                      <span
                        class="font-sans text-xs font-medium text-wala-ink-muted"
                      >
                        unid.
                      </span>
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
                    class="h-full rounded-full bg-wala-system transition-all duration-300"
                    :style="{ width: row.pct + '%' }"
                    role="progressbar"
                    :aria-valuenow="row.quantity"
                    aria-valuemin="0"
                    :aria-valuemax="maxUnits"
                  />
                </div>

                <!-- Subtítulo discreto (simétrico con TopProductsByRevenue) -->
                <div
                  class="mt-1.5 flex items-center gap-1.5 text-xs text-wala-ink-muted tabular-nums"
                >
                  <span>{{ formatCurrency(row.revenue) }}</span>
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
import { Package, NavArrowRight } from "@iconoir/vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import { useInventoryStore } from "@/stores/inventoryStore";

const inventoryStore = useInventoryStore();
const { allItemsInInventory, getItemsInInventory } = inventoryStore;

const props = defineProps({
  transactions: { type: Array, required: true },
  title: { type: String, default: "Top 5 por unidades" },
  limit: { type: Number, default: 5 },
  isPremium: { type: Boolean, default: true },
  isLocked: { type: Boolean, default: false },
  itemKeys: {
    type: Object,
    default: () => ({
      uuid: "uuid",
      description: "description",
      quantity: "quantity",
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
  const { uuid: K_UUID, description: K_DESC, quantity: K_QTY } = props.itemKeys;

  for (const tx of txs || []) {
    if (!Array.isArray(tx?.items)) continue;

    for (const it of tx.items) {
      const key = (it?.[K_UUID] ?? it?.[K_DESC] ?? "").toString().trim();
      if (!key) continue;

      const qty = Number(it?.baseQuantity ?? it?.[K_QTY] ?? 0);
      if (!Number.isFinite(qty) || qty <= 0) continue;

      const revenue =
        (Number(it?.[K_QTY] ?? 0) || 0) * (Number(it?.price ?? 0) || 0);

      const originalName =
        it?.[K_DESC]?.toString()?.trim() || "Producto sin nombre";
      const updatedName = it?.[K_UUID]
        ? getUpdatedProductName(it[K_UUID], originalName)
        : originalName;

      const label = updatedName + (it?.[K_UUID] ? "" : " *");

      const agg = map.get(key) || {
        key,
        label,
        quantity: 0,
        revenue: 0,
        txCount: 0,
      };
      agg.quantity += qty;
      agg.revenue += revenue;
      agg.txCount += 1;
      map.set(key, agg);
    }
  }

  return Array.from(map.values());
};

const rowsRaw = computed(() => buildAggFromTransactions(props.transactions));

const maxUnits = computed(() => {
  if (!rowsRaw.value.length) return 0;
  return Math.max(...rowsRaw.value.map((r) => r.quantity));
});

const rows = computed(() => {
  const max = maxUnits.value || 1;
  return [...rowsRaw.value]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, props.limit)
    .map((r) => ({
      ...r,
      pct: Math.max(4, Math.min(100, (r.quantity / max) * 100)),
    }));
});

onMounted(async () => {
  if (!allItemsInInventory.value || allItemsInInventory.value.length === 0) {
    await getItemsInInventory();
  }
});

watch(
  () => [props.transactions, allItemsInInventory.value],
  () => {
    isLoading.value = true;
    setTimeout(() => {
      isLoading.value = false;
    }, 300);
  },
  { immediate: true, deep: true },
);
</script>
