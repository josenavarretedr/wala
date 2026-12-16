<template>
  <article
    @click="$emit('click', client)"
    class="bg-wala-surface border border-wala-divider hover:border-wala-ink/35 rounded-xl p-4 cursor-pointer transition-colors"
  >
    <!-- Header con nombre y toggle -->
    <div class="flex items-start justify-between gap-2 mb-2.5">
      <div class="flex items-center gap-1.5 min-w-0 flex-1 pt-1">
        <h3 class="font-display text-base font-bold text-wala-ink truncate">
          {{ client.name }}
        </h3>
        <NavArrowRight class="w-4 h-4 text-wala-ink-muted shrink-0" />
      </div>

      <button
        type="button"
        @click.stop="toggleOpen"
        :aria-expanded="isOpen"
        aria-label="Ver resumen rápido del cliente"
        class="min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] -mr-2 -mt-1 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted inline-flex items-center justify-center transition-colors shrink-0 wala-focus"
      >
        <NavArrowDown
          :class="[
            'w-4 h-4 transition-transform duration-150',
            isOpen ? 'rotate-180' : ''
          ]"
        />
      </button>
    </div>

    <!-- Badges de estado y WhatsApp -->
    <div class="flex items-center gap-2 flex-wrap mb-3">
      <span
        v-if="(client.pendingBalance || 0) > 0"
        class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-out-soft text-wala-out"
      >
        <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
        <span>Con Deuda</span>
        <span class="font-mono tabular-nums">· S/ {{ formatAmount(client.pendingBalance) }}</span>
      </span>
      <span
        v-else
        class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-in-soft text-wala-in"
      >
        <Check class="w-3.5 h-3.5 shrink-0" />
        <span>Al día</span>
      </span>

      <a
        v-if="whatsappLink"
        :href="whatsappLink"
        @click.stop
        target="_blank"
        rel="noopener noreferrer"
        title="Contactar por WhatsApp"
        class="inline-flex items-center gap-1.5 px-3 min-h-[36px] sm:min-h-[32px] rounded-full text-xs font-semibold bg-wala-in-soft border border-wala-in/25 text-wala-in hover:bg-wala-in/15 transition-colors wala-focus"
      >
        <MessageText class="w-3.5 h-3.5 shrink-0" />
        <span>WhatsApp</span>
      </a>
    </div>

    <!-- Última compra y teléfono -->
    <div class="flex items-center justify-between gap-2 text-xs text-wala-ink-muted">
      <div class="flex items-center gap-1.5 min-w-0">
        <Clock class="w-3.5 h-3.5 shrink-0" />
        <span class="truncate">{{ formatLastPurchase(client.lastPurchase) }}</span>
      </div>
      <span v-if="client.phone" class="font-mono tabular-nums shrink-0">
        {{ formatPhone(client.phone) }}
      </span>
    </div>

    <!-- Resumen rápido expandible -->
    <div
      v-if="isOpen"
      @click.stop
      class="mt-3 pt-3 border-t border-wala-divider grid grid-cols-3 divide-x divide-wala-divider wala-slide"
    >
      <div class="pr-2">
        <p class="text-xs text-wala-ink-muted">Compras</p>
        <p class="font-display text-base font-bold text-wala-ink tabular-nums mt-0.5">
          {{ client.transactionCount || 0 }}
        </p>
      </div>
      <div class="px-2">
        <p class="text-xs text-wala-ink-muted">Comprado</p>
        <p class="font-display text-base font-bold text-wala-in tabular-nums mt-0.5">
          S/ {{ formatAmount(client.totalPurchases || 0) }}
        </p>
      </div>
      <div class="pl-2 text-right">
        <p class="text-xs text-wala-ink-muted">Pendiente</p>
        <p
          :class="[
            'font-display text-base font-bold tabular-nums mt-0.5',
            (client.pendingBalance || 0) > 0 ? 'text-wala-out' : 'text-wala-ink-muted'
          ]"
        >
          S/ {{ formatAmount(client.pendingBalance || 0) }}
        </p>
      </div>
    </div>
  </article>
</template>

<script setup>
import { ref, computed } from "vue";
import {
  Check,
  Clock,
  MessageText,
  NavArrowDown,
  NavArrowRight,
  WarningTriangle,
} from "@iconoir/vue";

const props = defineProps({
  client: {
    type: Object,
    required: true,
  },
});

defineEmits(["click"]);

const isOpen = ref(false);

function toggleOpen() {
  isOpen.value = !isOpen.value;
}

const whatsappLink = computed(() => {
  if (!props.client.phone) return null;
  const raw = String(props.client.phone).replace(/\D/g, "");
  if (!raw) return null;
  const normalizedPhone = raw.startsWith("51") ? raw : `51${raw}`;
  const message = encodeURIComponent(`Hola ${props.client.name}`);
  return `https://wa.me/${normalizedPhone}?text=${message}`;
});

function formatPhone(phone) {
  if (!phone) return "";
  const clean = String(phone).replace(/\D/g, "");
  if (clean.length === 9) {
    return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}`;
  }
  return phone;
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatLastPurchase(timestamp) {
  if (!timestamp) return "Sin compras";

  const date = timestamp.toDate
    ? timestamp.toDate()
    : timestamp.seconds
      ? new Date(timestamp.seconds * 1000)
      : new Date(timestamp);

  if (Number.isNaN(date.getTime())) return "Sin compras";

  const now = new Date();
  const diffDays = Math.floor(Math.abs(now - date) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Última compra: Hoy";
  if (diffDays === 1) return "Última compra: Ayer";
  if (diffDays < 7) return `Última compra: Hace ${diffDays} días`;
  if (diffDays < 30) {
    return `Última compra: Hace ${Math.floor(diffDays / 7)} sem.`;
  }
  if (diffDays < 365) {
    return `Última compra: Hace ${Math.floor(diffDays / 30)} meses`;
  }

  return date.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
</script>
