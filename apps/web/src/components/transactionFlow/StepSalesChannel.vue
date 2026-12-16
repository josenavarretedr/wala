<template>
  <div class="space-y-6 wala-slide">
    <!-- Título del paso -->
    <div class="text-center space-y-1">
      <h2 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Canal de Venta
      </h2>
      <p class="text-sm text-wala-ink-secondary">
        ¿Cómo se entrega esta venta?
      </p>
    </div>

    <!-- Selector de canal (wala-system unificado) -->
    <div class="grid grid-cols-3 gap-3">
      <!-- En Local -->
      <button
        type="button"
        @click="selectChannel('LOCAL')"
        :class="[
          'p-4 rounded-xl flex flex-col items-center gap-2 transition-colors wala-focus',
          salesChannel === 'LOCAL'
            ? 'border-2 border-wala-system bg-wala-system-soft text-wala-system'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-system text-wala-ink-muted',
        ]"
      >
        <Shop class="w-7 h-7" />
        <span
          class="text-xs sm:text-sm"
          :class="salesChannel === 'LOCAL' ? 'font-bold text-wala-ink' : 'font-medium text-wala-ink'"
        >En Local</span>
      </button>

      <!-- Para Llevar -->
      <button
        type="button"
        @click="selectChannel('TAKEAWAY')"
        :class="[
          'p-4 rounded-xl flex flex-col items-center gap-2 transition-colors wala-focus',
          salesChannel === 'TAKEAWAY'
            ? 'border-2 border-wala-system bg-wala-system-soft text-wala-system'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-system text-wala-ink-muted',
        ]"
      >
        <ShoppingBag class="w-7 h-7" />
        <span
          class="text-xs sm:text-sm"
          :class="salesChannel === 'TAKEAWAY' ? 'font-bold text-wala-ink' : 'font-medium text-wala-ink'"
        >Para Llevar</span>
      </button>

      <!-- Delivery -->
      <button
        type="button"
        @click="selectChannel('DELIVERY')"
        :class="[
          'p-4 rounded-xl flex flex-col items-center gap-2 transition-colors wala-focus',
          salesChannel === 'DELIVERY'
            ? 'border-2 border-wala-system bg-wala-system-soft text-wala-system'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-system text-wala-ink-muted',
        ]"
      >
        <Motorcycle class="w-7 h-7" />
        <span
          class="text-xs sm:text-sm"
          :class="salesChannel === 'DELIVERY' ? 'font-bold text-wala-ink' : 'font-medium text-wala-ink'"
        >Delivery</span>
      </button>
    </div>

    <!-- Selector de plataforma (solo DELIVERY) -->
    <div
      v-if="salesChannel === 'DELIVERY'"
      class="bg-wala-surface rounded-xl border border-wala-divider p-4 sm:p-5 space-y-4 wala-slide"
    >
      <div>
        <h3 class="font-display text-base font-bold text-wala-ink">
          Plataforma de Delivery
        </h3>
        <p class="text-xs text-wala-ink-muted">
          Selecciona la plataforma por la que se gestionó este pedido
        </p>
      </div>

      <!-- Plataformas disponibles -->
      <div class="flex flex-wrap gap-2">
        <button
          v-for="platform in enabledPlatforms"
          :key="platform.id"
          type="button"
          @click="selectPlatform(platform)"
          :class="[
            'px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors wala-focus',
            selectedPlatform === platform.id
              ? 'border-wala-system bg-wala-system-soft text-wala-system font-semibold'
              : 'border-wala-divider bg-wala-paper text-wala-ink hover:border-wala-system',
          ]"
        >
          {{ platform.name }}
        </button>

        <!-- Plataforma custom -->
        <button
          type="button"
          @click="selectPlatform({ id: 'custom', name: '', defaultCommission: 0 })"
          :class="[
            'px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors wala-focus',
            selectedPlatform === 'custom'
              ? 'border-wala-system bg-wala-system-soft text-wala-system font-semibold'
              : 'border-wala-divider bg-wala-paper text-wala-ink hover:border-wala-system',
          ]"
        >
          + Otra
        </button>
      </div>

      <!-- Input nombre custom -->
      <div v-if="selectedPlatform === 'custom'" class="space-y-1.5">
        <label class="block text-sm font-medium text-wala-ink">Nombre de la plataforma</label>
        <input
          v-model="customPlatformName"
          type="text"
          data-preserve-case="true"
          placeholder="Ej: Mi app propia"
          class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
          @input="updateCustomPlatform"
        />
      </div>

        <!-- Input Costo de Envío (solo WhatsApp Directo) -->
        <div v-if="selectedPlatform === 'whatsapp'" class="space-y-2">
          <label class="text-sm font-medium text-wala-ink">
            Costo de Envío / Delivery (S/)
          </label>
          <div class="relative">
            <input
              v-model.number="deliveryCost"
              type="number"
              min="0"
              step="0.5"
              placeholder="0.00"
              class="w-full px-4 py-3 pr-12 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-lg font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
              @input="updateDeliveryCost"
            />
            <span class="absolute right-4 top-1/2 -translate-y-1/2 text-wala-ink-muted font-semibold">S/</span>
          </div>
          <p class="text-xs text-wala-ink-muted">
            Este monto se sumará al total cobrado al cliente. Se registrará automáticamente una salida de dinero en la misma cuenta por el mismo valor para pagar el delivery.
          </p>
        </div>

        <!-- Delivery Gratis (solo WhatsApp Directo) -->
        <div v-if="selectedPlatform === 'whatsapp'" class="flex items-center justify-between gap-3 p-3.5 bg-wala-quote rounded-xl border border-wala-divider mt-2">
          <div class="space-y-0.5">
            <span class="text-sm font-semibold text-wala-ink">¿Delivery Gratis?</span>
            <p class="text-xs text-wala-ink-secondary">No cobrar el costo de envío al cliente (el negocio lo absorbe)</p>
          </div>
          <button
            type="button"
            @click="toggleDeliveryFree"
            :class="[
              'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors wala-focus',
              isDeliveryFree ? 'bg-wala-primary' : 'bg-wala-divider'
            ]"
          >
            <span
              :class="[
                'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-wala-surface shadow-sm ring-0 transition-transform duration-200',
                isDeliveryFree ? 'translate-x-5' : 'translate-x-0'
              ]"
            />
          </button>
        </div>

        <!-- Input comisión (otras plataformas) -->
        <div v-if="selectedPlatform && selectedPlatform !== 'whatsapp'" class="space-y-2">
          <label class="text-sm font-medium text-wala-ink">
            Comisión de la plataforma (%)
          </label>
          <div class="relative">
            <input
              v-model.number="commissionPct"
              type="number"
              min="0"
              max="100"
              step="0.5"
              placeholder="0"
              class="w-full px-4 py-3 pr-12 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-lg font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
              @input="updateCommission"
            />
            <span class="absolute right-4 top-1/2 -translate-y-1/2 text-wala-ink-muted font-semibold">%</span>
          </div>
          <p class="text-xs text-wala-ink-muted">
            Se calcula sobre el total del pedido como referencia
          </p>
        </div>
      </div>

    <!-- Envases necesarios (DELIVERY o TAKEAWAY) -->
    <Transition name="wala-slide">
      <div
        v-if="(salesChannel === 'DELIVERY' || salesChannel === 'TAKEAWAY') && packagingItems.length > 0"
        class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider p-4 sm:p-5 space-y-3"
      >
        <div class="flex items-center gap-2">
          <Package class="w-5 h-5 text-wala-system" />
          <h3 class="text-base font-semibold text-wala-ink">Envases Necesarios</h3>
        </div>

        <div class="divide-y divide-wala-divider border-t border-wala-divider">
          <div
            v-for="pkg in packagingItems"
            :key="pkg.productId"
            class="flex items-center justify-between py-2.5"
          >
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium text-wala-ink">
                {{ pkg.quantity }}× {{ pkg.description }}
              </span>
              <span class="text-xs text-wala-ink-muted">({{ pkg.unit }})</span>
            </div>
            <span class="text-sm font-semibold text-wala-ink tabular-nums">
              S/ {{ (pkg.subtotal || 0).toFixed(2) }}
            </span>
          </div>
        </div>

        <div class="flex justify-between items-center pt-2 border-t border-wala-divider">
          <span class="text-sm font-medium text-wala-ink-secondary">Total envases:</span>
          <span class="text-base font-bold text-wala-ink tabular-nums">
            S/ {{ packagingCostTotal.toFixed(2) }}
          </span>
        </div>
      </div>
    </Transition>

    <!-- Mensaje cuando no hay envases configurados -->
    <div
      v-if="(salesChannel === 'DELIVERY' || salesChannel === 'TAKEAWAY') && packagingItems.length === 0 && !loadingPackaging"
      class="bg-wala-muted/50 rounded-xl border border-wala-divider p-4 text-center"
    >
      <p class="text-sm text-wala-ink-secondary flex items-center justify-center gap-2">
        <Package class="w-5 h-5 text-wala-ink-muted shrink-0" />
        Ningún producto de esta venta tiene envases de delivery configurados.
      </p>
      <p class="text-xs text-wala-ink-muted mt-1">
        Puedes configurar envases desde la sección de costos de cada producto.
      </p>
    </div>

    <!-- Loading envases -->
    <div
      v-if="loadingPackaging"
      class="flex items-center justify-center py-6"
    >
      <div class="text-center">
        <div class="wala-spin w-5 h-5 border-2 border-wala-system border-t-transparent rounded-full mx-auto mb-2"></div>
        <p class="text-wala-ink-secondary text-sm">Calculando envases...</p>
      </div>
    </div>

    <!-- Resumen de impacto financiero -->
    <Transition name="wala-slide">
      <div
        v-if="hasFinancialImpact"
        class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider p-4 sm:p-5 space-y-3"
      >
        <h3 class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2">
          <Reports class="w-4 h-4 text-wala-system" />
          Desglose de la venta
        </h3>

        <div class="space-y-2 tabular-nums">
          <div class="flex justify-between text-sm">
            <span class="text-wala-ink-secondary">Venta bruta (Productos):</span>
            <span class="font-semibold text-wala-ink">S/ {{ saleTotal.toFixed(2) }}</span>
          </div>

          <div
            v-if="selectedPlatform === 'whatsapp' && deliveryCost > 0"
            class="flex justify-between text-sm"
          >
            <span class="text-wala-ink-secondary">Envío / Delivery (WhatsApp):</span>
            <span :class="['font-semibold', isDeliveryFree ? 'text-wala-ink-muted line-through' : 'text-wala-system']">
              + S/ {{ deliveryCost.toFixed(2) }}
            </span>
          </div>

          <div
            v-if="selectedPlatform === 'whatsapp' && deliveryCost > 0 && isDeliveryFree"
            class="flex justify-between text-sm text-wala-primary font-medium"
          >
            <span>Descuento Delivery Gratis:</span>
            <span>- S/ {{ deliveryCost.toFixed(2) }}</span>
          </div>

          <div
            v-if="commissionAmount > 0"
            class="flex justify-between text-sm"
          >
            <span class="text-wala-ink-secondary">
              Comisión {{ platformDisplayName }} ({{ commissionPct }}%):
            </span>
            <span class="font-semibold text-wala-out">- S/ {{ commissionAmount.toFixed(2) }}</span>
          </div>

          <div
            v-if="packagingCostTotal > 0"
            class="flex justify-between text-sm"
          >
            <span class="text-wala-ink-secondary">Envases:</span>
            <span class="font-semibold text-wala-system">+ S/ {{ packagingCostTotal.toFixed(2) }}</span>
          </div>

          <div class="flex justify-between items-center pt-3 border-t border-wala-divider">
            <span class="text-sm font-medium text-wala-ink">Ingreso neto estimado:</span>
            <span class="font-display text-xl font-extrabold text-wala-in">
              S/ {{ netIncome.toFixed(2) }}
            </span>
          </div>
        </div>

        <p class="text-xs text-wala-ink-muted mt-2">
          * {{ selectedPlatform === 'whatsapp' ? (isDeliveryFree ? 'El monto registrado será el total cobrado sin delivery (venta bruta + envases). Se generará automáticamente un egreso enlazado por el costo del delivery.' : 'El monto registrado será el total cobrado (venta bruta + envases + envío). Se generará automáticamente un egreso enlazado por el costo del delivery.') : 'El monto registrado será el total cobrado (venta bruta + envases). La comisión es un dato de referencia para análisis de rentabilidad.' }}
        </p>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useTransactionStore } from '@/stores/transaction/transactionStore';
import { useBusinessStore } from '@/stores/businessStore';
import { useBusinessSettings } from '@/composables/useBusinessSettings';
import { useInventory } from '@/composables/useInventory';
import { round2 } from '@/utils/mathUtils';
import { Shop, ShoppingBag, Motorcycle, Package, Reports } from '@iconoir/vue';

const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();
const { getDeliveryPlatforms } = useBusinessSettings();
const { getProductById } = useInventory();

// State
const salesChannel = ref(transactionStore.transactionToAdd.value.salesChannel || 'LOCAL');
const selectedPlatform = ref(transactionStore.transactionToAdd.value.deliveryPlatform || null);
const customPlatformName = ref(transactionStore.transactionToAdd.value.deliveryPlatformName || '');
const commissionPct = ref(transactionStore.transactionToAdd.value.platformCommissionPct || null);
const deliveryCost = ref(transactionStore.transactionToAdd.value.deliveryCost || 0);
const isDeliveryFree = ref(transactionStore.transactionToAdd.value.isDeliveryFree || false);
const platforms = ref([]);
const packagingItems = ref([...( transactionStore.transactionToAdd.value.packagingItems || [])]);
const loadingPackaging = ref(false);

// Computed
const enabledPlatforms = computed(() => platforms.value.filter(p => p.enabled));

const packagingCostTotal = computed(() =>
  round2(packagingItems.value.reduce((sum, p) => sum + (p.subtotal || 0), 0))
);

const saleTotal = computed(() => {
  const items = transactionStore.transactionToAdd.value.items || [];
  return items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 0), 0);
});

const commissionAmount = computed(() => {
  if (selectedPlatform.value === 'whatsapp') return 0;
  if (!commissionPct.value || commissionPct.value <= 0) return 0;
  return round2(saleTotal.value * commissionPct.value / 100);
});

const platformDisplayName = computed(() => {
  if (selectedPlatform.value === 'custom') return customPlatformName.value || 'Plataforma';
  const platform = platforms.value.find(p => p.id === selectedPlatform.value);
  return platform?.name || '';
});

const netIncome = computed(() => {
  // Gross sales + envases + delivery (whatsapp) - platform commission - delivery (whatsapp)
  // Which mathematically simplifies to: saleTotal + packagingCostTotal - commissionAmount
  const isFree = isDeliveryFree.value === true;
  const deliveryAdded = (selectedPlatform.value === 'whatsapp' && !isFree) ? (deliveryCost.value || 0) : 0;
  return round2(saleTotal.value - commissionAmount.value + packagingCostTotal.value + deliveryAdded);
});

const hasFinancialImpact = computed(() => {
  return commissionAmount.value > 0 || packagingCostTotal.value > 0 || (selectedPlatform.value === 'whatsapp' && deliveryCost.value > 0);
});

// Methods
const selectChannel = (channel) => {
  salesChannel.value = channel;
};

const selectPlatform = (platform) => {
  selectedPlatform.value = platform.id;
  if (platform.id !== 'custom') {
    customPlatformName.value = platform.name;
    commissionPct.value = platform.defaultCommission;
  } else {
    customPlatformName.value = '';
    commissionPct.value = 0;
  }
  if (platform.id === 'whatsapp') {
    commissionPct.value = 0;
  } else {
    deliveryCost.value = 0;
    isDeliveryFree.value = false;
  }
  syncToStore();
};

const toggleDeliveryFree = () => {
  isDeliveryFree.value = !isDeliveryFree.value;
  syncToStore();
};

const updateCustomPlatform = () => {
  syncToStore();
};

const updateCommission = () => {
  syncToStore();
};

const updateDeliveryCost = () => {
  syncToStore();
};

const syncToStore = () => {
  const tx = transactionStore.transactionToAdd.value;
  tx.salesChannel = salesChannel.value;
  tx.deliveryPlatform = selectedPlatform.value;
  tx.deliveryPlatformName = platformDisplayName.value;
  if (selectedPlatform.value === 'whatsapp') {
    tx.platformCommissionPct = 0;
    tx.platformCommissionAmount = 0;
    tx.deliveryCost = deliveryCost.value || 0;
    tx.isDeliveryFree = isDeliveryFree.value;
  } else {
    tx.platformCommissionPct = commissionPct.value;
    tx.platformCommissionAmount = commissionAmount.value;
    tx.deliveryCost = 0;
    tx.isDeliveryFree = false;
  }
  tx.packagingItems = [...packagingItems.value];
  tx.packagingCost = packagingCostTotal.value;
};

const calculatePackaging = async () => {
  const items = transactionStore.transactionToAdd.value.items || [];
  if (items.length === 0) {
    packagingItems.value = [];
    syncToStore();
    return;
  }

  loadingPackaging.value = true;
  const allPackaging = [];

  try {
    for (const item of items) {
      // Only check existing products (not new ones)
      if (item.oldOrNewProduct === 'new') continue;

      const productId = item.uuid || item.selectedProductUuid;
      if (!productId) continue;

      const product = await getProductById(productId);
      if (!product?.deliveryConfig?.packaging) continue;

      for (const pkg of product.deliveryConfig.packaging) {
        const totalQty = round2(pkg.quantity * item.quantity);

        // Merge if same packaging product already added
        const existing = allPackaging.find(p => p.productId === pkg.productId);
        if (existing) {
          existing.quantity = round2(existing.quantity + totalQty);
          existing.subtotal = round2(existing.quantity * existing.costPerUnit);
        } else {
          allPackaging.push({
            productId: pkg.productId,
            description: pkg.description,
            quantity: totalQty,
            unit: pkg.unit || 'uni',
            costPerUnit: pkg.costPerUnit || 0,
            subtotal: round2(totalQty * (pkg.costPerUnit || 0))
          });
        }
      }
    }

    packagingItems.value = allPackaging;
    syncToStore();
  } catch (error) {
    console.error('❌ Error calculando envases:', error);
  } finally {
    loadingPackaging.value = false;
  }
};

// Watchers
watch(salesChannel, async (newChannel) => {
  if (newChannel === 'LOCAL') {
    // Clear everything
    selectedPlatform.value = null;
    customPlatformName.value = '';
    commissionPct.value = null;
    deliveryCost.value = 0;
    isDeliveryFree.value = false;
    packagingItems.value = [];
    syncToStore();
  }

  if (newChannel === 'TAKEAWAY' || newChannel === 'DELIVERY') {
    await calculatePackaging();
  }

  if (newChannel !== 'DELIVERY') {
    selectedPlatform.value = null;
    customPlatformName.value = '';
    commissionPct.value = null;
    deliveryCost.value = 0;
    isDeliveryFree.value = false;
  }

  syncToStore();
});

watch(selectedPlatform, (newPlatform) => {
  if (newPlatform === 'whatsapp') {
    commissionPct.value = 0;
  } else {
    deliveryCost.value = 0;
    isDeliveryFree.value = false;
  }
  syncToStore();
});

// Lifecycle
onMounted(async () => {
  // Load delivery platforms from business settings
  const businessId = businessStore.getBusinessId;
  if (businessId) {
    try {
      platforms.value = await getDeliveryPlatforms(businessId);
      if (!platforms.value || platforms.value.length === 0) {
        throw new Error('No delivery platforms configured');
      }
    } catch (error) {
      console.warn('⚠️ No se pudieron cargar plataformas de delivery, usando defaults');
      platforms.value = [
        { id: 'rappi', name: 'Rappi', defaultCommission: 30, enabled: true },
        { id: 'pedidosya', name: 'PedidosYa', defaultCommission: 25, enabled: true },
        { id: 'ubereats', name: 'Uber Eats', defaultCommission: 30, enabled: true },
        { id: 'glovo', name: 'Glovo', defaultCommission: 28, enabled: true },
        { id: 'whatsapp', name: 'WhatsApp Directo', defaultCommission: 0, enabled: true },
      ];
    }
  }

  // If returning to this step, restore state from store
  const tx = transactionStore.transactionToAdd.value;
  if (tx.salesChannel && tx.salesChannel !== 'LOCAL') {
    salesChannel.value = tx.salesChannel;
    selectedPlatform.value = tx.deliveryPlatform;
    customPlatformName.value = tx.deliveryPlatformName || '';
    commissionPct.value = tx.platformCommissionPct;
    deliveryCost.value = tx.deliveryCost || 0;
    isDeliveryFree.value = tx.isDeliveryFree || false;
    packagingItems.value = [...(tx.packagingItems || [])];
  }

  // Recalculate packaging if channel is set (in case items changed)
  if (salesChannel.value === 'DELIVERY' || salesChannel.value === 'TAKEAWAY') {
    await calculatePackaging();
  }
});
</script>

<style scoped>
.slide-fade-enter-active,
.slide-fade-leave-active {
  transition: all 0.3s ease;
}

.slide-fade-enter-from {
  opacity: 0;
  transform: translateY(-10px);
}

.slide-fade-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
