<template>
  <!-- CARD PARA TRANSACCIONES TIPO 'PAYMENT' DE CLIENTES (COBROS) -->
  <div
    v-if="record.type === 'payment' && (record.clientId || record.clientName)"
    :class="containerClass"
  >
    <!-- Header -->
    <div class="flex items-center justify-between gap-3 mb-2">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <!-- Badge de Cobro -->
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-wala-in-soft text-wala-in shrink-0"
        >
          <CreditCard class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Cobro</span>
        </span>

        <!-- Método de pago -->
        <span
          :class="[
            'inline-flex items-center gap-1 text-xs font-medium shrink-0',
            record.account === 'cash' ? 'text-wala-in' : 'text-wala-system',
          ]"
        >
          <component
            :is="record.account === 'cash' ? Coins : SmartphoneDevice"
            class="w-3.5 h-3.5"
          />
          <span class="hidden sm:inline">{{
            record.account === "cash" ? "Efectivo" : "Yape / Plin"
          }}</span>
        </span>
      </div>

      <!-- Monto -->
      <div class="flex items-center gap-2 shrink-0">
        <div
          class="font-display text-base font-bold text-wala-in tabular-nums"
        >
          +S/ {{ formatAmount(record.amount) }}
        </div>
        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles del pago"
          aria-label="Ver detalles del pago"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <!-- Cliente y referencia -->
    <div class="space-y-1 text-xs">
      <div class="flex items-center gap-1.5 text-wala-ink">
        <User class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" />
        <span class="font-medium truncate">{{ record.clientName }}</span>
      </div>
      <div class="text-wala-ink-secondary flex items-center gap-2">
        <span>Venta #{{ (record.relatedTransactionId || "").slice(0, 8) || "—" }}</span>
        <span v-if="(record.newBalance || 0) > 0" class="text-wala-primary font-medium tabular-nums">
          • Saldo: S/ {{ Number(record.newBalance || 0).toFixed(2) }}
        </span>
        <span v-else class="text-wala-in font-medium">• Saldado</span>
      </div>
    </div>

    <!-- Fecha -->
    <div
      class="flex items-center gap-1.5 text-xs text-wala-ink-muted mt-2"
    >
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
    </div>
  </div>

  <!-- CARD PARA TRANSACCIONES TIPO 'PAYMENT' DE PROVEEDORES (PAGOS) -->
  <div
    v-else-if="
      record.type === 'payment' && (record.supplierId || record.supplierName)
    "
    :class="containerClass"
  >
    <!-- Header -->
    <div class="flex items-center justify-between gap-3 mb-2">
      <div class="flex items-center gap-2 flex-1 min-w-0">
        <!-- Badge de Pago -->
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-wala-out-soft text-wala-out shrink-0"
        >
          <CreditCard class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Pago</span>
        </span>

        <!-- Método de pago -->
        <span
          :class="[
            'inline-flex items-center gap-1 text-xs font-medium shrink-0',
            record.account === 'cash' ? 'text-wala-in' : 'text-wala-system',
          ]"
        >
          <component
            :is="record.account === 'cash' ? Coins : SmartphoneDevice"
            class="w-3.5 h-3.5"
          />
          <span class="hidden sm:inline">{{
            record.account === "cash" ? "Efectivo" : "Yape / Plin"
          }}</span>
        </span>
      </div>

      <!-- Monto -->
      <div class="flex items-center gap-2 shrink-0">
        <div class="font-display text-base font-bold text-wala-out tabular-nums">
          -S/ {{ formatAmount(record.amount) }}
        </div>
        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles del pago"
          aria-label="Ver detalles del pago"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <!-- Proveedor y referencia -->
    <div class="space-y-1 text-xs">
      <div class="flex items-center gap-1.5 text-wala-ink">
        <Building class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" />
        <span class="font-medium truncate">{{
          record.supplierName || "Proveedor"
        }}</span>
      </div>
      <div class="text-wala-ink-secondary flex items-center gap-2">
        <span>Compra #{{ (record.relatedTransactionId || "").slice(0, 8) || "—" }}</span>
        <span v-if="(record.newBalance || 0) > 0" class="text-wala-primary font-medium tabular-nums">
          • Deuda: S/ {{ Number(record.newBalance || 0).toFixed(2) }}
        </span>
        <span v-else class="text-wala-in font-medium">• Saldado</span>
      </div>
    </div>

    <!-- Fecha -->
    <div
      class="flex items-center gap-1.5 text-wala-ink-muted mt-2 text-xs"
    >
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
    </div>
  </div>

  <!-- CARD PARA NOTAS DE DEVOLUCIÓN (TIPO 'REFUND') -->
  <div
    v-else-if="record.type === 'refund'"
    :class="containerClass"
  >
    <div class="flex items-center justify-between gap-3 mb-2">
      <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <span
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-wala-out-soft text-wala-out shrink-0"
        >
          <span class="hidden sm:inline">Nota de Devolución</span>
          <span class="sm:hidden">Devolución</span>
        </span>

        <span
          v-if="(record.cashOut || 0) > 0"
          class="inline-flex items-center gap-1 text-xs font-medium text-wala-in shrink-0"
        >
          <Coins class="w-3.5 h-3.5" />
          <span>Efectivo -S/ {{ formatAmount(record.cashOut) }}</span>
        </span>
        <span
          v-if="(record.bankOut || 0) > 0"
          class="inline-flex items-center gap-1 text-xs font-medium text-wala-system shrink-0"
        >
          <SmartphoneDevice class="w-3.5 h-3.5" />
          <span>Yape / Plin -S/ {{ formatAmount(record.bankOut) }}</span>
        </span>
        <span
          v-if="(record.detractionOut || 0) > 0"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-highlight text-wala-ink shrink-0"
        >
          <span>Detracción -S/ {{ formatAmount(record.detractionOut) }}</span>
        </span>
      </div>

      <!-- Monto y botón -->
      <div class="flex items-center gap-2 shrink-0">
        <div class="font-display text-base font-bold text-wala-out tabular-nums">
          -S/ {{ formatAmount(record.amount) }}
        </div>
        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles de la nota de devolución"
          aria-label="Ver detalles de la nota de devolución"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <div class="space-y-1 text-xs text-wala-ink-secondary">
      <div v-if="record.clientName" class="font-medium text-wala-ink truncate">
        Cliente: {{ record.clientName }}
      </div>
      <div class="flex items-center gap-2">
        <span>
          Anula Venta #{{ record.relatedTransactionNumber || (record.relatedTransactionId || '').slice(0, 8) }}
          <template v-if="record.originalSaleDay"> ({{ record.originalSaleDay }})</template>
        </span>
        <router-link
          v-if="record.relatedTransactionId"
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.relatedTransactionId },
          }"
          class="underline font-semibold text-wala-ink hover:text-wala-primary"
        >
          Ver venta original
        </router-link>
      </div>
      <div v-if="record.reason" class="text-wala-ink-muted truncate">
        Motivo: {{ record.reason }}
      </div>
    </div>

    <div class="flex items-center gap-1.5 text-wala-ink-muted mt-2 text-xs">
      <Clock class="w-3.5 h-3.5 shrink-0" />
      <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
    </div>
  </div>

  <!-- CARD PARA INGRESOS Y EGRESOS -->
  <div
    v-else
    :class="containerClass"
  >
    <!-- Header con información principal -->
    <div class="flex items-center justify-between gap-3 mb-2">
      <!-- Lado izquierdo: Badges -->
      <div class="flex items-center gap-2 flex-wrap flex-1 min-w-0">
        <!-- Badge de tipo de transacción -->
        <span
          :class="[
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold shrink-0',
            record.type === 'income'
              ? 'bg-wala-in-soft text-wala-in'
              : 'bg-wala-out-soft text-wala-out',
          ]"
        >
          <component
            :is="record.type === 'income' ? GraphUp : DatabaseExport"
            class="w-3.5 h-3.5"
          />
          <span class="hidden sm:inline">{{
            record.type === "income" ? "Venta" : "Salida"
          }}</span>
        </span>

        <!-- Badge de sincronización optimista -->
        <span
          v-if="record.isOptimistic"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-system-soft text-wala-system shrink-0"
        >
          <Refresh class="w-3.5 h-3.5 wala-spin" />
          <span class="hidden sm:inline">Sincronizando...</span>
          <span class="sm:hidden">Sync...</span>
        </span>

        <!-- Badge de método de pago o A Crédito/Por Pagar -->
        <span
          v-if="isFullCredit(record)"
          class="inline-flex items-center gap-1 text-xs font-medium text-wala-ink-secondary shrink-0"
        >
          <CreditCard class="w-3.5 h-3.5 text-wala-ink-muted" />
          <span class="hidden sm:inline">{{
            record.type === "income" ? "Por cobrar" : "Por pagar"
          }}</span>
          <span class="sm:hidden">Crédito</span>
        </span>

        <!-- Badge de método de pago normal -->
        <span
          v-else
          :class="[
            'inline-flex items-center gap-1 text-xs font-medium shrink-0',
            record.account === 'cash' ? 'text-wala-in' : 'text-wala-system',
          ]"
        >
          <component
            :is="record.account === 'cash' ? Coins : SmartphoneDevice"
            class="w-3.5 h-3.5"
          />
          <span class="hidden sm:inline">{{
            record.account === "cash" ? "Efectivo" : "Yape / Plin"
          }}</span>
        </span>

        <!-- Badge de venta devuelta / anulada -->
        <span
          v-if="
            record.type === 'income' &&
            (record.status === 'refunded' || record.paymentStatus === 'refunded')
          "
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold bg-wala-out-soft text-wala-out shrink-0"
        >
          <span>Devuelta</span>
        </span>

        <!-- Badge de estado de pago parcial -->
        <span
          v-if="
            (record.type === 'income' || record.type === 'expense') &&
            record.paymentStatus === 'partial'
          "
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-highlight text-wala-ink shrink-0"
        >
          <WarningTriangle class="w-3.5 h-3.5" />
          <span class="hidden sm:inline"
            >Falta: S/ {{ record.balance?.toFixed(2) }}</span
          >
          <span class="sm:hidden">Parcial</span>
        </span>

        <!-- Badge de pago pendiente -->
        <span
          v-if="
            (record.type === 'income' || record.type === 'expense') &&
            record.paymentStatus === 'pending'
          "
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-out-soft text-wala-out shrink-0"
        >
          <WarningCircle class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Pendiente</span>
        </span>

        <!-- Badge de pago completado -->
        <span
          v-if="
            (record.type === 'income' || record.type === 'expense') &&
            record.paymentStatus === 'completed' &&
            isCreditOrSplit(record)
          "
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-in-soft text-wala-in shrink-0"
        >
          <Check class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Saldado</span>
        </span>

        <!-- Badge de detracción -->
        <span
          v-if="record.isSubjectToDetraction"
          class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium bg-wala-highlight text-wala-ink shrink-0"
        >
          <span class="hidden sm:inline">Detracción {{ record.detractionRate || 1.5 }}% (-S/ {{ (record.detractionAmount || 0).toFixed(2) }})</span>
          <span class="sm:hidden">Detrac. {{ record.detractionRate || 1.5 }}%</span>
        </span>
      </div>

      <!-- Lado derecho: Monto y botón -->
      <div class="flex items-center gap-2 shrink-0">
        <!-- Monto para transacciones que fueron a crédito o con abonos parciales -->
        <div
          v-if="
            (record.type === 'income' || record.type === 'expense') &&
            isCreditOrSplit(record)
          "
          class="text-right"
        >
          <div
            :class="[
              'font-display text-base font-bold tabular-nums',
              record.type === 'income' ? 'text-wala-in' : 'text-wala-out',
            ]"
          >
            {{ record.type === "income" ? "+" : "-" }}S/
            {{ formatAmount(getInitialAmount(record)) }}
          </div>
          <div class="text-xs text-wala-ink-muted tabular-nums">
            de S/ {{ getTotal(record) }}
          </div>
        </div>

        <!-- Monto normal para transacciones al contado -->
        <div v-else class="text-right">
          <div
            :class="[
              'font-display text-base font-bold tabular-nums',
              record.type === 'income' ? 'text-wala-in' : 'text-wala-out',
            ]"
          >
            {{ record.type === "income" ? "+" : "-" }}S/
            {{ formatAmount(record.isSubjectToDetraction ? (record.netAmount ?? (record.amount - (record.detractionAmount || 0))) : record.amount) }}
          </div>
          <div
            v-if="record.isSubjectToDetraction"
            class="text-xs text-wala-ink-secondary font-medium tabular-nums"
          >
            Total: S/ {{ formatAmount(record.amount) }}
          </div>
        </div>

        <!-- Botón de detalles -->
        <router-link
          :to="{
            name: 'DetailsRecords',
            params: { registerId: record.uuid },
          }"
          class="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
          title="Ver detalles"
          aria-label="Ver detalles"
        >
          <InfoCircle class="w-4 h-4" />
        </router-link>
      </div>
    </div>

    <!-- Fecha y metadatos -->
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-wala-ink-muted">
      <span class="inline-flex items-center gap-1">
        <Clock class="w-3.5 h-3.5 shrink-0" />
        <span class="truncate">{{ formatedDate(record.createdAt) }}</span>
      </span>

      <span
        v-if="
          record.type === 'income' &&
          record.clientId &&
          record.clientId !== 'anonymous-client'
        "
        class="inline-flex items-center gap-1 text-wala-ink-secondary font-medium"
      >
        <User class="w-3.5 h-3.5 shrink-0" />
        <span class="truncate">{{ record.clientName }}</span>
      </span>

      <span
        v-if="record.type === 'expense' && record.supplierId"
        class="inline-flex items-center gap-1 text-wala-ink-secondary font-medium"
      >
        <Building class="w-3.5 h-3.5 shrink-0" />
        <span class="truncate">{{ record.supplierName }}</span>
      </span>

      <span
        v-if="itemCount > 0"
        class="inline-flex items-center gap-1 text-wala-ink-muted"
      >
        <BoxIso class="w-3.5 h-3.5 shrink-0" />
        <span class="tabular-nums">{{ itemCount }} {{ itemUnitLabel }}</span>
      </span>

      <span
        v-if="metadataContextLabel"
        class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-paper border border-wala-divider text-wala-ink-secondary"
      >
        {{ metadataContextLabel }}
      </span>
    </div>

    <!-- Descripción si existe -->
    <p
      v-if="record.description"
      class="mt-1.5 text-xs sm:text-sm text-wala-ink line-clamp-2"
    >
      {{ record.description }}
    </p>
  </div>
</template>

<script setup>
import { computed } from "vue";
import {
  GraphUp,
  DatabaseExport,
  Coins,
  SmartphoneDevice,
  InfoCircle,
  CreditCard,
  Clock,
  User,
  Building,
  BoxIso,
  Check,
  WarningTriangle,
  WarningCircle,
  Refresh,
} from "@iconoir/vue";
import { getInitialPaymentAmount } from "@/utils/paymentCalculator";
import { toDateFromTimestamp } from "@/utils/dateHelpers";

const props = defineProps({
  record: {
    type: Object,
    required: true,
  },
  flat: {
    type: Boolean,
    default: false,
  },
});

const containerClass = computed(() =>
  props.flat
    ? "py-3.5 bg-transparent"
    : "bg-wala-surface rounded-xl border border-wala-divider p-4 transition-colors",
);

const itemCount = computed(
  () => props.record.items?.length || props.record.materialItems?.length || 0,
);

const itemUnitLabel = computed(() =>
  props.record.items?.length ? "prod." : "ins.",
);

const metadataContextLabel = computed(() => {
  if (props.record.type === "income" && props.record.salesChannel) {
    const channelLabels = {
      LOCAL: "En Local",
      DELIVERY: "Delivery",
      TAKEAWAY: "Para Llevar",
    };
    return channelLabels[props.record.salesChannel] || null;
  }

  if (props.record.type === "expense" && props.record.category) {
    const sub = props.record.subcategory;
    if (sub === "owner_salary") return "Salario del dueño";
    if (sub === "family_salary") return "Salarios familiares";
    if (props.record.category === "owner_draw" || sub === "personal_withdrawal") {
      return "Retiro personal";
    }
    const categoryLabels = {
      materials: "Materiales",
      labor: "Salarios del equipo",
      overhead: "Gastos indirectos",
      owner_draw: "Retiro personal",
    };
    return categoryLabels[props.record.category] || props.record.category;
  }

  return null;
});

function formatAmount(amount) {
  if (typeof amount !== "number" || isNaN(amount)) return "0.00";
  return amount.toFixed(2);
}

function getTotal(record) {
  return (record.total || record.amount || 0).toFixed(2);
}

function getInitialAmount(record) {
  return getInitialPaymentAmount(record);
}

function isFullCredit(record) {
  if (record.type !== "income" && record.type !== "expense") return false;
  const initial = getInitialPaymentAmount(record);
  return (
    initial === 0 &&
    (Boolean(record.acopioId) ||
      record.paymentStatus === "pending" ||
      (record.balance !== undefined && record.balance > 0) ||
      (record.payments && record.payments.length > 0))
  );
}

function isCreditOrSplit(record) {
  if (record.type !== "income" && record.type !== "expense") return false;
  const initial = getInitialPaymentAmount(record);
  const total = record.total || record.amount || 0;
  return (
    initial < total ||
    Boolean(record.acopioId) ||
    record.paymentStatus === "pending" ||
    record.paymentStatus === "partial" ||
    (record.payments && record.payments.length > 1)
  );
}

function formatedDate(date) {
  if (!date) return "-";
  const d = toDateFromTimestamp(date);
  if (!d) return "-";
  return d.toLocaleString("es-PE", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}
</script>

<style scoped>
/* Truncate text para descripciones largas */
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
