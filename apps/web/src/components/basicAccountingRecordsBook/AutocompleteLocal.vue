<template>
  <div class="relative w-full my-3">
    <!-- Input de búsqueda -->
    <div class="relative">
      <input
        ref="inputRef"
        v-model="searchQuery"
        type="text"
        :placeholder="placeholder"
        class="w-full px-4 py-3 rounded-xl border border-wala-divider bg-wala-surface text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus transition-colors"
        inputmode="search"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        @input="handleInput"
        @focus="showDropdown = true"
        @blur="handleBlur"
      />
    </div>

    <!-- Dropdown de resultados -->
    <Transition name="dropdown">
      <div
        v-if="showDropdown && filteredItems.length > 0"
        class="absolute left-0 right-0 top-[calc(100%+4px)] z-50 bg-wala-surface border border-wala-divider rounded-xl shadow-sm max-h-64 overflow-y-auto divide-y divide-wala-divider"
      >
        <button
          v-for="item in filteredItems"
          :key="item.isNewProduct ? 'new' : item.productId"
          type="button"
          class="w-full px-4 py-3 text-left min-h-[48px] flex items-center transition-colors wala-focus"
          :class="
            item.isNewProduct
              ? 'bg-wala-primary-soft/60 hover:bg-wala-primary-soft text-wala-ink'
              : 'hover:bg-wala-muted/60 text-wala-ink'
          "
          @mousedown.prevent="selectItem(item)"
        >
          <!-- Nuevo producto -->
          <template v-if="item.isNewProduct">
            <span class="font-medium text-wala-primary text-sm leading-tight">
              {{ item.productDescription }}
            </span>
          </template>

          <!-- Producto existente -->
          <template v-else>
            <div class="flex items-center justify-between w-full gap-3">
              <div class="min-w-0 flex-1 flex items-center gap-1.5">
                <span class="font-medium text-wala-ink text-sm leading-tight truncate">
                  {{ item.productDescription }}
                </span>
                <span class="text-xs text-wala-ink-muted shrink-0">
                  • {{ item.productUnit || "uni" }}
                </span>
              </div>
              <span class="font-display text-sm font-bold text-wala-ink tabular-nums shrink-0">
                S/ {{ item.productPrice?.toFixed(2) || "0.00" }}
              </span>
            </div>
          </template>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useInventoryStore } from "@/stores/inventoryStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";

// Props
const props = defineProps({
  placeholder: {
    type: String,
    default: "Buscar producto...",
  },
  maxItems: {
    type: Number,
    default: 5,
  },
  debounceMs: {
    type: Number,
    default: 120,
  },
});

// Stores
const inventoryStore = useInventoryStore();
const transactionStore = useTransactionStore();

// State
const inputRef = ref(null);
const searchQuery = ref("");
const showDropdown = ref(false);
const index = ref([]);

// ===== NORMALIZACIÓN Y INDEXADO =====
function normalize(s = "") {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

function buildIndex(items) {
  index.value = items.map((p) => ({
    productId: p.uuid,
    productDescription: p.description,
    productDescription_lc: normalize(p.description || ""),
    productPrice: p.price,
    productUnit: p.unit || "uni",
  }));
}

// Cargar inventario inicial
onMounted(async () => {
  await inventoryStore.getItemsInInventory();
  buildIndex(inventoryStore.allItemsInInventory.value);
});

// Reconstruir índice cuando cambie el inventario
watch(
  () => inventoryStore.allItemsInInventory.value,
  (val) => buildIndex(val),
  { deep: true }
);

// ===== FILTRADO CON DEBOUNCE =====
let debounceTimer;
const debouncedQuery = ref("");

function handleInput() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debouncedQuery.value = searchQuery.value;
  }, props.debounceMs);
}

// Filtrar items según la query con debounce
const filteredItems = computed(() => {
  const q = normalize(debouncedQuery.value || "");

  if (!q) {
    // Sin query, mostrar top N items
    return index.value.slice(0, props.maxItems);
  }

  const filtered = index.value.filter((i) =>
    i.productDescription_lc.includes(q)
  );

  if (filtered.length > 0) {
    return filtered.slice(0, props.maxItems);
  }

  // Sin resultados, ofrecer crear nuevo producto
  return [
    {
      productDescription: `Registrar nuevo producto: ${searchQuery.value}`,
      isNewProduct: true,
    },
  ];
});

// ===== MANEJO DE SELECCIÓN =====
function selectItem(item) {
  if (item.isNewProduct) {
    // Nuevo producto
    const description = (item.productDescription || "")
      .replace("Registrar nuevo producto: ", "")
      .trim();

    transactionStore.modifyItemToAddInTransaction({
      description,
      quantity: null,
      price: null,
      oldOrNewProduct: "new",
      selectedProductUuid: null,
      unit: "uni",
    });
  } else {
    // Producto existente
    const selected = inventoryStore.allItemsInInventory.value.find(
      (p) => p.uuid === item.productId
    );

    if (selected) {
      transactionStore.modifyItemToAddInTransaction({
        description: selected.description,
        price: selected.price,
        cost: selected.cost ?? 0,
        costStructure: selected.costStructure ?? null,
        oldOrNewProduct: "old",
        selectedProductUuid: selected.uuid,
        unit: selected.unit || "uni",
      });
    } else {
      console.error("Producto seleccionado no encontrado:", item.productId);
    }
  }

  // Limpiar input y cerrar dropdown
  searchQuery.value = "";
  debouncedQuery.value = "";
  showDropdown.value = false;
}

function handleBlur() {
  // Pequeño delay para permitir que mousedown se ejecute primero
  setTimeout(() => {
    showDropdown.value = false;
  }, 150);
}
</script>

<style scoped>
.dropdown-enter-active, .dropdown-leave-active { transition: opacity 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1); }
.dropdown-enter-from, .dropdown-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
