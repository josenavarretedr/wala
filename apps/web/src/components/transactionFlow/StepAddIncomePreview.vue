<template>
  <div class="space-y-6 wala-slide">
    <!-- Título editorial con doodle -->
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
        {{ formatDate(new Date()) }}
      </p>
    </div>

    <!-- Recibo editorial con divide-y -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- 1. Hero Total + Pills de estado, SPOT y canal -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
        class="p-5 sm:p-6 text-center space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-center gap-2">
          <span
            :class="[
              'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold',
              getPaymentStatus() === 'completed'
                ? 'bg-wala-in-soft text-wala-in'
                : 'bg-wala-highlight text-wala-ink',
            ]"
          >
            <WarningCircle v-if="getPaymentStatus() !== 'completed'" class="w-3.5 h-3.5 text-wala-primary" />
            {{
              getPaymentStatus() === 'completed'
                ? 'Pagado'
                : getPaymentStatus() === 'pending'
                ? 'Crédito Total'
                : 'Pago Parcial'
            }}
          </span>

          <span
            v-if="transactionStore.transactionToAdd.value.isSubjectToDetraction"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-quote text-wala-ink border border-wala-divider"
          >
            Detracción {{ transactionStore.transactionToAdd.value.detractionRate || 1.5 }}%
          </span>

          <span
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system"
          >
            <Shop v-if="transactionStore.transactionToAdd.value.salesChannel === 'LOCAL' || !transactionStore.transactionToAdd.value.salesChannel" class="w-3.5 h-3.5" />
            <ShoppingBag v-else-if="transactionStore.transactionToAdd.value.salesChannel === 'TAKEAWAY'" class="w-3.5 h-3.5" />
            <Motorcycle v-else class="w-3.5 h-3.5" />
            {{
              transactionStore.transactionToAdd.value.salesChannel === 'LOCAL' || !transactionStore.transactionToAdd.value.salesChannel
                ? 'En Local'
                : transactionStore.transactionToAdd.value.salesChannel === 'TAKEAWAY'
                ? 'Para Llevar'
                : `Delivery - ${transactionStore.transactionToAdd.value.deliveryPlatformName || transactionStore.transactionToAdd.value.deliveryPlatform || 'Plataforma'}`
            }}
          </span>
        </div>

        <div
          :class="[
            'font-display text-3xl sm:text-4xl font-extrabold tabular-nums',
            getPaymentStatus() === 'completed' ? 'text-wala-in' : 'text-wala-ink',
          ]"
        >
          +S/ {{ getTotal().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">
          Total de la venta
        </div>
      </div>

      <!-- 2. Metadatos clave en filas limpias -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
        class="divide-y divide-wala-divider"
      >
        <div class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm">
          <span class="text-wala-ink-secondary flex items-center gap-2">
            <component
              :is="getAccountIcon"
              :class="[
                'w-4 h-4',
                transactionStore.transactionToAdd.value.account === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            Medio de pago
          </span>
          <span class="font-semibold text-wala-ink">{{ getAccountLabel }}</span>
        </div>

        <div
          v-if="
            transactionStore.transactionToAdd.value.clientId &&
            transactionStore.transactionToAdd.value.clientId !==
              'anonymous-client'
          "
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm gap-4"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2 shrink-0">
            <User class="w-4 h-4 text-wala-ink-muted" />
            Cliente
          </span>
          <span class="font-semibold text-wala-ink truncate">
            {{
              transactionStore.transactionToAdd.value.clientName ||
              "Sin nombre"
            }}
          </span>
        </div>

        <div
          v-if="
            transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY' &&
            transactionStore.transactionToAdd.value.deliveryAddress
          "
          class="px-4 sm:px-5 py-3 space-y-1"
        >
          <div class="text-xs text-wala-ink-muted font-medium flex items-center gap-1.5">
            <MapPin class="w-3.5 h-3.5 text-wala-system" />
            Dirección de Entrega
          </div>
          <div class="text-sm font-semibold text-wala-ink leading-relaxed">
            {{ transactionStore.transactionToAdd.value.deliveryAddress }}
          </div>
        </div>
      </div>

      <!-- 3. BLOQUE PRIORITARIO: Productos y desglose financiero -->
      <div
        v-if="transactionStore.transactionToAdd.value.items.length > 0"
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
            v-for="item in transactionStore.transactionToAdd.value.items"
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
          <template v-if="!hasFinancialExtras">
            <div
              v-if="transactionStore.transactionToAdd.value.discountTotal > 0"
              class="flex justify-between items-center text-xs text-wala-in font-semibold pb-1"
            >
              <span>Descuento total aplicado:</span>
              <span>- S/ {{ Number(transactionStore.transactionToAdd.value.discountTotal).toFixed(2) }}</span>
            </div>
            <div class="flex justify-between items-center">
              <div class="text-xs text-wala-ink-muted font-medium">
                {{ transactionStore.transactionToAdd.value.items.length }}
                producto{{
                  transactionStore.transactionToAdd.value.items.length !== 1
                    ? "s"
                    : ""
                }}
              </div>
              <div class="font-display text-xl font-extrabold text-wala-in">
                S/ {{ getTotal().toFixed(2) }}
              </div>
            </div>
          </template>

          <template v-else>
            <div class="space-y-2 text-sm text-wala-ink-secondary">
              <div class="flex justify-between items-center">
                <span>Subtotal Productos ({{ transactionStore.transactionToAdd.value.items.length }} und)</span>
                <span class="font-medium text-wala-ink">S/ {{ getItemsSubtotal().toFixed(2) }}</span>
              </div>

              <div v-if="(transactionStore.transactionToAdd.value.packagingCost || 0) > 0" class="flex justify-between items-center">
                <span>Costo de Envases</span>
                <span class="font-medium text-wala-system">+ S/ {{ transactionStore.transactionToAdd.value.packagingCost.toFixed(2) }}</span>
              </div>

              <div
                v-if="transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY' && transactionStore.transactionToAdd.value.deliveryPlatform === 'whatsapp' && (transactionStore.transactionToAdd.value.deliveryCost || 0) > 0"
                class="flex justify-between items-center"
              >
                <span>Costo de Envío (WhatsApp Directo)</span>
                <span :class="['font-medium', transactionStore.transactionToAdd.value.isDeliveryFree ? 'text-wala-ink-muted line-through' : 'text-wala-system']">
                  + S/ {{ transactionStore.transactionToAdd.value.deliveryCost.toFixed(2) }}
                </span>
              </div>

              <div
                v-if="transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY' && transactionStore.transactionToAdd.value.deliveryPlatform === 'whatsapp' && (transactionStore.transactionToAdd.value.deliveryCost || 0) > 0 && transactionStore.transactionToAdd.value.isDeliveryFree"
                class="flex justify-between items-center text-wala-primary font-medium"
              >
                <span>Descuento Delivery Gratis</span>
                <span>- S/ {{ transactionStore.transactionToAdd.value.deliveryCost.toFixed(2) }}</span>
              </div>

              <div class="border-t border-dashed border-wala-divider my-2 pt-2 flex justify-between items-center text-base font-semibold text-wala-ink">
                <span>Total Bruto Facturado</span>
                <span>S/ {{ getTotal().toFixed(2) }}</span>
              </div>

              <div v-if="(transactionStore.transactionToAdd.value.platformCommissionAmount || 0) > 0" class="flex justify-between items-center">
                <span>
                  Comisión de {{ transactionStore.transactionToAdd.value.deliveryPlatformName || 'Plataforma' }}
                  <span class="text-xs text-wala-ink-muted" v-if="transactionStore.transactionToAdd.value.platformCommissionPct">({{ transactionStore.transactionToAdd.value.platformCommissionPct }}%)</span>
                </span>
                <span class="font-medium text-wala-out">- S/ {{ transactionStore.transactionToAdd.value.platformCommissionAmount.toFixed(2) }}</span>
              </div>

              <div v-if="transactionStore.transactionToAdd.value.isSubjectToDetraction" class="flex justify-between items-center">
                <span>
                  Detracción SPOT ({{ transactionStore.transactionToAdd.value.detractionRate || 1.5 }}%)
                  <span class="text-xs text-wala-ink-muted">→ Cuenta Detracciones</span>
                </span>
                <span class="font-medium text-wala-ink">- S/ {{ (transactionStore.transactionToAdd.value.detractionAmount || 0).toFixed(2) }}</span>
              </div>

              <div class="border-t border-wala-divider pt-2.5 mt-2 flex justify-between items-center">
                <div class="font-bold text-wala-ink flex flex-col">
                  <span class="text-sm">Ingreso Neto Estimado en Cuenta</span>
                  <span class="text-xs text-wala-ink-muted font-normal">Monto neto a {{ getAccountLabel }}</span>
                </div>
                <div class="font-display text-xl font-extrabold text-wala-in">
                  S/ {{ (transactionStore.transactionToAdd.value.isSubjectToDetraction ? (transactionStore.transactionToAdd.value.netAmount || 0) : getNetIncome()).toFixed(2) }}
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

      <!-- 4. AL FINAL: Pago parcial / Crédito o múltiples pagos (solo cuando aplica) -->
      <div
        v-if="
          transactionStore.transactionToAdd.value.items.length > 0 &&
          (getPaymentStatus() !== 'completed' ||
            (transactionStore.transactionToAdd.value.payments &&
              transactionStore.transactionToAdd.value.payments.length > 1))
        "
        class="p-4 sm:p-5 bg-wala-quote/50 space-y-4"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
        >
          <TaskList class="w-4 h-4 text-wala-system" />
          Detalle de Pago / Crédito
        </h3>

        <div
          v-if="getPaymentStatus() !== 'completed'"
          class="space-y-2 text-sm pb-3 border-b border-wala-divider tabular-nums"
        >
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Abono inicial:</span>
            <span class="font-semibold text-wala-primary">
              S/ {{ getInitialPayment().toFixed(2) }}
            </span>
          </div>
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Saldo pendiente:</span>
            <span class="font-semibold text-wala-out">
              S/ {{ getBalance().toFixed(2) }}
            </span>
          </div>
        </div>

        <div
          v-if="
            transactionStore.transactionToAdd.value.payments &&
            transactionStore.transactionToAdd.value.payments.length > 0
          "
        >
          <h4 class="text-xs font-semibold text-wala-ink-secondary mb-2">Pagos registrados</h4>
          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <div
              v-for="(payment, index) in transactionStore.transactionToAdd.value.payments"
              :key="index"
              class="flex justify-between items-center text-xs p-3 tabular-nums"
            >
              <div class="flex items-center gap-2">
                <span class="text-wala-ink-secondary font-medium">
                  Pago {{ index + 1 }} {{ index === 0 ? "(Inicial)" : "" }}
                </span>
                <span
                  :class="[
                    'px-2 py-0.5 rounded-full text-xs font-semibold',
                    payment.account === 'cash'
                      ? 'bg-wala-in-soft text-wala-in'
                      : 'bg-wala-system-soft text-wala-system',
                  ]"
                >
                  {{ payment.account === "cash" ? "Efectivo" : "Yape / Plin" }}
                </span>
              </div>
              <span class="font-semibold text-wala-ink">
                S/ {{ payment.amount.toFixed(2) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Nota informativa -->
    <div
      v-if="transactionStore.transactionToAdd.value.items.length > 0"
      class="bg-wala-quote rounded-xl p-4 border border-wala-divider"
    >
      <div class="flex items-start gap-3">
        <ShieldQuestion class="w-5 h-5 text-wala-system shrink-0 mt-0.5" />
        <div>
          <div class="font-semibold text-sm text-wala-ink mb-0.5">Confirma los datos</div>
          <div class="text-xs text-wala-ink-secondary">
            Revisa que toda la información sea correcta antes de continuar
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import {
  Package,
  ShieldQuestion,
  Coins,
  SmartphoneDevice,
  Motorcycle,
  ShoppingBag,
  Shop,
  User,
  MapPin,
  TaskList,
  WarningCircle,
} from "@iconoir/vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { round2, addMoney, multiplyMoney } from "@/utils/mathUtils";

const transactionStore = useTransactionStore();

const getItemsSubtotal = () => {
  return round2(
    (transactionStore.transactionToAdd.value.items || []).reduce((sum, item) => {
      return addMoney(sum, multiplyMoney(item.price || 0, item.quantity || 0));
    }, 0)
  );
};

const hasFinancialExtras = computed(() => {
  const tx = transactionStore.transactionToAdd.value;
  return Boolean(
    (tx.packagingCost || 0) > 0 ||
    (tx.platformCommissionAmount || 0) > 0 ||
    (tx.salesChannel === "DELIVERY" && tx.deliveryPlatform === "whatsapp" && (tx.deliveryCost || 0) > 0) ||
    tx.isSubjectToDetraction
  );
});

const getTotal = () => {
  const itemsTotal = getItemsSubtotal();
  const packagingCost = transactionStore.transactionToAdd.value.packagingCost || 0;
  const isFree = transactionStore.transactionToAdd.value.isDeliveryFree === true;
  const deliveryCost = (transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY' && transactionStore.transactionToAdd.value.deliveryPlatform === 'whatsapp' && !isFree) ? (transactionStore.transactionToAdd.value.deliveryCost || 0) : 0;
  return round2(addMoney(addMoney(itemsTotal, packagingCost), deliveryCost));
};

const getTypeLabel = computed(() => {
  const type = transactionStore.transactionToAdd.value.type;
  const labels = {
    income: "Ingreso",
    expense: "Egreso",
    change: "Cambio",
  };
  return labels[type] || "Transacción";
});

const getAccountLabel = computed(() => {
  const account = transactionStore.transactionToAdd.value.account;
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || "Cuenta";
});

const getAccountIcon = computed(() => {
  const account = transactionStore.transactionToAdd.value.account;
  return account === "cash" ? Coins : SmartphoneDevice;
});

const getPaymentStatus = () => {
  return transactionStore.transactionToAdd.value.paymentStatus || "completed";
};

const getInitialPayment = () => {
  const payments = transactionStore.transactionToAdd.value.payments;
  if (payments && payments.length > 0) {
    return payments[0].amount || 0;
  }
  return 0;
};

const getBalance = () => {
  return transactionStore.transactionToAdd.value.balance || 0;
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

const getNetIncome = () => {
  const total = getTotal();
  const commission = transactionStore.transactionToAdd.value.platformCommissionAmount || 0;
  // Rider logistics payout is registered as a separate expense, so don't subtract it here.
  return total - commission;
};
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
</style>
