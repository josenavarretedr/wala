<template>
  <div
    class="max-w-2xl mx-auto sm:bg-wala-surface sm:border sm:border-wala-divider sm:rounded-2xl sm:p-8 space-y-6 mb-24"
  >
    <!-- Cabecera del Wizard -->
    <div class="flex items-center justify-between pb-3 border-b border-wala-divider">
      <ProgressIndicator
        :currentStep="step - 1"
        :steps="['step1', 'step2', 'step3', 'step4']"
      />

      <button
        type="button"
        @click="cancelWizard"
        aria-label="Cancelar flujo"
        title="Cancelar flujo"
        class="w-11 h-11 flex items-center justify-center rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted transition-colors wala-focus"
      >
        <Xmark class="w-5 h-5" stroke-width="1.8" />
      </button>
    </div>

    <!-- Doodle editorial en Paso 4 (Confirmación) -->
    <div v-if="step === 4" class="pt-1 text-center">
      <svg
        class="w-16 h-16 mx-auto text-wala-ink mix-blend-multiply"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M16 12h32v40l-5-3-5 3-6-3-6 3-5-3-5 3V12Z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M23 23h18M23 31h12"
          stroke="#2F6F73"
          stroke-width="2"
          stroke-linecap="round"
        />
        <path
          d="M23 39h8"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="42" cy="39" r="5" fill="#E7F2F2" stroke="#2F6F73" stroke-width="1.8" />
        <path
          d="m40 39 1.5 1.5L44.5 37"
          stroke="#2F6F73"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </div>

    <!-- Título de Paso -->
    <div class="text-center px-2 space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
        <span v-if="step === 1">¿Qué producto vas a acopiar?</span>
        <span v-else-if="step === 2">Definir cantidad y precio</span>
        <span v-else-if="step === 3">Asignar socio / proveedor</span>
        <span v-else>Confirmar acopio</span>
      </h1>

      <p class="text-sm text-wala-ink-secondary">
        <span v-if="step === 1">Busca y selecciona el insumo o mercadería que vas a acopiar.</span>
        <span v-else-if="step === 2">Indica cuánto vas a acopiar y el precio acordado (estimado).</span>
        <span v-else-if="step === 3">Selecciona el socio a cargo de este acopio o registra uno nuevo.</span>
        <span v-else>Verifica el resumen final antes de ingresar el stock y generar la deuda.</span>
      </p>
    </div>

    <!-- Contenido del Wizard -->
    <div class="wala-slide">
      <!-- STEP 1: Seleccionar Producto -->
      <div v-if="step === 1" class="space-y-5">
        <Suspense>
          <template #default>
            <SearchProductAsync
              mode="acopio"
              placeholder="Buscar insumo o mercadería..."
              @product-selected="handleProductSelected"
            />
          </template>
          <template #fallback>
            <div class="bg-wala-paper border border-wala-divider rounded-xl p-4">
              <AppSkeleton variant="rows" :rows="3" />
            </div>
          </template>
        </Suspense>

        <div
          v-if="selectedProduct"
          class="p-4 border border-wala-system bg-wala-paper rounded-xl flex items-center justify-between gap-3"
        >
          <div class="min-w-0 space-y-0.5">
            <span class="font-display text-xs font-bold text-wala-system uppercase tracking-wider">
              Seleccionado
            </span>
            <p class="font-display font-bold text-wala-ink text-base truncate">
              {{ selectedProduct.description }}
            </p>
            <p class="text-xs text-wala-ink-secondary tabular-nums">
              Stock actual:
              <span class="font-semibold text-wala-ink">
                {{ selectedProduct.stock || 0 }} {{ selectedProduct.unit }}
              </span>
            </p>
          </div>
          <div class="w-10 h-10 rounded-full bg-wala-system-soft text-wala-system flex items-center justify-center shrink-0">
            <Check class="w-5 h-5" stroke-width="2" />
          </div>
        </div>
      </div>

      <!-- STEP 2: Cantidad y Precio acordado -->
      <div v-if="step === 2 && selectedProduct" class="space-y-4">
        <div class="bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider">
          <!-- Producto seleccionado -->
          <div class="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div class="space-y-0.5 min-w-0">
              <p class="font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
                Producto seleccionado
              </p>
              <p class="font-display text-xl font-bold text-wala-ink leading-tight">
                {{ selectedProduct.description }}
              </p>
            </div>
            <span class="inline-flex items-center self-start sm:self-center text-xs font-semibold bg-wala-system-soft text-wala-system px-2.5 py-1 rounded-full tabular-nums shrink-0">
              Stock: {{ selectedProduct.stock || 0 }} {{ selectedProduct.unit }}
            </span>
          </div>

          <!-- Campos de cantidad y precio -->
          <div class="p-4 sm:p-5 space-y-4">
            <div class="space-y-1.5">
              <label
                for="acopio-quantity"
                class="block text-sm font-medium text-wala-ink"
              >
                ¿Cuánto vas a acopiar? ({{ selectedProduct.unit }})
              </label>
              <div class="relative">
                <input
                  id="acopio-quantity"
                  v-model.number="quantity"
                  type="number"
                  min="0.01"
                  step="any"
                  class="w-full px-3.5 py-2.5 pr-14 min-h-[48px] border border-wala-divider rounded-xl bg-wala-surface text-base font-bold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                  placeholder="0.00"
                  autofocus
                />
                <div class="absolute inset-y-0 right-0 flex items-center pr-3.5 pointer-events-none">
                  <span class="text-wala-ink-muted font-mono text-xs font-medium">
                    {{ selectedProduct.unit }}
                  </span>
                </div>
              </div>
            </div>

            <div class="space-y-1.5">
              <label
                for="acopio-price"
                class="block text-sm font-medium text-wala-ink"
              >
                Precio acordado por unidad (estimado, opcional)
              </label>
              <div class="relative">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-wala-ink-muted text-sm font-medium pointer-events-none">
                  S/
                </span>
                <input
                  id="acopio-price"
                  v-model.number="agreedPrice"
                  type="number"
                  min="0"
                  step="any"
                  class="w-full pl-9 pr-4 py-2.5 min-h-[48px] border border-wala-divider rounded-xl bg-wala-surface text-base font-bold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                  placeholder="0.00"
                />
              </div>
              <p
                v-if="selectedProduct.cost !== undefined && selectedProduct.cost !== null"
                class="text-xs text-wala-ink-muted pt-1 flex items-center gap-1.5"
              >
                <InfoCircle class="w-4 h-4 text-wala-system shrink-0" stroke-width="1.8" />
                <span>
                  Costo base en inventario:
                  <strong class="font-semibold text-wala-ink tabular-nums">
                    S/ {{ Number(selectedProduct.cost).toFixed(2) }}
                  </strong>
                </span>
              </p>
            </div>
          </div>
        </div>

        <!-- Barra de Monto Total Estimado -->
        <div
          v-if="quantity > 0"
          class="p-4 bg-wala-quote border border-wala-divider rounded-xl flex justify-between items-center gap-3"
        >
          <span class="text-sm font-semibold text-wala-ink-secondary">
            Monto total estimado
          </span>
          <span class="font-display text-2xl font-extrabold text-wala-ink tabular-nums">
            S/ {{ totalEstimatedAmount.toFixed(2) }}
          </span>
        </div>
      </div>

      <!-- STEP 3: Seleccionar Socio / Proveedor -->
      <div v-if="step === 3" class="space-y-4">
        <!-- Socio Seleccionado -->
        <div
          v-if="selectedSupplier"
          class="p-4 rounded-xl border-2 border-wala-system bg-wala-paper flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-10 h-10 bg-wala-system-soft rounded-lg flex items-center justify-center text-wala-system shrink-0">
              <User class="w-5 h-5" stroke-width="1.8" />
            </div>
            <div class="min-w-0 space-y-0.5">
              <div class="font-display font-bold text-wala-ink truncate">
                {{ selectedSupplier.name }}
              </div>
              <div
                v-if="selectedSupplier.phone"
                class="text-xs text-wala-ink-muted flex items-center gap-1 tabular-nums"
              >
                <Phone class="w-3.5 h-3.5 shrink-0" stroke-width="1.8" />
                <span>{{ selectedSupplier.phone }}</span>
              </div>
              <div
                v-if="selectedSupplier.pendingBalance > 0"
                class="text-xs text-wala-out font-medium tabular-nums"
              >
                Deuda acumulada: S/ {{ selectedSupplier.pendingBalance.toFixed(2) }}
              </div>
            </div>
          </div>

          <button
            type="button"
            @click="clearSupplier"
            class="min-h-[44px] px-3.5 rounded-lg border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink font-semibold text-xs transition-colors wala-focus shrink-0"
          >
            Cambiar
          </button>
        </div>

        <!-- Búsqueda o Formulario de Registro -->
        <div v-else class="space-y-4">
          <div v-if="!showCreateForm" class="space-y-3.5">
            <!-- Buscador -->
            <div class="relative">
              <Search
                class="w-4 h-4 text-wala-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                stroke-width="1.8"
              />
              <input
                v-model="supplierSearchQuery"
                type="text"
                data-preserve-case="true"
                placeholder="Buscar socio por nombre, RUC/DNI o teléfono..."
                class="w-full pl-10 pr-4 min-h-[44px] rounded-xl border border-wala-divider bg-wala-paper text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus transition-colors"
              />
            </div>

            <!-- Lista abierta de socios filtrados -->
            <div
              v-if="filteredSuppliers.length > 0"
              class="bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider max-h-64 overflow-y-auto"
            >
              <button
                v-for="sup in filteredSuppliers"
                :key="sup.supplierId"
                type="button"
                @click="selectSupplier(sup)"
                class="w-full px-4 py-3.5 hover:bg-wala-quote/70 transition-colors flex items-center justify-between gap-3 text-left wala-focus"
              >
                <div class="min-w-0 space-y-0.5">
                  <div class="font-display font-bold text-sm text-wala-ink truncate">
                    {{ sup.name }}
                  </div>
                  <div class="flex items-center gap-3 flex-wrap text-xs">
                    <span
                      v-if="sup.rucOrDni"
                      class="inline-flex items-center gap-1 text-wala-system font-medium font-mono tabular-nums"
                    >
                      <Page class="w-3.5 h-3.5 shrink-0" stroke-width="1.8" />
                      <span>{{ sup.rucOrDni }}</span>
                    </span>
                    <span
                      v-if="sup.phone"
                      class="inline-flex items-center gap-1 text-wala-ink-muted font-mono tabular-nums"
                    >
                      <Phone class="w-3.5 h-3.5 shrink-0" stroke-width="1.8" />
                      <span>{{ sup.phone }}</span>
                    </span>
                  </div>
                </div>
                <NavArrowRight class="w-4 h-4 text-wala-ink-muted shrink-0" stroke-width="1.8" />
              </button>
            </div>
            <div
              v-else
              class="bg-wala-paper border border-wala-divider rounded-xl p-6 text-center text-wala-ink-muted text-sm"
            >
              No se encontraron socios/proveedores registrados.
            </div>

            <button
              type="button"
              @click="showCreateForm = true"
              class="w-full min-h-[44px] px-4 bg-wala-paper hover:bg-wala-muted text-wala-ink rounded-xl font-semibold text-sm border border-dashed border-wala-divider transition-colors inline-flex items-center justify-center gap-2 wala-focus"
            >
              <Plus class="w-4 h-4 shrink-0" stroke-width="1.8" />
              <span>Registrar nuevo socio (proveedor)</span>
            </button>
          </div>

          <!-- Crear Socio -->
          <div
            v-else
            class="bg-wala-paper p-5 rounded-xl border border-wala-divider space-y-4"
          >
            <h3 class="font-display text-base font-bold text-wala-ink">
              Registrar socio
            </h3>

            <div class="space-y-3">
              <div class="space-y-1">
                <label
                  for="new-supplier-name"
                  class="block text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wider"
                >
                  Nombre / Razón Social *
                </label>
                <input
                  id="new-supplier-name"
                  v-model="newSupplier.name"
                  type="text"
                  data-preserve-case="true"
                  placeholder="Ej: Juan Perez (Socio)"
                  class="w-full px-3.5 min-h-[44px] border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
                />
              </div>

              <div class="space-y-1">
                <label
                  for="new-supplier-doc"
                  class="block text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wider"
                >
                  RUC o DNI
                </label>
                <input
                  id="new-supplier-doc"
                  v-model="newSupplier.rucOrDni"
                  type="text"
                  data-preserve-case="true"
                  placeholder="Ej: 45678901 / 20601234567"
                  maxlength="11"
                  class="w-full px-3.5 min-h-[44px] border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                />
              </div>

              <div class="space-y-1">
                <label
                  for="new-supplier-phone"
                  class="block text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wider"
                >
                  Teléfono
                </label>
                <input
                  id="new-supplier-phone"
                  v-model="newSupplier.phone"
                  type="tel"
                  placeholder="Ej: 999888777"
                  class="w-full px-3.5 min-h-[44px] border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                />
              </div>
            </div>

            <div class="flex gap-3 pt-1">
              <button
                type="button"
                @click="showCreateForm = false"
                class="flex-1 min-h-[44px] px-4 border border-wala-divider bg-wala-surface hover:bg-wala-muted rounded-xl text-wala-ink font-semibold text-sm transition-colors wala-focus"
              >
                Cancelar
              </button>
              <button
                type="button"
                @click="registerNewSupplier"
                :disabled="!newSupplier.name.trim() || isSubmitting"
                class="flex-1 min-h-[44px] px-4 bg-wala-system hover:bg-wala-system-hover text-white font-semibold text-sm rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
              >
                {{ isSubmitting ? 'Registrando...' : 'Guardar y seleccionar' }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- STEP 4: Confirmación (Comprobante editorial) -->
      <div v-if="step === 4 && selectedProduct && selectedSupplier" class="space-y-4">
        <div class="bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider overflow-hidden">
          <!-- Producto y Cantidad -->
          <div class="p-4 sm:p-5 flex justify-between items-start gap-4">
            <div class="space-y-0.5 min-w-0">
              <p class="font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
                Producto
              </p>
              <p class="font-display text-lg font-bold text-wala-ink leading-snug">
                {{ selectedProduct.description }}
              </p>
            </div>
            <div class="text-right space-y-0.5 shrink-0">
              <p class="font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
                Cantidad
              </p>
              <p class="font-display text-lg font-bold text-wala-system tabular-nums">
                {{ quantity }} {{ selectedProduct.unit }}
              </p>
            </div>
          </div>

          <!-- Socio y Precio pactado -->
          <div class="p-4 sm:p-5 flex justify-between items-start gap-4">
            <div class="space-y-0.5 min-w-0">
              <p class="font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
                Socio a cargo
              </p>
              <p class="font-display text-base font-bold text-wala-ink">
                {{ selectedSupplier.name }}
              </p>
              <p
                v-if="selectedSupplier.rucOrDni"
                class="font-mono text-xs text-wala-system tabular-nums"
              >
                Doc: {{ selectedSupplier.rucOrDni }}
              </p>
              <p
                v-if="selectedSupplier.phone"
                class="font-mono text-xs text-wala-ink-muted tabular-nums"
              >
                Tel: {{ selectedSupplier.phone }}
              </p>
            </div>
            <div class="text-right space-y-1 shrink-0">
              <p class="font-display text-xs font-bold text-wala-ink-muted uppercase tracking-wider">
                Precio unitario
              </p>
              <p
                v-if="Number(agreedPrice || 0) > 0"
                class="font-display text-base font-bold text-wala-ink tabular-nums"
              >
                S/ {{ Number(agreedPrice).toFixed(2) }}
              </p>
              <span
                v-else
                class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-wala-highlight text-wala-ink text-xs font-semibold"
              >
                Precio por definir
              </span>
            </div>
          </div>

          <!-- Deuda total -->
          <div class="p-4 sm:p-5 bg-wala-quote/70 flex justify-between items-center gap-3">
            <div class="space-y-1">
              <span class="text-sm font-semibold text-wala-ink">
                Deuda por liquidar
              </span>
              <p v-if="!agreedPrice || Number(agreedPrice) === 0" class="text-xs text-wala-ink-muted">
                Podrás ajustar el precio antes de liquidar.
              </p>
            </div>
            <span class="font-display text-2xl font-extrabold text-wala-ink tabular-nums shrink-0">
              S/ {{ totalEstimatedAmount.toFixed(2) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- Barra inferior fija -->
  <div
    class="fixed bottom-0 left-0 right-0 z-40 bg-wala-paper/95 backdrop-blur-sm border-t border-wala-divider px-4 py-3"
  >
    <div class="flex items-center gap-3 max-w-2xl mx-auto">
      <button
        type="button"
        @click="prevStep"
        :disabled="step === 1"
        class="min-h-[48px] px-4 rounded-xl text-wala-ink-secondary hover:bg-wala-muted font-semibold text-sm inline-flex items-center justify-center gap-1.5 transition-colors wala-focus disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <NavArrowLeft class="w-4 h-4 shrink-0" stroke-width="1.8" />
        <span>Atrás</span>
      </button>

      <button
        v-if="step === 4"
        type="button"
        @click="confirmAcopio"
        :disabled="isProcessing"
        class="flex-1 min-h-[48px] px-5 rounded-xl bg-wala-system hover:bg-wala-system-hover text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors wala-focus disabled:bg-wala-muted disabled:text-wala-ink-muted disabled:cursor-not-allowed"
      >
        <span
          v-if="isProcessing"
          class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
        ></span>
        <Check v-else class="w-4 h-4 shrink-0" stroke-width="2" />
        <span>{{ isProcessing ? 'Registrando...' : 'Confirmar y Acopiar' }}</span>
      </button>

      <button
        v-else
        type="button"
        @click="nextStep"
        :disabled="!canProceedNext"
        class="flex-1 min-h-[48px] px-5 rounded-xl bg-wala-ink hover:bg-wala-ink/90 text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors wala-focus disabled:bg-wala-muted disabled:text-wala-ink-muted disabled:cursor-not-allowed"
      >
        <span>Continuar</span>
        <NavArrowRight class="w-4 h-4 shrink-0" stroke-width="1.8" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import {
  Xmark,
  Check,
  InfoCircle,
  User,
  Phone,
  Search,
  Page,
  NavArrowRight,
  NavArrowLeft,
  Plus,
} from '@iconoir/vue';
import { useToast } from '@/composables/useToast';
import { useInventoryStore } from '@/stores/inventoryStore';
import { useSupplierStore } from '@/stores/supplierStore';
import { useAcopioStore } from '@/stores/acopioStore';
import { useCashOpeningValidation } from '@/composables/useCashOpeningValidation';
import SearchProductAsync from '@/components/basicAccountingRecordsBook/SearchProductAsync.vue';
import ProgressIndicator from '@/components/ui/ProgressIndicator.vue';
import AppSkeleton from '@/components/ui/AppSkeleton.vue';

const router = useRouter();
const route = useRoute();
const { success, error: showError } = useToast();
const { checkCashOpening, showOpeningRequiredToast } = useCashOpeningValidation();

const inventoryStore = useInventoryStore();
const supplierStore = useSupplierStore();
const acopioStore = useAcopioStore();

// State
const step = ref(1);
const selectedProduct = ref(null);
const quantity = ref(null);
const agreedPrice = ref(null);
const selectedSupplier = ref(null);

const supplierSearchQuery = ref('');
const showCreateForm = ref(false);
const isSubmitting = ref(false);
const isProcessing = ref(false);

const newSupplier = ref({
  name: '',
  rucOrDni: '',
  phone: '',
});

// Cargar proveedores al inicio y verificar apertura de caja
onMounted(async () => {
  const businessId = route.params.businessId;
  if (businessId) {
    const hasOpening = await checkCashOpening(businessId);
    if (!hasOpening) {
      showOpeningRequiredToast(businessId);
      router.push({
        name: 'InventoryAcopioDashboard',
        params: { businessId },
      });
      return;
    }
    await supplierStore.fetchSuppliers(businessId);
  }
});

const totalEstimatedAmount = computed(() => {
  return (Number(quantity.value) || 0) * (Number(agreedPrice.value) || 0);
});

const filteredSuppliers = computed(() => {
  const query = supplierSearchQuery.value.toLowerCase().trim();
  return supplierStore.suppliers.filter(
    (s) =>
      s.isActive &&
      s.isPartner === true &&
      (s.name.toLowerCase().includes(query) ||
        (s.phone && s.phone.includes(query)) ||
        (s.rucOrDni && s.rucOrDni.toLowerCase().includes(query)))
  );
});

// Logic
const handleProductSelected = async (product) => {
  try {
    selectedProduct.value = await inventoryStore.getProductDetails(product.uuid);
    if (
      selectedProduct.value?.cost !== undefined &&
      selectedProduct.value?.cost !== null &&
      !isNaN(Number(selectedProduct.value.cost))
    ) {
      agreedPrice.value = Number(selectedProduct.value.cost);
    } else {
      agreedPrice.value = null;
    }
    step.value = 2;
  } catch (err) {
    showError('Error al cargar detalles del producto');
  }
};

const selectSupplier = (supplier) => {
  selectedSupplier.value = supplier;
  supplierSearchQuery.value = '';
};

const clearSupplier = () => {
  selectedSupplier.value = null;
};

const registerNewSupplier = async () => {
  if (!newSupplier.value.name.trim()) return;

  isSubmitting.value = true;
  try {
    const created = await supplierStore.createSupplier({
      name: newSupplier.value.name,
      rucOrDni: newSupplier.value.rucOrDni,
      phone: newSupplier.value.phone,
      isPartner: true,
    });
    success('Socio registrado y seleccionado con éxito');
    selectedSupplier.value = created;
    showCreateForm.value = false;
    newSupplier.value = { name: '', rucOrDni: '', phone: '' };
  } catch (err) {
    showError('Error al registrar socio: ' + err.message);
  } finally {
    isSubmitting.value = false;
  }
};

const nextStep = () => {
  if (step.value < 4) step.value++;
};

const prevStep = () => {
  if (step.value > 1) step.value--;
};

const cancelWizard = () => {
  router.push({ name: 'InventoryDashboard' });
};

const canProceedNext = computed(() => {
  if (step.value === 1) {
    return !!selectedProduct.value;
  }
  if (step.value === 2) {
    return !!quantity.value && quantity.value > 0;
  }
  if (step.value === 3) {
    return !!selectedSupplier.value;
  }
  return true;
});

const confirmAcopio = async () => {
  const businessId = route.params.businessId;
  const hasOpening = await checkCashOpening(businessId);
  if (!hasOpening) {
    showOpeningRequiredToast(businessId);
    return;
  }

  isProcessing.value = true;
  try {
    const acopioPayload = {
      productId: selectedProduct.value.uuid,
      productDescription: selectedProduct.value.description,
      unit: selectedProduct.value.unit || 'uni',
      quantity: Number(quantity.value),
      agreedPrice:
        agreedPrice.value !== null && agreedPrice.value !== undefined
          ? Number(agreedPrice.value)
          : 0,
      supplierId: selectedSupplier.value.supplierId,
      supplierName: selectedSupplier.value.name,
    };

    await acopioStore.registerNewAcopio(acopioPayload);
    success('Acopio registrado exitosamente');

    // Refrescar inventario local
    await inventoryStore.getItemsInInventory();

    // Redirigir al listado de acopios
    router.push({
      name: 'InventoryAcopioDashboard',
      params: { businessId: route.params.businessId },
    });
  } catch (err) {
    console.error(err);
    if (err.message && err.message.includes('aperturar la caja primero')) {
      showOpeningRequiredToast(businessId);
    } else {
      showError(err.message || 'Ocurrió un error al registrar el acopio');
    }
  } finally {
    isProcessing.value = false;
  }
};
</script>
