<template>
  <div class="space-y-6 wala-slide" data-step-quote-preview ref="quotePreviewRef">
    <!-- Título editorial con doodle -->
    <div class="text-center space-y-2">
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="72" height="62" viewBox="0 0 220 190" fill="none">
          <rect width="220" height="190" fill="#FFFFFF" />
          <path
            d="M 46 30 Q 110 24 174 30 L 170 160 Q 110 166 44 160 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <path
            d="M 70 68 L 148 68 M 70 98 L 132 98"
            stroke="#2F6F73"
            stroke-width="6"
            stroke-linecap="round"
          />
          <circle
            cx="144"
            cy="132"
            r="16"
            fill="#FBECC8"
            stroke="#111827"
            stroke-width="5"
          />
        </svg>
      </div>
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Resumen de Cotización
      </h1>
      <p class="text-xs text-wala-system font-semibold">
        Esta es una cotización, NO una venta confirmada
      </p>
      <p class="font-mono text-xs text-wala-ink-muted">
        {{ formatDate(new Date()) }}
      </p>
    </div>

    <!-- Preview de la cotización -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- Total destacado con badge de cotización -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
        class="p-5 sm:p-6 text-center space-y-2"
      >
        <div>
          <span
            class="px-3 py-1 bg-wala-system-soft text-wala-system border border-wala-system/25 rounded-full text-xs font-semibold"
          >
            COTIZACIÓN
          </span>
        </div>
        <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-ink tabular-nums">
          S/ {{ getTotal().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">Valor estimado de la cotización</div>
      </div>

      <!-- Selector de días de expiración -->
      <div class="p-4 sm:p-5 bg-wala-quote/50">
        <label class="block text-sm font-semibold text-wala-ink mb-2">
          <span class="flex items-center gap-2">
            <Calendar class="w-4 h-4 text-wala-system" />
            Validez de la cotización
          </span>
        </label>
        <select
          v-model="expirationDays"
          class="w-full px-3.5 py-2.5 border border-wala-divider rounded-xl focus:border-wala-primary wala-focus bg-wala-surface text-wala-ink text-sm font-medium transition-colors"
        >
          <option :value="7">7 días (1 semana)</option>
          <option :value="15">15 días (2 semanas)</option>
          <option :value="30">30 días (1 mes)</option>
          <option :value="60">60 días (2 meses)</option>
          <option :value="90">90 días (3 meses)</option>
        </select>
        <p class="text-xs text-wala-ink-muted mt-2">
          Vence el:
          <span class="font-semibold text-wala-system">{{
            formatExpirationDate(expirationDays)
          }}</span>
        </p>
      </div>

      <!-- Información del cliente (si existe) -->
      <div
        v-if="transactionStore.transactionToAdd.value.client"
        class="p-4 sm:p-5"
      >
        <div class="flex items-center gap-3">
          <div
            class="w-10 h-10 bg-wala-system rounded-full flex items-center justify-center text-white font-display font-bold shrink-0"
          >
            {{ getClientInitials() }}
          </div>
          <div>
            <p class="text-xs text-wala-ink-muted">Cliente</p>
            <p class="font-semibold text-sm text-wala-ink">
              {{ transactionStore.transactionToAdd.value.client.name }}
            </p>
          </div>
        </div>
      </div>

      <!-- Lista de productos -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
        class="p-4 sm:p-5"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-3 flex items-center gap-2"
        >
          <Package class="w-4 h-4 text-wala-system" />
          Productos cotizados
        </h3>

        <div class="divide-y divide-wala-divider">
          <div
            v-for="(item, index) in transactionStore.transactionToAdd.value
              .items"
            :key="index"
            class="flex justify-between text-sm py-2.5 first:pt-0 last:pb-0"
          >
            <div class="flex-1 pr-3">
              <p class="font-semibold text-wala-ink">
                {{ item.name || item.description || "Producto sin nombre" }}
              </p>
              <p class="text-xs text-wala-ink-muted tabular-nums">
                {{ item.quantity }} {{ item.unit }} × S/
                {{ item.price.toFixed(2) }}
              </p>
            </div>
            <div class="text-right tabular-nums shrink-0">
              <p class="font-semibold text-wala-ink">
                S/ {{ (item.price * item.quantity).toFixed(2) }}
              </p>
            </div>
          </div>
        </div>

        <!-- Resumen final -->
        <div class="mt-4 pt-3.5 border-t border-wala-divider tabular-nums">
          <div class="flex justify-between items-center">
            <span class="font-semibold text-wala-ink">Total Cotización</span>
            <span class="font-display text-xl font-extrabold text-wala-system">S/ {{ getTotal().toFixed(2) }}</span>
          </div>
          <p class="text-xs text-wala-ink-muted text-right mt-1">
            {{ transactionStore.transactionToAdd.value.items.length }}
            {{
              transactionStore.transactionToAdd.value.items.length === 1
                ? "producto"
                : "productos"
            }}
          </p>
        </div>
      </div>

      <!-- Estado vacío -->
      <div v-else class="p-8 text-center">
        <div
          class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mx-auto mb-3"
        >
          <Package class="w-5 h-5 text-wala-ink-muted" />
        </div>
        <h3 class="font-semibold text-sm text-wala-ink-secondary mb-1">No hay productos</h3>
        <p class="text-xs text-wala-ink-muted">
          Agrega productos para generar la cotización
        </p>
      </div>
    </div>

    <!-- Nota informativa -->
    <div
      v-if="transactionStore.transactionToAdd.value.items.length > 0"
      class="bg-wala-quote rounded-xl p-4 border border-wala-divider"
    >
      <div class="flex items-start gap-3">
        <InfoCircle class="w-5 h-5 text-wala-system shrink-0 mt-0.5" />
        <div>
          <p class="text-sm font-semibold text-wala-ink mb-1">
            Importante sobre las cotizaciones
          </p>
          <ul class="text-xs text-wala-ink-secondary space-y-1">
            <li>• Esta cotización NO afectará tu inventario ni cuentas</li>
            <li>
              • Podrás convertirla en venta desde el panel de Cotizaciones
            </li>
            <li>• El cliente recibirá esta información al compartirla</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from "vue";
import { Package, Calendar, InfoCircle } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useBusinessStore } from "@/stores/businessStore";
import ShareButtonCloud from "@/components/ShareButtonCloud.vue";

const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();

const expirationDays = ref(15); // Valor por defecto: 15 días
const businessId = ref(null);
const quotePreviewRef = ref(null);

onMounted(() => {
  businessId.value = businessStore.currentBusinessId;

  // Guardar expirationDays inicial en transactionStore
  transactionStore.transactionToAdd.value.expirationDays = expirationDays.value;
});

// Watch para actualizar transactionStore cuando cambie expirationDays
watch(expirationDays, (newValue) => {
  transactionStore.transactionToAdd.value.expirationDays = newValue;
  console.log("📅 Días de expiración actualizados:", newValue);
});

const getTotal = () => {
  return transactionStore.transactionToAdd.value.items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);
};

const getClientInitials = () => {
  const client = transactionStore.transactionToAdd.value.client;
  if (!client || !client.name) return "?";

  const names = client.name.split(" ");
  if (names.length >= 2) {
    return (names[0][0] + names[1][0]).toUpperCase();
  }
  return client.name.substring(0, 2).toUpperCase();
};

const formatDate = (date) => {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const formatExpirationDate = (days) => {
  const expirationDate = new Date();
  expirationDate.setDate(expirationDate.getDate() + days);

  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(expirationDate);
};

// Exponer expirationDays para que NavigationBtnBARB pueda acceder a él
defineExpose({
  expirationDays,
});
</script>

<style scoped>
/* Prevent zoom on iOS */
@media screen and (max-width: 480px) {
  input,
  select,
  textarea {
    font-size: 16px;
  }
}

/* Animación suave para el dropdown */
select {
  transition: all 0.2s ease;
}

select:focus {
  transform: scale(1.01);
}
</style>
