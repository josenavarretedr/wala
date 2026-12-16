<template>
  <div>
    <!-- Estado de carga -->
    <div
      v-if="loading"
      class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5"
    >
      <AppSkeleton variant="rows" :rows="4" />
    </div>

    <!-- Estado vacío -->
    <div
      v-else-if="transactions.length === 0"
      class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-10 text-center max-w-md mx-auto"
    >
      <svg
        class="w-16 h-16 mx-auto text-wala-ink-muted mb-4"
        style="mix-blend-mode: multiply;"
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M16 10h32v44l-6-4-6 4-4-4-4 4-6-4-6 4V10Z" />
        <path d="M22 24h20" />
        <path d="M22 33h20" />
        <path d="M22 42h12" />
      </svg>
      <h3 class="font-display font-bold text-wala-ink text-lg">
        Sin transacciones
      </h3>
      <p class="text-sm text-wala-ink-secondary mt-1.5">
        Este cliente aún no ha realizado ninguna compra.
      </p>
    </div>

    <!-- Libro abierto de transacciones en 1 sola tarjeta plana -->
    <section
      v-else
      aria-label="Historial de transacciones del cliente"
      class="bg-wala-surface border border-wala-divider rounded-xl divide-y divide-wala-divider overflow-hidden"
    >
      <div
        v-for="transaction in transactions"
        :key="transaction.uuid"
        class="p-4 sm:p-5 space-y-2.5 hover:bg-wala-paper/40 transition-colors"
      >
        <!-- Línea superior: badges + monto visible a la derecha -->
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
            <!-- Tipo -->
            <span
              :class="[
                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
                getTransactionTypeClass(transaction.type)
              ]"
            >
              <span>{{ getTransactionTypeLabel(transaction.type) }}</span>
            </span>

            <!-- Estado de pago -->
            <span
              v-if="resolvePaymentStatus(transaction)"
              :class="[
                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
                getPaymentStatusClass(resolvePaymentStatus(transaction))
              ]"
            >
              <span>{{ getPaymentStatusLabel(resolvePaymentStatus(transaction)) }}</span>
            </span>

            <!-- Medio de pago -->
            <span
              v-if="transaction.account"
              :class="[
                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0',
                transaction.account === 'cash'
                  ? 'bg-wala-in-soft text-wala-in'
                  : 'bg-wala-system-soft text-wala-system'
              ]"
            >
              <Cash v-if="transaction.account === 'cash'" class="w-3.5 h-3.5 shrink-0" />
              <SmartphoneDevice v-else class="w-3.5 h-3.5 shrink-0" />
              <span>{{ transaction.account === "cash" ? "Efectivo" : "Yape / Plin" }}</span>
            </span>
          </div>

          <!-- Importe total siempre visible + detalle -->
          <div class="flex items-center gap-2 shrink-0">
            <div class="text-right">
              <div
                :class="[
                  'font-display text-base sm:text-lg font-bold tabular-nums',
                  resolvePaymentStatus(transaction) === 'refunded'
                    ? 'text-wala-ink-muted line-through'
                    : 'text-wala-ink'
                ]"
              >
                S/ {{ formatAmount(getTransactionTotal(transaction)) }}
              </div>
              <div
                v-if="
                  resolvePaymentStatus(transaction) !== 'refunded' &&
                  hasPaymentInfo(transaction) &&
                  (transaction.balance || 0) > 0 &&
                  (transaction.totalPaid || 0) > 0
                "
                class="font-mono text-xs text-wala-in tabular-nums"
              >
                Pagado: S/ {{ formatAmount(transaction.totalPaid) }}
              </div>
            </div>

            <router-link
              :to="{ name: 'DetailsRecords', params: { registerId: transaction.uuid } }"
              aria-label="Ver detalles de transacción"
              title="Ver detalles"
              class="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] -mr-2 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted inline-flex items-center justify-center transition-colors wala-focus"
            >
              <InfoCircle class="w-4 h-4" />
            </router-link>
          </div>
        </div>

        <!-- Fecha -->
        <div class="flex items-center gap-1.5 font-mono text-xs text-wala-ink-muted">
          <Clock class="w-3.5 h-3.5 shrink-0" />
          <span>{{ formatDate(transaction.createdAt) }}</span>
        </div>

        <!-- Descripción -->
        <p
          v-if="transaction.description"
          class="text-sm text-wala-ink-secondary line-clamp-2"
        >
          {{ transaction.description }}
        </p>

        <!-- Desglose si tiene saldo pendiente -->
        <div
          v-if="
            resolvePaymentStatus(transaction) !== 'refunded' &&
            hasPaymentInfo(transaction) &&
            (transaction.balance || 0) > 0
          "
          class="grid grid-cols-3 divide-x divide-wala-divider border-t border-wala-divider pt-2.5"
        >
          <div class="pr-2">
            <div class="text-xs text-wala-ink-muted">Total</div>
            <div class="font-mono text-sm font-semibold text-wala-ink tabular-nums mt-0.5">
              S/ {{ formatAmount(getTransactionTotal(transaction)) }}
            </div>
          </div>
          <div class="px-2">
            <div class="text-xs text-wala-ink-muted">Pagado</div>
            <div class="font-mono text-sm font-semibold text-wala-in tabular-nums mt-0.5">
              S/ {{ formatAmount(transaction.totalPaid || 0) }}
            </div>
          </div>
          <div class="pl-2 text-right">
            <div class="text-xs text-wala-ink-muted">Pendiente</div>
            <div class="font-display text-sm font-bold text-wala-out tabular-nums mt-0.5">
              S/ {{ formatAmount(transaction.balance || 0) }}
            </div>
          </div>
        </div>

        <!-- Productos (líneas abiertas sin sub-tarjetas) -->
        <div
          v-if="transaction.items && transaction.items.length > 0"
          class="pt-2.5 border-t border-wala-divider space-y-1.5"
        >
          <div class="flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
            <Package class="w-3.5 h-3.5 shrink-0" />
            <span>
              {{ transaction.items.length }}
              {{ transaction.items.length === 1 ? "producto" : "productos" }}
            </span>
          </div>

          <div class="divide-y divide-wala-divider">
            <div
              v-for="(item, index) in transaction.items.slice(0, 3)"
              :key="index"
              class="py-1.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
            >
              <div class="min-w-0 flex-1">
                <span class="font-medium text-wala-ink truncate block">
                  {{ item.name || item.description || "Sin nombre" }}
                </span>
                <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                  {{ item.quantity || 1 }} × S/ {{ formatAmount(item.price || 0) }}
                </span>
              </div>
              <span class="font-mono font-semibold text-wala-ink tabular-nums shrink-0">
                S/ {{ formatAmount((item.quantity || 1) * (item.price || 0)) }}
              </span>
            </div>
          </div>

          <p
            v-if="transaction.items.length > 3"
            class="text-xs text-wala-ink-muted font-mono tabular-nums"
          >
            +{{ transaction.items.length - 3 }} producto(s) más
          </p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import {
  Cash,
  Clock,
  InfoCircle,
  Package,
  SmartphoneDevice,
} from "@iconoir/vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

defineProps({
  transactions: {
    type: Array,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
});

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(timestamp) {
  if (!timestamp) return "-";
  const date = timestamp.toDate
    ? timestamp.toDate()
    : timestamp.seconds
      ? new Date(timestamp.seconds * 1000)
      : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("es-PE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getTransactionTotal(transaction) {
  return Number(transaction.total || transaction.amount || 0);
}

function resolvePaymentStatus(transaction) {
  if (transaction.status === "refunded" || transaction.paymentStatus === "refunded") {
    return "refunded";
  }
  return transaction.paymentStatus || null;
}

function hasPaymentInfo(transaction) {
  const status = resolvePaymentStatus(transaction);
  return (
    status &&
    ["partial", "pending", "paid", "completed"].includes(status)
  );
}

function getTransactionTypeLabel(type) {
  const types = {
    SALE: "Venta",
    income: "Venta",
    PURCHASE: "Compra",
    EXPENSE: "Gasto",
    expense: "Gasto",
    INCOME: "Ingreso",
    TRANSFER: "Transferencia",
  };
  return types[type] || type || "Venta";
}

function getTransactionTypeClass(type) {
  const classes = {
    SALE: "bg-wala-in-soft text-wala-in",
    income: "bg-wala-in-soft text-wala-in",
    INCOME: "bg-wala-in-soft text-wala-in",
    PURCHASE: "bg-wala-system-soft text-wala-system",
    TRANSFER: "bg-wala-system-soft text-wala-system",
    EXPENSE: "bg-wala-out-soft text-wala-out",
    expense: "bg-wala-out-soft text-wala-out",
  };
  return classes[type] || "bg-wala-in-soft text-wala-in";
}

function getPaymentStatusLabel(status) {
  const statuses = {
    paid: "Pagado",
    completed: "Pagado",
    partial: "Parcial",
    pending: "Pendiente",
    refunded: "Devuelta",
    written_off: "Castigado",
  };
  return statuses[status] || status;
}

function getPaymentStatusClass(status) {
  const classes = {
    paid: "bg-wala-in-soft text-wala-in",
    completed: "bg-wala-in-soft text-wala-in",
    partial: "bg-wala-highlight text-wala-ink",
    pending: "bg-wala-out-soft text-wala-out",
    refunded: "bg-wala-muted text-wala-ink-muted",
    written_off: "bg-wala-out-soft text-wala-out",
  };
  return classes[status] || "bg-wala-muted text-wala-ink-muted";
}
</script>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
