<template>
  <div class="space-y-6 wala-slide" data-step-order-preview>
    <!-- Título editorial con doodle -->
    <div class="text-center space-y-2">
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="72" height="62" viewBox="0 0 220 190" fill="none">
          <rect width="220" height="190" fill="#FFFFFF" />
          <path
            d="M 46 34 Q 110 28 174 34 L 170 160 Q 110 166 44 160 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <path
            d="M 84 22 L 136 22 L 136 42 L 84 42 Z"
            fill="#FFF2EE"
            stroke="#E35336"
            stroke-width="5"
          />
          <path
            d="M 70 78 L 150 78 M 70 108 L 136 108"
            stroke="#2F6F73"
            stroke-width="6"
            stroke-linecap="round"
          />
        </svg>
      </div>
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Resumen del Pedido
      </h1>
      <p class="text-xs text-wala-primary font-semibold">
        Este pedido se registrará como pendiente de cobro
      </p>
      <p class="font-mono text-xs text-wala-ink-muted">
        {{ formatDate(new Date()) }}
      </p>
    </div>

    <!-- Preview del Pedido -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider max-w-xl mx-auto"
    >
      <!-- Total destacado con badge de pedido -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
        class="p-5 sm:p-6 text-center space-y-2"
      >
        <div>
          <span
            class="px-3 py-1 bg-wala-primary-soft text-wala-primary border border-wala-primary/25 rounded-full text-xs font-semibold tracking-wide"
          >
            PEDIDO
          </span>
        </div>
        <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-ink tabular-nums">
          S/ {{ getTotal().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">Valor total del pedido a cobrar</div>
      </div>

      <!-- Información del cliente y canal de venta -->
      <div class="p-4 sm:p-5 bg-wala-quote/40 space-y-4">
        <!-- Cliente -->
        <div class="flex items-center gap-3">
          <div
            class="w-10 h-10 bg-wala-primary rounded-full flex items-center justify-center text-white font-display font-bold text-sm shrink-0"
          >
            {{ getClientInitials() }}
          </div>
          <div>
            <p class="text-xs text-wala-ink-muted font-medium">Cliente</p>
            <p class="font-semibold text-wala-ink text-sm">
              {{ transactionStore.transactionToAdd.value.clientName || 'Cliente Anónimo' }}
            </p>
          </div>
        </div>

        <!-- Canal de venta y Delivery -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-wala-divider">
          <div>
            <p class="text-xs text-wala-ink-muted font-medium">Canal de Venta</p>
            <span
              class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mt-1 bg-wala-system-soft text-wala-system"
            >
              {{ getSalesChannelLabel(transactionStore.transactionToAdd.value.salesChannel) }}
            </span>
          </div>
          <div v-if="transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY'">
            <p class="text-xs text-wala-ink-muted font-medium flex items-center gap-1">
              <MapPin class="w-3.5 h-3.5 text-wala-primary" />
              Dirección de Envío
            </p>
            <p class="text-xs font-semibold text-wala-ink mt-1 truncate max-w-[200px]" :title="transactionStore.transactionToAdd.value.deliveryAddress">
              {{ transactionStore.transactionToAdd.value.deliveryAddress || 'No especificada' }}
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
          Detalle de Productos
        </h3>

        <div class="divide-y divide-wala-divider max-h-60 overflow-y-auto pr-1">
          <div
            v-for="(item, index) in transactionStore.transactionToAdd.value.items"
            :key="index"
            class="flex justify-between text-sm py-2.5 first:pt-0 last:pb-0"
          >
            <div class="flex-1 pr-4">
              <p class="font-semibold text-wala-ink text-xs sm:text-sm">
                {{ item.name || item.description || "Producto sin nombre" }}
              </p>
              <p class="text-xs text-wala-ink-muted font-medium mt-0.5 tabular-nums">
                {{ item.quantity }} {{ item.unit || 'uni' }} × S/ {{ item.price.toFixed(2) }}
              </p>
            </div>
            <div class="text-right shrink-0 tabular-nums">
              <p class="font-bold text-wala-ink text-xs sm:text-sm">
                S/ {{ (item.price * item.quantity).toFixed(2) }}
              </p>
            </div>
          </div>
        </div>

        <!-- Resumen final -->
        <div class="mt-4 pt-3.5 border-t border-wala-divider tabular-nums">
          <div class="flex justify-between items-center">
            <span class="font-semibold text-wala-ink">Total Pedido</span>
            <span class="font-display text-xl font-extrabold text-wala-primary">S/ {{ getTotal().toFixed(2) }}</span>
          </div>
          <p class="text-xs text-wala-ink-muted text-right mt-1 font-medium">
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
          Agrega productos para generar el pedido
        </p>
      </div>
    </div>

    <!-- Nota informativa -->
    <div
      v-if="transactionStore.transactionToAdd.value.items.length > 0"
      class="bg-wala-quote rounded-xl p-4 border border-wala-divider max-w-xl mx-auto"
    >
      <div class="flex items-start gap-3">
        <InfoCircle class="w-5 h-5 text-wala-primary shrink-0 mt-0.5" />
        <div>
          <p class="text-xs sm:text-sm font-bold text-wala-ink mb-1">
            Información importante sobre los pedidos
          </p>
          <ul class="text-xs text-wala-ink-secondary space-y-1">
            <li>• Este pedido NO afectará tu inventario ni cuentas hasta que sea cobrado.</li>
            <li>• Se registrará en la pestaña de Órdenes como 'Nuevo' para que puedas hacer seguimiento.</li>
            <li>• Podrás cobrar este pedido directamente arrastrándolo a la columna 'Finalizado' en el Kanban.</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Package, ClipboardCheck, MapPin, InfoCircle } from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";

const transactionStore = useTransactionStore();

const getTotal = () => {
  return transactionStore.transactionToAdd.value.items.reduce((sum, item) => {
    return sum + item.price * item.quantity;
  }, 0);
};

const getClientInitials = () => {
  const name = transactionStore.transactionToAdd.value.clientName;
  if (!name || name === "Cliente Anónimo") return "CA";

  const names = name.split(" ");
  if (names.length >= 2) {
    return (names[0][0] + names[1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
};

const getSalesChannelLabel = (channel) => {
  const channels = {
    LOCAL: "Local / Consumo en mesa",
    TAKEAWAY: "Para llevar",
    DELIVERY: "Envío a domicilio (Delivery)"
  };
  return channels[channel] || channel || "Local";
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
</script>

<style scoped>
/* Evitar zoom en iOS */
@media screen and (max-width: 480px) {
  select {
    font-size: 16px;
  }
}
</style>
