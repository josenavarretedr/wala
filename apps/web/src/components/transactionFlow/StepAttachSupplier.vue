<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Asignar Proveedor
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        {{
          isInternalOwnerOrFamilyTx
            ? "Opcional: puedes registrar este movimiento interno sin proveedor o vincular uno si lo deseas"
            : "Todo egreso o compra de mercadería requiere identificar un proveedor"
        }}
      </p>
    </div>

    <!-- Aviso de movimiento interno (Dueño / Familia) -->
    <div
      v-if="isInternalOwnerOrFamilyTx && !selectedSupplier"
      class="max-w-lg mx-auto p-4 rounded-xl border border-wala-system/30 bg-wala-system-soft/60 flex items-start gap-3"
    >
      <div
        class="w-9 h-9 bg-wala-system text-white rounded-lg flex items-center justify-center shrink-0 mt-0.5"
      >
        <Check class="w-5 h-5" />
      </div>
      <div class="text-left space-y-1">
        <p class="text-sm font-bold text-wala-ink">
          Movimiento interno ({{ internalTxLabel }}) — Proveedor opcional
        </p>
        <p class="text-xs text-wala-ink-secondary leading-relaxed">
          Al tratarse de un movimiento interno de dueño o familia, no necesitas seleccionar un proveedor externo. Puedes presionar <strong class="text-wala-ink">Siguiente</strong> directamente.
        </p>
      </div>
    </div>

    <!-- Proveedor Seleccionado -->
    <div v-if="selectedSupplier" class="max-w-lg mx-auto">
      <div
        class="p-4 rounded-xl border-2 border-wala-in bg-wala-in-soft/50 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="w-10 h-10 bg-wala-in text-white rounded-lg flex items-center justify-center shrink-0"
          >
            <Building class="w-5 h-5" />
          </div>
          <div class="text-left min-w-0">
            <div class="font-semibold text-wala-ink truncate">
              {{ selectedSupplier.name }}
            </div>
            <div class="flex items-center gap-2 text-xs text-wala-ink-secondary mt-0.5 flex-wrap tabular-nums">
              <span v-if="selectedSupplier.rucOrDni" class="font-medium text-wala-system">DNI/RUC: {{ selectedSupplier.rucOrDni }}</span>
              <span v-if="selectedSupplier.phone">Tel: {{ selectedSupplier.phone }}</span>
            </div>
            <div
              v-if="selectedSupplier.pendingBalance > 0"
              class="text-xs text-wala-out font-medium mt-0.5 tabular-nums"
            >
              Saldo pendiente: S/ {{ selectedSupplier.pendingBalance.toFixed(2) }}
            </div>
          </div>
        </div>
        <button
          type="button"
          @click="clearSelection"
          class="text-xs font-medium text-wala-ink-secondary hover:text-wala-ink px-2.5 py-1.5 rounded-lg hover:bg-wala-surface transition-colors wala-focus shrink-0"
        >
          Cambiar
        </button>
      </div>
    </div>

    <!-- Búsqueda / Registro de Proveedor -->
    <div v-else class="max-w-lg mx-auto space-y-4">
      <div v-if="!showCreateForm" class="space-y-4">
        <!-- Input de búsqueda -->
        <div class="relative">
          <div
            class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-wala-ink-muted"
          >
            <Search class="w-4 h-4" />
          </div>
          <input
            v-model="searchQuery"
            type="text"
            data-preserve-case="true"
            placeholder="Buscar proveedor por nombre, RUC/DNI o teléfono..."
            class="w-full pl-10 pr-4 py-3 rounded-xl border border-wala-divider bg-wala-surface text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
          />
        </div>

        <!-- Lista de proveedores filtrados -->
        <div v-if="filteredSuppliers.length > 0" class="bg-wala-surface border border-wala-divider rounded-xl divide-y divide-wala-divider max-h-64 overflow-y-auto">
          <button
            type="button"
            v-for="supplier in filteredSuppliers"
            :key="supplier.supplierId"
            @click="selectSupplier(supplier)"
            class="w-full p-3.5 hover:bg-wala-paper transition-colors flex items-center justify-between text-left wala-focus"
          >
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-semibold text-sm text-wala-ink truncate">{{ supplier.name }}</span>
                <span
                  v-if="supplier.isPartner"
                  class="px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system border border-wala-system/25"
                >
                  Socio
                </span>
              </div>
              <div class="flex items-center gap-2 text-xs text-wala-ink-muted mt-0.5 flex-wrap tabular-nums">
                <span v-if="supplier.rucOrDni" class="font-medium text-wala-system">DNI/RUC: {{ supplier.rucOrDni }}</span>
                <span v-if="supplier.phone">Tel: {{ supplier.phone }}</span>
              </div>
            </div>
            <NavArrowRight class="w-4 h-4 text-wala-ink-muted shrink-0" />
          </button>
        </div>

        <div v-else class="text-center py-6 text-wala-ink-muted text-sm">
          No se encontraron proveedores.
        </div>

        <!-- Botón para mostrar formulario de registro -->
        <button
          type="button"
          @click="showCreateForm = true"
          class="w-full py-3 px-4 bg-wala-surface hover:bg-wala-system-soft/40 text-wala-ink-secondary hover:text-wala-system rounded-xl font-medium text-sm border border-dashed border-wala-divider hover:border-wala-system transition-colors flex items-center justify-center gap-2 wala-focus"
        >
          <Plus class="w-4 h-4" />
          Registrar nuevo proveedor
        </button>
      </div>

      <!-- Formulario para crear nuevo proveedor -->
      <div v-else class="bg-wala-surface p-5 sm:p-6 rounded-xl border border-wala-divider space-y-4">
        <h2 class="font-display text-lg font-bold text-wala-ink">Registrar Proveedor</h2>
        
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-semibold text-wala-ink-muted uppercase tracking-wider mb-1"
              >Nombre / Razón Social *</label
            >
            <input
              v-model="newSupplier.name"
              type="text"
              data-preserve-case="true"
              placeholder="Ej: Distribuidora Central S.A."
              class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-wala-ink-muted uppercase tracking-wider mb-1"
              >RUC o DNI</label
            >
            <input
              v-model="newSupplier.rucOrDni"
              type="text"
              placeholder="Ej: 20601234567 / 45678901"
              maxlength="11"
              class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
            />
          </div>

          <div>
            <label class="block text-xs font-semibold text-wala-ink-muted uppercase tracking-wider mb-1"
              >Teléfono de contacto</label
            >
            <input
              v-model="newSupplier.phone"
              type="tel"
              placeholder="Ej: 987654321"
              class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
            />
          </div>
        </div>

        <div class="flex gap-3 pt-2">
          <button
            type="button"
            @click="showCreateForm = false"
            class="flex-1 py-2.5 px-4 border border-wala-divider rounded-xl text-wala-ink text-sm font-medium hover:bg-wala-paper transition-colors wala-focus"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="registerNewSupplier"
            :disabled="!newSupplier.name.trim() || isSubmitting"
            class="flex-1 py-2.5 px-4 bg-wala-primary hover:bg-wala-primary-hover text-white text-sm font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
          >
            {{ isSubmitting ? "Registrando..." : "Guardar" }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { Check, Building, Search, NavArrowRight, Plus } from "@iconoir/vue";
import { useSupplierStore } from "@/stores/supplierStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAddStockFlowStore } from "@/stores/Inventory/AddStockFlow";
import { useBusinessStore } from "@/stores/businessStore";
import { useToast } from "@/composables/useToast";
import { useRoute } from "vue-router";

const route = useRoute();
const supplierStore = useSupplierStore();
const transactionStore = useTransactionStore();
const addStockFlow = useAddStockFlowStore();
const businessStore = useBusinessStore();
const { success, error } = useToast();

const isAddStockFlow = computed(() => route.name === "AddStock");

const isInternalOwnerOrFamilyTx = computed(() => {
  if (isAddStockFlow.value) return false;
  const tx = transactionStore.transactionToAdd.value;
  return (
    tx.category === "owner_draw" ||
    ["owner_salary", "family_salary", "personal_withdrawal"].includes(tx.subcategory)
  );
});

const internalTxLabel = computed(() => {
  const tx = transactionStore.transactionToAdd.value;
  if (tx.category === "owner_draw" || tx.subcategory === "personal_withdrawal") {
    return "Retiro personal del dueño";
  }
  if (tx.subcategory === "owner_salary") return "Salario del dueño";
  if (tx.subcategory === "family_salary") return "Salario de los familiares";
  return "Negocio y Dueño";
});

// Estado
const searchQuery = ref("");
const showCreateForm = ref(false);
const isSubmitting = ref(false);
const selectedSupplier = ref(null);

const newSupplier = ref({
  name: "",
  rucOrDni: "",
  phone: "",
});

// Cargar proveedores al montar
onMounted(async () => {
  const businessId = businessStore.getBusinessId;
  if (businessId) {
    await supplierStore.fetchSuppliers(businessId);
    
    // Si ya existe selección previa
    let prevSupplierId = null;
    if (isAddStockFlow.value) {
      prevSupplierId = addStockFlow.addStockData.supplierId;
    } else {
      prevSupplierId = transactionStore.transactionToAdd.value.supplierId;
    }

    if (prevSupplierId) {
      const found = supplierStore.suppliers.find(s => s.supplierId === prevSupplierId);
      if (found) {
        selectedSupplier.value = found;
      }
    }
  }
});

const filteredSuppliers = computed(() => {
  return supplierStore.searchSuppliers(searchQuery.value);
});

// Selección
function selectSupplier(supplier) {
  selectedSupplier.value = supplier;
  searchQuery.value = "";
}

function clearSelection() {
  selectedSupplier.value = null;
}

// Registro
async function registerNewSupplier() {
  if (!newSupplier.value.name.trim()) return;
  
  isSubmitting.value = true;
  try {
    const created = await supplierStore.createSupplier({
      name: newSupplier.value.name,
      rucOrDni: newSupplier.value.rucOrDni,
      phone: newSupplier.value.phone,
    });
    
    success("Proveedor registrado con éxito");
    selectedSupplier.value = created;
    showCreateForm.value = false;
    newSupplier.value = { name: "", rucOrDni: "", phone: "" };
  } catch (err) {
    error("Error al registrar proveedor: " + err.message);
  } finally {
    isSubmitting.value = false;
  }
}

// Sincronizar selección con los stores correspondientes
watch(selectedSupplier, (supplier) => {
  if (isAddStockFlow.value) {
    if (supplier) {
      addStockFlow.addStockData.supplierId = supplier.supplierId;
      addStockFlow.addStockData.supplierName = supplier.name;
      addStockFlow.addStockData.supplierPhone = supplier.phone;
      addStockFlow.addStockData.supplierRucOrDni = supplier.rucOrDni || null;
    } else {
      addStockFlow.addStockData.supplierId = null;
      addStockFlow.addStockData.supplierName = null;
      addStockFlow.addStockData.supplierPhone = null;
      addStockFlow.addStockData.supplierRucOrDni = null;
    }
  } else {
    if (supplier) {
      transactionStore.transactionToAdd.value.supplierId = supplier.supplierId;
      transactionStore.transactionToAdd.value.supplierName = supplier.name;
      transactionStore.transactionToAdd.value.supplierPhone = supplier.phone;
      transactionStore.transactionToAdd.value.supplierRucOrDni = supplier.rucOrDni || null;
    } else {
      transactionStore.transactionToAdd.value.supplierId = null;
      transactionStore.transactionToAdd.value.supplierName = null;
      transactionStore.transactionToAdd.value.supplierPhone = null;
      transactionStore.transactionToAdd.value.supplierRucOrDni = null;
    }
  }
  
  console.log("🏢 [StepAttachSupplier] Proveedor sincronizado:", supplier?.name);
});
</script>
