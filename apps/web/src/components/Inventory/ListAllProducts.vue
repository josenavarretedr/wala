<template>
  <div class="space-y-4">
    <!-- Barra de Cobertura de Costeo -->
    <div
      v-if="costingStats.total > 0 && costingStats.pct < 100"
      class="bg-wala-surface border border-wala-divider rounded-xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="flex-1 min-w-0 space-y-2">
        <div class="flex items-center justify-between gap-3">
          <span class="text-xs font-semibold text-wala-ink-secondary">
            Cobertura de costeo: {{ costingStats.complete }} de
            {{ costingStats.total }} productos vendibles completos
          </span>
          <span class="font-mono text-xs font-bold text-wala-ink tabular-nums shrink-0">
            {{ costingStats.pct }}%
          </span>
        </div>
        <div class="w-full h-2 rounded-full bg-wala-muted overflow-hidden">
          <div
            class="h-full rounded-full bg-wala-system transition-all duration-300"
            :style="{ width: `${costingStats.pct}%` }"
          ></div>
        </div>
      </div>
      <button
        v-if="costingStats.incomplete > 0"
        type="button"
        @click="activeFilter = 'uncosted'"
        class="bg-wala-surface border border-wala-divider hover:bg-wala-muted text-wala-ink text-xs font-semibold rounded-xl min-h-[38px] px-3.5 transition-colors wala-focus shrink-0 inline-flex items-center justify-center"
      >
        Completar costeo ({{ costingStats.incomplete }}) →
      </button>
    </div>

    <div
      v-else-if="costingStats.total > 0 && costingStats.pct === 100"
      class="bg-wala-in-soft/60 border border-wala-in/25 rounded-xl px-4 py-3 text-wala-in text-xs font-semibold flex items-center gap-2"
    >
      <CheckCircle class="w-4 h-4 shrink-0" stroke-width="2" />
      <span>
        Cobertura de costeo completa ({{ costingStats.total }}/{{
          costingStats.total
        }}
        productos con margen calculado)
      </span>
    </div>

    <!-- Toolbar: Filtros rápidos + Buscador -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
        <button
          v-for="pill in quickFilters"
          :key="pill.value"
          type="button"
          @click="activeFilter = pill.value"
          :class="[
            activeFilter === pill.value
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium',
            'rounded-full px-3.5 min-h-[44px] text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-colors wala-focus shrink-0',
          ]"
        >
          <span>{{ pill.label }}</span>
          <span
            v-if="pill.count !== undefined"
            :class="[
              'px-2 py-0.5 rounded-full text-xs font-mono tabular-nums',
              getPillCountClass(pill),
            ]"
          >
            {{ pill.count }}
          </span>
        </button>
      </div>

      <div class="w-full lg:w-80 shrink-0 relative">
        <Search
          class="w-4 h-4 text-wala-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          stroke-width="1.8"
        />
        <input
          ref="inputRef"
          v-model="searchQuery"
          type="text"
          data-preserve-case="true"
          placeholder="Buscar producto por descripción..."
          class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-10 pr-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus"
          inputmode="search"
          autocomplete="off"
          autocorrect="off"
          autocapitalize="off"
          spellcheck="false"
          @input="handleInput"
        />
      </div>
    </div>

    <!-- Lista de productos -->
    <div>
      <div
        v-if="loading"
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
      >
        <AppSkeleton v-for="n in 3" :key="n" variant="card" />
      </div>

      <div
        v-else-if="filteredProducts.length === 0"
        class="bg-wala-surface border border-wala-divider rounded-xl p-8 text-center space-y-3"
      >
        <div class="doodle-multiply flex justify-center" aria-hidden="true">
          <svg width="76" height="64" viewBox="0 0 220 190" fill="none">
            <rect width="220" height="190" fill="#FFFFFF" />
            <path
              d="M 52 60 L 110 34 L 168 60 L 168 136 L 110 162 L 52 136 Z"
              fill="#FFFFFF"
              stroke="#111827"
              stroke-width="6"
              stroke-linejoin="round"
            />
            <path
              d="M 52 60 L 110 86 L 168 60 M 110 86 L 110 162"
              stroke="#2F6F73"
              stroke-width="5"
              stroke-linejoin="round"
            />
            <circle
              cx="166"
              cy="132"
              r="22"
              fill="#FFFFFF"
              stroke="#E35336"
              stroke-width="6"
            />
            <path
              d="M 182 148 L 198 164"
              stroke="#E35336"
              stroke-width="6"
              stroke-linecap="round"
            />
          </svg>
        </div>
        <h3 class="font-display text-base font-bold text-wala-ink">
          {{
            hasActiveFilters
              ? "No se encontraron productos"
              : "No hay productos en el inventario"
          }}
        </h3>
        <p class="text-xs text-wala-ink-muted max-w-xs mx-auto">
          {{
            hasActiveFilters
              ? "Prueba otro término de búsqueda o limpia los filtros activos."
              : "Agrega productos desde el botón inferior para comenzar."
          }}
        </p>
        <div v-if="hasActiveFilters" class="pt-1">
          <button
            type="button"
            @click="clearFilters"
            class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-paper hover:bg-wala-muted text-wala-ink text-xs font-semibold inline-flex items-center justify-center transition-colors wala-focus"
          >
            Limpiar filtros
          </button>
        </div>
      </div>

      <div
        v-else
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
      >
        <CardProduct
          v-for="product in filteredProducts"
          :key="product.uuid"
          :product="product"
          @click="selectProduct"
        />
      </div>
    </div>

    <!-- Modal Resumen de Mermas del Mes -->
    <Teleport to="body">
      <div
        v-if="showWasteModal"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/40 backdrop-blur-xs"
        @click.self="showWasteModal = false"
      >
        <div
          class="bg-wala-surface border border-wala-divider rounded-2xl p-5 sm:p-6 max-w-lg w-full max-h-[85vh] overflow-y-auto space-y-4 wala-fade"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="font-display text-lg font-bold text-wala-ink">
                Resumen de Mermas del Mes
              </h3>
              <p class="text-xs text-wala-ink-muted mt-0.5">
                Pérdidas no monetarias registradas en Inventario y Conteos
                Físicos.
              </p>
            </div>
            <button
              type="button"
              @click="showWasteModal = false"
              aria-label="Cerrar resumen de mermas"
              class="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted transition-colors wala-focus shrink-0"
            >
              <Xmark class="w-5 h-5" stroke-width="1.8" />
            </button>
          </div>

          <div v-if="loadingWaste" class="py-2">
            <AppSkeleton variant="rows" :rows="3" />
          </div>
          <div
            v-else-if="wasteSummary.count === 0"
            class="py-8 text-center text-sm text-wala-ink-muted"
          >
            No se registraron mermas ni bajas de inventario este mes.
          </div>
          <template v-else>
            <div
              class="grid grid-cols-2 divide-x divide-wala-divider border border-wala-divider rounded-xl bg-wala-paper"
            >
              <div class="p-3.5">
                <p
                  class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
                >
                  Pérdida Total
                </p>
                <p
                  class="font-display text-xl font-extrabold text-wala-out tabular-nums mt-0.5"
                >
                  S/ {{ wasteSummary.total.toFixed(2) }}
                </p>
              </div>
              <div class="p-3.5">
                <p
                  class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide"
                >
                  Eventos
                </p>
                <p
                  class="font-display text-xl font-extrabold text-wala-ink tabular-nums mt-0.5"
                >
                  {{ wasteSummary.count }}
                </p>
              </div>
            </div>

            <div class="space-y-1.5">
              <p
                class="text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wide"
              >
                Por Motivo
              </p>
              <div
                class="divide-y divide-wala-divider border-y border-wala-divider"
              >
                <div
                  v-for="row in wasteSummary.byReason"
                  :key="row.reason"
                  class="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span class="font-medium text-wala-ink-secondary">
                    {{ row.label }} ({{ row.count }})
                  </span>
                  <span class="font-semibold text-wala-out tabular-nums shrink-0">
                    S/ {{ row.amount.toFixed(2) }}
                  </span>
                </div>
              </div>
            </div>

            <div class="space-y-1.5">
              <p
                class="text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wide"
              >
                Últimos Registros
              </p>
              <div
                class="divide-y divide-wala-divider border-y border-wala-divider"
              >
                <div
                  v-for="item in wasteSummary.items.slice(0, 8)"
                  :key="item.uuid"
                  class="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <span class="text-wala-ink-secondary truncate">
                    {{ item.description }}
                  </span>
                  <span class="font-semibold text-wala-ink tabular-nums shrink-0">
                    S/ {{ Number(item.amount || 0).toFixed(2) }}
                  </span>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { collection, query, where, getDocs } from "firebase/firestore";
import { CheckCircle, Search, Xmark } from "@iconoir/vue";
import { db } from "@/firebaseInit";
import { useInventoryStore } from "@/stores/inventoryStore";
import { useBusinessStore } from "@/stores/businessStore";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import CardProduct from "@/components/Inventory/CardProduct.vue";
import { WASTE_REASON_LABELS } from "@/utils/nonCashAccounting";

const props = defineProps({
  selectedType: {
    type: String,
    default: null,
  },
});

const emit = defineEmits(["update:selectedType", "update:filterSummary"]);

// Router
const router = useRouter();
const route = useRoute();

// Stores
const inventoryStore = useInventoryStore();
const businessStore = useBusinessStore();

// State
const inputRef = ref(null);
const searchQuery = ref("");
const loading = ref(true);
const index = ref([]);
const activeFilter = ref("all");
const showWasteModal = ref(false);
const loadingWaste = ref(false);
const wasteTransactions = ref([]);

// ===== NORMALIZACIÓN Y INDEXADO =====
function normalize(s = "") {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function getEffectiveStock(p) {
  return p.hasVariants && p.stockSummary
    ? Number(p.stockSummary.totalStock ?? p.stock ?? 0)
    : Number(p.stock || 0);
}

function buildIndex(items) {
  index.value = (items || []).map((p) => ({
    uuid: p.uuid,
    description: p.description,
    description_lc: normalize(p.description || ""),
    price: p.price,
    cost: p.cost,
    stock: p.stock,
    effectiveStock: getEffectiveStock(p),
    unit: p.unit || "uni",
    type: p.type ? p.type : "MERCH",
    trackStock: p.trackStock ? p.trackStock : false,
    minStock: p.minStock ?? null,
    safetyStock: p.safetyStock ?? null,
    minMarginPct: p.minMarginPct ?? null,
    costStructure: p.costStructure || null,
    lastSaleAt: p.lastSaleAt || null,
    updatedAt: p.updatedAt || null,
    isPerishable: Boolean(p.isPerishable),
    expirationDate: p.expirationDate || null,
    hasVariants: Boolean(p.hasVariants),
    variantSchema: p.variantSchema || { combineAttributes: false },
    variantCombos: Array.isArray(p.variantCombos) ? p.variantCombos : [],
    stockSummary: p.stockSummary || null,
  }));
}

function isLowStockItem(item) {
  if (!item.trackStock || item.type === "SERVICE") return false;
  const effectiveStock = getEffectiveStock(item);
  if (effectiveStock <= 0) return true;
  const threshold = item.safetyStock ?? item.minStock;
  if (threshold === null || threshold === undefined || threshold === "") {
    return false;
  }
  return effectiveStock <= Number(threshold);
}

function isStagnantItem(item) {
  const effectiveStock = getEffectiveStock(item);
  if (!item.trackStock || effectiveStock <= 0) return false;
  const refTs = item.lastSaleAt || item.updatedAt;
  if (!refTs) return false;
  const ms = refTs.toMillis ? refTs.toMillis() : new Date(refTs).getTime();
  if (!Number.isFinite(ms)) return false;
  return Date.now() - ms > 14 * 24 * 60 * 60 * 1000;
}

function hasCompleteCosting(item) {
  if (Number(item.cost || 0) > 0) return true;
  const cs = item.costStructure;
  if (!cs) return false;
  return (
    Number(cs.materials || 0) > 0 ||
    Number(cs.mod || 0) > 0 ||
    Number(cs.labor || 0) > 0 ||
    Number(cs.cif || 0) > 0 ||
    Number(cs.total || 0) > 0
  );
}

const costingStats = computed(() => {
  const costables = index.value.filter((i) => i.type !== "RAW_MATERIAL");
  const complete = costables.filter(hasCompleteCosting).length;
  const total = costables.length;
  return {
    total,
    complete,
    incomplete: Math.max(0, total - complete),
    pct: total > 0 ? Math.round((complete / total) * 100) : 0,
  };
});

const quickFilters = computed(() => [
  { value: "all", label: "Todos", count: index.value.length },
  {
    value: "low_stock",
    label: "Bajo stock / Sin stock",
    count: index.value.filter(isLowStockItem).length,
  },
  {
    value: "stagnant_14d",
    label: "Sin movimiento >14d",
    count: index.value.filter(isStagnantItem).length,
  },
  {
    value: "uncosted",
    label: "Costeo incompleto",
    count: costingStats.value.incomplete,
  },
  {
    value: "costed",
    label: "Costeo completo",
    count: costingStats.value.complete,
  },
]);

function getPillCountClass(pill) {
  if (activeFilter.value === pill.value) {
    return "bg-white/15 text-white";
  }
  if (pill.count > 0 && pill.value === "low_stock") {
    return "bg-wala-out-soft text-wala-out font-semibold";
  }
  if (pill.count > 0 && pill.value === "uncosted") {
    return "bg-wala-highlight text-wala-ink font-semibold";
  }
  return "bg-wala-muted text-wala-ink-muted";
}

const wasteSummary = computed(() => {
  const map = {};
  let total = 0;
  wasteTransactions.value.forEach((tx) => {
    const amt = Number(tx.amount || 0);
    total += amt;
    const reason = tx.subcategory || "other";
    if (!map[reason]) {
      map[reason] = {
        reason,
        label: WASTE_REASON_LABELS[reason] || reason,
        count: 0,
        amount: 0,
      };
    }
    map[reason].count += 1;
    map[reason].amount += amt;
  });
  return {
    total,
    count: wasteTransactions.value.length,
    byReason: Object.values(map).sort((a, b) => b.amount - a.amount),
    items: wasteTransactions.value,
  };
});

async function openWasteSummaryModal() {
  showWasteModal.value = true;
  const businessId = route.params.businessId || businessStore.business?.id;
  if (!businessId) return;
  loadingWaste.value = true;
  try {
    const q = query(
      collection(db, "businesses", businessId, "transactions"),
      where("category", "==", "inventory_loss"),
    );
    const snap = await getDocs(q);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const items = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data();
      const ts = data.createdAt?.toMillis
        ? data.createdAt.toMillis()
        : new Date(data.createdAt || 0).getTime();
      if (ts >= startOfMonth) {
        items.push({ uuid: docSnap.id, ...data });
      }
    });
    wasteTransactions.value = items;
  } catch (err) {
    console.warn("⚠️ Error cargando resumen de mermas:", err);
  } finally {
    loadingWaste.value = false;
  }
}

// Cargar inventario inicial
onMounted(async () => {
  if (
    route.query.filter &&
    ["all", "low_stock", "stagnant_14d", "uncosted", "costed"].includes(
      String(route.query.filter),
    )
  ) {
    activeFilter.value = String(route.query.filter);
  }
  loading.value = true;
  try {
    await inventoryStore.getItemsInInventory();
    buildIndex(inventoryStore.allItemsInInventory.value);
  } catch (error) {
    console.error("Error cargando inventario:", error);
  } finally {
    loading.value = false;
  }
});

// Reconstruir índice cuando cambie el inventario
watch(
  () => inventoryStore.allItemsInInventory.value,
  (val) => {
    buildIndex(val);
  },
  { deep: true },
);

// ===== FILTRADO CON DEBOUNCE =====
let debounceTimer;
const debouncedQuery = ref("");

function handleInput() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debouncedQuery.value = searchQuery.value;
  }, 150);
}

const hasActiveFilters = computed(() =>
  Boolean(
    searchQuery.value.trim() ||
      debouncedQuery.value.trim() ||
      activeFilter.value !== "all" ||
      props.selectedType,
  ),
);

function clearFilters() {
  clearTimeout(debounceTimer);
  searchQuery.value = "";
  debouncedQuery.value = "";
  activeFilter.value = "all";
  emit("update:selectedType", null);
}

// Filtrar y ordenar productos alfabéticamente
const filteredProducts = computed(() => {
  const q = normalize(debouncedQuery.value || "");

  let filtered = q
    ? index.value.filter((i) => i.description_lc.includes(q))
    : index.value;

  if (props.selectedType) {
    filtered = filtered.filter((i) => i.type === props.selectedType);
  }

  if (activeFilter.value === "low_stock") {
    filtered = filtered.filter(isLowStockItem);
  } else if (activeFilter.value === "stagnant_14d") {
    filtered = filtered.filter(isStagnantItem);
  } else if (activeFilter.value === "uncosted") {
    filtered = filtered.filter(
      (i) => i.type !== "RAW_MATERIAL" && !hasCompleteCosting(i),
    );
  } else if (activeFilter.value === "costed") {
    filtered = filtered.filter(
      (i) => i.type !== "RAW_MATERIAL" && hasCompleteCosting(i),
    );
  }

  // Ordenar alfabéticamente por descripción
  return [...filtered].sort((a, b) =>
    a.description.localeCompare(b.description, "es", { sensitivity: "base" }),
  );
});

watch(
  [() => filteredProducts.value.length, () => index.value.length, hasActiveFilters],
  ([filteredCount, totalCount, active]) => {
    emit("update:filterSummary", {
      filteredCount,
      totalCount,
      hasActiveFilters: active,
    });
  },
  { immediate: true },
);

// ===== MANEJO DE SELECCIÓN =====
function selectProduct(product) {
  const businessId = route.params.businessId || businessStore.business?.id;

  if (!businessId) {
    console.error("No se encontró businessId");
    return;
  }

  // Navegar a los detalles del producto
  router.push({
    name: "InventoryProductDetails",
    params: {
      businessId: businessId,
      productId: product.uuid,
    },
  });

  // Limpiar búsqueda
  searchQuery.value = "";
  debouncedQuery.value = "";
}

defineExpose({
  openWasteSummaryModal,
  clearFilters,
});
</script>
