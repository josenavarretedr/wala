<template>
  <div class="space-y-6 wala-slide">
    <!-- Título editorial con doodle y botón de compartir -->
    <div class="text-center space-y-2">
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="72" height="62" viewBox="0 0 220 190" fill="none">
          <rect width="220" height="190" fill="#FFFFFF" />
          <path
            d="M 48 26 Q 110 22 172 28 L 168 164 L 146 152 L 128 166 L 110 152 L 92 166 L 74 152 L 52 164 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <path
            d="M 74 68 L 146 68 M 74 96 L 132 96"
            stroke="#2F6F73"
            stroke-width="6"
            stroke-linecap="round"
          />
          <path
            d="M 88 124 L 106 140 L 142 106"
            stroke="#059669"
            stroke-width="7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Resumen de Venta
      </h1>
      <p class="font-mono text-xs text-wala-ink-muted">
        {{ formatDate(transactionData.createdAt) }}
      </p>
      <!-- Botón de Compartir -->
      <div
        class="share-button-container pt-3 flex justify-end no-share-item"
      >
        <ShareButtonCloud
          v-if="targetRef"
          :targetRef="targetRef"
          :fileName="getShareFileName()"
          shareTitle="Comprobante de Venta"
          shareText="Negocio impulsado con wala.lat"
          componentType="income-details"
          variant="card"
          size="sm"
        />
      </div>
    </div>

    <!-- Recibo editorial -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- Total destacado con estado de pago y canal de venta -->
      <div
        v-if="transactionData.items && transactionData.items.length > 0"
        class="p-5 sm:p-6 text-center space-y-2.5"
      >
        <!-- Badges Row (Payment Status + SPOT + Sales Channel) -->
        <div class="flex flex-wrap items-center justify-center gap-2">
          <span
            :class="[
              'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold',
              isRefunded
                ? 'bg-wala-out-soft text-wala-out'
                : getPaymentStatus() === 'completed'
                ? 'bg-wala-in-soft text-wala-in'
                : 'bg-wala-highlight text-wala-ink',
            ]"
          >
            {{
              isRefunded
                ? "Devuelta / Anulada"
                : getPaymentStatus() === "completed"
                ? "Pagado"
                : getPaymentStatus() === "partial"
                ? "Pago Parcial"
                : "Sin Pagar"
            }}
          </span>

          <!-- Badge de Detracción SPOT -->
          <span
            v-if="transactionData.isSubjectToDetraction"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-quote text-wala-ink border border-wala-divider"
          >
            Detracción {{ transactionData.detractionRate || 1.5 }}%
          </span>

          <!-- Badge de Canal de Venta -->
          <span
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system"
          >
            <Shop v-if="transactionData.salesChannel === 'LOCAL' || !transactionData.salesChannel" class="w-3.5 h-3.5" />
            <ShoppingBag v-else-if="transactionData.salesChannel === 'TAKEAWAY'" class="w-3.5 h-3.5" />
            <Motorcycle v-else class="w-3.5 h-3.5" />
            {{
              transactionData.salesChannel === "LOCAL" || !transactionData.salesChannel
                ? "En Local"
                : transactionData.salesChannel === "TAKEAWAY"
                ? "Para Llevar"
                : `Delivery - ${transactionData.deliveryPlatformName || transactionData.deliveryPlatform || 'Plataforma'}`
            }}
          </span>
        </div>

        <div
          :class="[
            'font-display text-3xl sm:text-4xl font-extrabold tabular-nums',
            isRefunded
              ? 'line-through text-wala-out opacity-85'
              : getPaymentStatus() === 'completed'
              ? 'text-wala-in'
              : 'text-wala-ink',
          ]"
        >
          +S/ {{ getTotal().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">
          {{ isRefunded ? "Venta anulada con Nota de Devolución" : "Total de la venta" }}
        </div>
      </div>

      <!-- Banner de trazabilidad si la venta fue devuelta en un día posterior -->
      <div
        v-if="isRefunded"
        class="p-4 sm:p-5 bg-wala-out-soft/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div class="space-y-1">
          <div class="text-xs font-bold text-wala-out uppercase tracking-wider">
            Venta Anulada (Nota de Devolución)
          </div>
          <div class="text-xs text-wala-ink-secondary">
            El registro histórico de este día se mantiene intacto por cierre contable; el dinero y el inventario se revirtieron en la Nota de Devolución.
          </div>
          <div v-if="transactionData.refundReason" class="text-xs text-wala-out font-medium mt-1">
            Motivo: {{ transactionData.refundReason }}
          </div>
        </div>
        <router-link
          v-if="transactionData.refundTransactionId"
          :to="{
            name: 'DetailsRecords',
            params: { registerId: transactionData.refundTransactionId },
          }"
          class="inline-flex items-center justify-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-wala-surface text-wala-out border border-wala-out/30 hover:bg-wala-out-soft transition-colors shrink-0 no-share-item wala-focus"
        >
          Ver Nota de Devolución
        </router-link>
      </div>

      <!-- Información de medio de pago, cliente y delivery (Filas limpias) -->
      <div
        v-if="transactionData.items && transactionData.items.length > 0"
        class="divide-y divide-wala-divider"
      >
        <div
          v-if="transactionData.account"
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2">
            <component
              :is="getAccountIcon"
              :class="[
                'w-4 h-4',
                transactionData.account === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            Medio de pago
          </span>
          <span class="font-semibold text-wala-ink">{{ getAccountLabel }}</span>
        </div>

        <div
          v-if="transactionData.clientId && transactionData.clientId !== 'anonymous-client'"
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm gap-4"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2 shrink-0">
            <User class="w-4 h-4 text-wala-ink-muted" />
            Cliente
          </span>
          <span class="font-semibold text-wala-ink truncate">
            {{ transactionData.clientName || "Sin nombre" }}
          </span>
        </div>

        <div
          v-if="transactionData.salesChannel === 'DELIVERY' && transactionData.deliveryAddress"
          class="px-4 sm:px-5 py-3 space-y-1"
        >
          <div class="text-xs text-wala-ink-muted font-medium flex items-center gap-1.5">
            <MapPin class="w-3.5 h-3.5 text-wala-system" />
            Dirección de Entrega
          </div>
          <div class="text-sm font-semibold text-wala-ink leading-relaxed">
            {{ transactionData.deliveryAddress }}
          </div>
        </div>
      </div>

      <!-- Lista de productos -->
      <div
        v-if="transactionData.items && transactionData.items.length > 0"
        class="p-4 sm:p-5"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-3 flex items-center gap-2"
        >
          <Package class="w-4 h-4 text-wala-system" />
          Productos
        </h3>

        <div class="divide-y divide-wala-divider">
          <div
            v-for="item in transactionData.items"
            :key="item.uuid"
            class="py-3 first:pt-0 last:pb-0"
          >
            <div class="flex justify-between items-start gap-3">
              <div class="flex-1 min-w-0">
                <div class="font-semibold text-sm text-wala-ink truncate mb-0.5">
                  {{ item.description.trim().toUpperCase() }}
                </div>
                <div v-if="item.variantLabel" class="mb-1">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider"
                  >
                    {{ item.variantLabel }}
                  </span>
                </div>
                <div class="text-xs text-wala-ink-secondary flex flex-wrap items-center gap-1.5 tabular-nums">
                  <span>
                    {{ item.quantity }} {{ item.presentationName || item.unit || "uni" }} × S/
                    {{ item.price.toFixed(2) }}
                  </span>
                  <span
                    v-if="item.discount && item.discount.amountPerUnit > 0"
                    class="text-xs bg-wala-in-soft text-wala-in px-2 py-0.5 rounded-full font-medium"
                  >
                    -{{ item.discount.discountPct }}% (era S/ {{ Number(item.listPrice || item.price).toFixed(2) }})
                  </span>
                </div>
              </div>
              <div class="text-right tabular-nums shrink-0">
                <div class="font-bold text-sm text-wala-ink">
                  S/ {{ (item.quantity * item.price).toFixed(2) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Resumen final y Desglose Financiero -->
        <div class="mt-4 pt-3.5 border-t border-wala-divider space-y-2.5 tabular-nums">
          <!-- Si no hay costos extra ni detracción -->
          <template v-if="!transactionData.packagingCost && !transactionData.platformCommissionAmount && !transactionData.deliveryCost && !transactionData.isSubjectToDetraction">
            <div
              v-if="transactionData.discountTotal > 0"
              class="flex justify-between items-center text-xs text-wala-in font-semibold pb-1"
            >
              <span>Descuento total aplicado:</span>
              <span>- S/ {{ Number(transactionData.discountTotal).toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center">
              <div class="text-xs text-wala-ink-muted font-medium">
                {{ transactionData.items.length }}
                producto{{ transactionData.items.length !== 1 ? "s" : "" }}
              </div>
              <div class="font-display text-xl font-extrabold text-wala-in">
                S/ {{ getTotal().toFixed(2) }}
              </div>
            </div>
          </template>
          
          <!-- Si hay envases, comisión, delivery o detracción -->
          <template v-else>
            <div class="space-y-2 text-sm text-wala-ink-secondary">
              <div class="flex justify-between items-center">
                <span>Subtotal Productos ({{ transactionData.items.length }} und)</span>
                <span class="font-medium text-wala-ink">S/ {{ getItemsSubtotal().toFixed(2) }}</span>
              </div>
              
              <div v-if="getPackagingCost() > 0" class="flex justify-between items-center">
                <span>Costo de Envases</span>
                <span class="font-medium text-wala-system">+ S/ {{ getPackagingCost().toFixed(2) }}</span>
              </div>
              
              <div v-if="getDeliveryCost() > 0" class="flex justify-between items-center">
                <span>Costo de Envío (WhatsApp Directo)</span>
                <span :class="['font-medium', transactionData.isDeliveryFree ? 'text-wala-ink-muted line-through' : 'text-wala-system']">
                  + S/ {{ getDeliveryCost().toFixed(2) }}
                </span>
              </div>

              <!-- Delivery Gratis (Descuento) -->
              <div
                v-if="getDeliveryCost() > 0 && transactionData.isDeliveryFree"
                class="flex justify-between items-center text-wala-primary font-medium"
              >
                <span>Descuento Delivery Gratis</span>
                <span>- S/ {{ getDeliveryCost().toFixed(2) }}</span>
              </div>
              
              <div class="border-t border-dashed border-wala-divider my-2 pt-2 flex justify-between items-center text-base font-semibold text-wala-ink">
                <span>Total Bruto Facturado</span>
                <span>S/ {{ getTotal().toFixed(2) }}</span>
              </div>

              <div v-if="getPlatformCommission() > 0" class="flex justify-between items-center">
                <span>
                  Comisión de {{ transactionData.deliveryPlatformName || 'Plataforma' }}
                  <span class="text-xs text-wala-ink-muted" v-if="transactionData.platformCommissionPct">({{ transactionData.platformCommissionPct }}%)</span>
                </span>
                <span class="font-medium text-wala-out">- S/ {{ getPlatformCommission().toFixed(2) }}</span>
              </div>

              <!-- Detracción SPOT SUNAT -->
              <div v-if="transactionData.isSubjectToDetraction" class="flex justify-between items-center">
                <span>
                  Detracción SPOT ({{ transactionData.detractionRate || 1.5 }}%)
                  <span class="text-xs text-wala-ink-muted">→ Cuenta Detracciones</span>
                </span>
                <span class="font-medium text-wala-ink">- S/ {{ (transactionData.detractionAmount || 0).toFixed(2) }}</span>
              </div>

              <div class="border-t border-wala-divider pt-2.5 mt-2 flex justify-between items-center">
                <div class="font-bold text-wala-ink flex flex-col">
                  <span class="text-sm">Ingreso Neto Efectivo en Cuenta</span>
                  <span class="text-xs text-wala-ink-muted font-normal">Monto neto depositado en {{ getAccountLabel }}</span>
                </div>
                <div class="font-display text-xl font-extrabold text-wala-in">
                  S/ {{ getNetIncome().toFixed(2) }}
                </div>
              </div>
            </div>
          </template>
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
          Agrega productos para ver el resumen
        </p>
      </div>

      <!-- Información de pago parcial o historial -->
      <div
        v-if="
          transactionData.items &&
          transactionData.items.length > 0 &&
          transactionData.payments &&
          transactionData.payments.length > 0 &&
          isOnePayment === false
        "
        class="p-4 sm:p-5 bg-wala-quote/50 space-y-4"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
        >
          <TaskList class="w-4 h-4 text-wala-system" />
          Historial de Pagos
        </h3>
        <!-- Resumen de pagos (solo si no está completado) -->
        <div
          v-if="getPaymentStatus() !== 'completed'"
          class="space-y-2 text-sm pb-3 border-b border-wala-divider tabular-nums"
        >
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Pagado:</span>
            <span class="font-semibold text-wala-in">
              S/ {{ getTotalPaid().toFixed(2) }}
            </span>
          </div>
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Saldo pendiente:</span>
            <span class="font-semibold text-wala-out">
              S/ {{ getBalance().toFixed(2) }}
            </span>
          </div>
        </div>

        <!-- Historial de pagos -->
        <div>
          <h4 class="text-xs font-semibold text-wala-ink-secondary mb-2">Registros</h4>
          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <div
              v-for="(payment, index) in transactionData.payments"
              :key="index"
              class="p-3"
            >
              <div class="flex justify-between items-center text-xs mb-1 tabular-nums">
                <div class="flex items-center gap-2">
                  <span class="text-wala-ink-secondary font-medium">
                    {{ isInitialPayment(payment, transactionData) ? "Pago Inicial" : `Abono #${index + (transactionData.payments.some(p => isInitialPayment(p, transactionData)) ? 0 : 1)}` }}
                  </span>
                  <span
                    :class="[
                      'px-2 py-0.5 rounded-full text-xs font-semibold',
                      (payment.account || payment.method) === 'cash'
                        ? 'bg-wala-in-soft text-wala-in'
                        : 'bg-wala-system-soft text-wala-system',
                    ]"
                  >
                    {{ (payment.account || payment.method) === "cash" ? "Efectivo" : "Yape / Plin" }}
                  </span>
                </div>
                <span class="font-semibold text-wala-ink">
                  S/ {{ payment.amount.toFixed(2) }}
                </span>
              </div>
              <!-- Fecha del pago -->
              <div
                v-if="getPaymentDate(payment, index)"
                class="flex items-center gap-1.5 text-xs text-wala-ink-muted"
              >
                <Clock class="w-3.5 h-3.5 shrink-0" />
                <span class="truncate">{{
                  getPaymentDate(payment, index)
                }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import ShareButton from "@/components/ShareButton.vue";
import ShareButtonCloud from "@/components/ShareButtonCloud.vue";
import { isInitialPayment } from "@/utils/paymentCalculator";
import { TaskList, Package, User, Coins, SmartphoneDevice, MapPin, Shop, ShoppingBag, Motorcycle, Clock } from "@iconoir/vue";

const props = defineProps({
  transactionData: {
    type: Object,
    required: true,
  },
  targetRef: {
    type: Object,
    default: null,
  },
});

const getTotal = () => {
  if (
    props.transactionData.amount !== undefined &&
    props.transactionData.amount !== null &&
    props.transactionData.amount > 0
  ) {
    return props.transactionData.amount;
  }
  if (
    !props.transactionData.items ||
    !Array.isArray(props.transactionData.items)
  ) {
    return 0;
  }
  const itemsTotal = props.transactionData.items.reduce((sum, item) => {
    return sum + (item.price || 0) * (item.quantity || 0);
  }, 0);
  const packagingCost = props.transactionData.packagingCost || 0;
  const isFree = props.transactionData.isDeliveryFree === true;
  const deliveryCost =
    props.transactionData.salesChannel === "DELIVERY" &&
    props.transactionData.deliveryPlatform === "whatsapp" &&
    !isFree
      ? props.transactionData.deliveryCost || 0
      : 0;
  return itemsTotal + packagingCost + deliveryCost;
};

const getItemsSubtotal = () => {
  if (
    !props.transactionData.items ||
    !Array.isArray(props.transactionData.items)
  ) {
    return 0;
  }
  return props.transactionData.items.reduce((sum, item) => {
    return sum + (item.price || 0) * (item.quantity || 0);
  }, 0);
};

const getPackagingCost = () => {
  return props.transactionData.packagingCost || 0;
};

const getPlatformCommission = () => {
  return props.transactionData.platformCommissionAmount || 0;
};

const getDeliveryCost = () => {
  return props.transactionData.deliveryCost || 0;
};

const getNetIncome = () => {
  const detraction = props.transactionData.isSubjectToDetraction ? (props.transactionData.detractionAmount || 0) : 0;
  return getTotal() - getPlatformCommission() - detraction;
};

const getTypeLabel = computed(() => {
  const type = props.transactionData.type;
  const labels = {
    income: "Ingreso",
    expense: "Egreso",
    change: "Cambio",
  };
  return labels[type] || "Transacción";
});

const getAccountLabel = computed(() => {
  const account = props.transactionData.account;
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || "Cuenta";
});

const getAccountIcon = computed(() => {
  const account = props.transactionData.account;
  return account === "cash" ? Coins : SmartphoneDevice;
});

const getPaymentStatus = () => {
  if (props.transactionData.status === "refunded" || props.transactionData.paymentStatus === "refunded") {
    return "refunded";
  }
  return props.transactionData.paymentStatus || "completed";
};

const isRefunded = computed(() => {
  return (
    props.transactionData.status === "refunded" ||
    props.transactionData.paymentStatus === "refunded"
  );
});

const getTotalPaid = () => {
  return props.transactionData.totalPaid || 0;
};

const isOnePayment = computed(() => {
  return (
    props.transactionData.payments &&
    props.transactionData.payments.length === 1 &&
    props.transactionData.payments[0].amount === getTotal()
  );
});

const getBalance = () => {
  return props.transactionData.balance || 0;
};

const getShareFileName = () => {
  const date = formatDate(props.transactionData.createdAt);
  return `venta-${date.replace(/\s/g, "-").toLowerCase()}.png`;
};

const getPaymentDate = (payment, index) => {
  console.log(`🔍 Payment ${index}:`, {
    hasDate: !!payment.date,
    date: payment.date,
    isFirstPayment: index === 0,
    hasCreatedAt: !!props.transactionData.createdAt,
    createdAt: props.transactionData.createdAt,
  });

  // Si el pago tiene fecha, usarla
  if (payment.date) {
    const formatted = formatDate(payment.date);
    console.log(`✅ Payment ${index} formatted:`, formatted);
    return formatted;
  }

  // Si es el primer pago y no tiene fecha, usar createdAt de la transacción
  if (index === 0 && props.transactionData.createdAt) {
    const formatted = formatDate(props.transactionData.createdAt);
    console.log(`✅ Payment ${index} usando createdAt:`, formatted);
    return formatted;
  }

  console.log(`❌ Payment ${index} sin fecha`);
  return "";
};

const formatDate = (date) => {
  if (!date) return "";

  console.log("🔍 formatDate input:", date, typeof date);

  // Convertir Timestamp de Firebase a Date si es necesario
  let dateObj = date;

  // Caso 1: Tiene método toDate (Timestamp normal)
  if (date.toDate && typeof date.toDate === "function") {
    dateObj = date.toDate();
  }
  // Caso 2: Tiene seconds (Timestamp serializado o Proxy)
  else if (date.seconds !== undefined) {
    dateObj = new Date(date.seconds * 1000);
  }
  // Caso 3: Ya es Date
  else if (date instanceof Date) {
    dateObj = date;
  }
  // Caso 4: String o número
  else {
    dateObj = new Date(date);
  }

  console.log("📅 dateObj:", dateObj);

  // Validar que sea una fecha válida
  if (isNaN(dateObj.getTime())) {
    console.log("❌ Invalid date");
    return "";
  }

  const formatted = new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dateObj);

  console.log("✅ Formatted:", formatted);

  return formatted;
};
</script>
