<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <router-link
          :to="{ name: 'BusinessDashboard', params: { businessId: route.params.businessId } }"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Inicio</span>
        </router-link>
        <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
          Clientes
        </h1>
        <p class="text-xs sm:text-sm text-wala-ink-muted mt-1">
          Gestiona tus clientes, saldos pendientes y canales de origen
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          @click="openPromoModal"
          class="min-h-[44px] sm:min-h-[48px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <Megaphone class="w-4 h-4 text-wala-system shrink-0" />
          <span>Registrar promoción</span>
        </button>

        <button
          type="button"
          @click="openCreateModal"
          class="min-h-[48px] px-5 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <Plus class="w-4 h-4 shrink-0" />
          <span>Nuevo cliente</span>
        </button>
      </div>
    </header>

    <!-- Banda KPI Unificada (3 columnas) -->
    <ClientsStats
      :clients-stats="clientsStats"
      :active-filter="debtFilter"
      @select-filter="setDebtFilter"
    />

    <!-- Buscador + Pills rápidos (arriba del pliegue) -->
    <section
      aria-label="Filtros y búsqueda de clientes"
      class="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
    >
      <!-- Pills rápidos -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
        <button
          v-for="pill in quickPills"
          :key="pill.value"
          type="button"
          @click="debtFilter = pill.value"
          :class="[
            'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
            debtFilter === pill.value
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          ]"
        >
          <span>{{ pill.label }}</span>
          <span
            :class="[
              'px-1.5 py-0.5 rounded-full font-mono text-xs tabular-nums',
              debtFilter === pill.value
                ? 'bg-white/20 text-white'
                : 'bg-wala-muted text-wala-ink-muted'
            ]"
          >
            {{ pill.count }}
          </span>
        </button>
      </div>

      <!-- Buscador por nombre o teléfono -->
      <div class="relative w-full lg:w-80">
        <Search
          class="w-4 h-4 text-wala-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <input
          ref="inputRef"
          v-model="searchQuery"
          type="text"
          data-preserve-case="true"
          placeholder="Buscar cliente por nombre o teléfono..."
          inputmode="search"
          autocomplete="off"
          class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-9 pr-10 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
        />
        <button
          v-if="searchQuery"
          type="button"
          @click="clearSearch"
          aria-label="Limpiar búsqueda"
          class="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-lg text-wala-ink-muted hover:text-wala-ink inline-flex items-center justify-center wala-focus"
        >
          <Xmark class="w-4 h-4" />
        </button>
      </div>
    </section>

    <!-- Panel Plegable: Rentabilidad por Canal de Origen -->
    <section
      aria-label="Rentabilidad por canal de origen"
      class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
    >
      <button
        type="button"
        @click="channelsExpanded = !channelsExpanded"
        :aria-expanded="channelsExpanded"
        class="w-full px-4 sm:px-5 py-3.5 min-h-[44px] flex items-center justify-between gap-3 text-left hover:bg-wala-paper/60 transition-colors wala-focus"
      >
        <div class="min-w-0">
          <h2 class="font-display text-sm sm:text-base font-bold text-wala-ink">
            Rentabilidad por Canal de Origen
          </h2>
          <p class="text-xs text-wala-ink-muted mt-0.5">
            Ventas acumuladas por canal y campañas registradas
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span
            v-if="originChannelBreakdown.length > 0"
            class="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-xs font-mono tabular-nums bg-wala-paper border border-wala-divider text-wala-ink-secondary"
          >
            {{ originChannelBreakdown.length }} canales
          </span>
          <NavArrowDown
            :class="[
              'w-4 h-4 text-wala-ink-muted transition-transform duration-150',
              channelsExpanded ? 'rotate-180' : ''
            ]"
          />
        </div>
      </button>

      <div
        v-if="channelsExpanded"
        class="border-t border-wala-divider p-4 sm:p-5 space-y-4 wala-slide"
      >
        <div
          v-if="originChannelBreakdown.length > 0"
          class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
        >
          <div
            v-for="row in originChannelBreakdown"
            :key="row.channel"
            class="bg-wala-paper border border-wala-divider rounded-xl p-3"
          >
            <p class="text-xs font-bold text-wala-system truncate">{{ row.label }}</p>
            <p class="font-display text-sm sm:text-base font-extrabold text-wala-ink tabular-nums mt-0.5">
              S/ {{ formatAmount(row.totalSales) }}
            </p>
            <p class="text-xs text-wala-ink-muted tabular-nums">
              {{ row.count }} {{ row.count === 1 ? "cliente" : "clientes" }}
            </p>
          </div>
        </div>
        <p v-else class="text-xs sm:text-sm text-wala-ink-muted">
          Asigna el canal de origen al crear o editar clientes para medir qué canal trae mejores ventas.
        </p>

        <div v-if="promoMilestones.length > 0" class="pt-3 border-t border-wala-divider space-y-2">
          <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
            Últimas Promociones / Campañas
          </p>
          <div class="flex flex-wrap gap-2">
            <div
              v-for="promo in promoMilestones.slice(0, 5)"
              :key="promo.id"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-wala-paper border border-wala-divider text-xs text-wala-ink"
            >
              <span class="font-semibold">{{ promo.title }}</span>
              <span class="text-wala-ink-muted font-mono tabular-nums">
                ({{ formatOriginChannel(promo.channel) }} · {{ Number(promo.cost || 0) > 0 ? `S/ ${formatAmount(promo.cost)}` : "Orgánica S/ 0" }})
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Lista de Clientes -->
    <section aria-label="Directorio de clientes">
      <!-- Estado de carga -->
      <div v-if="loading" class="space-y-4">
        <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5">
          <AppSkeleton variant="rows" :rows="4" />
        </div>
      </div>

      <!-- Estado vacío -->
      <div
        v-else-if="displayedClients.length === 0"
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
          <circle cx="26" cy="24" r="8" />
          <path d="M12 48c0-7.7 6.3-14 14-14s14 6.3 14 14" />
          <circle cx="44" cy="26" r="6" />
          <path d="M40 36c5.8.7 10 5.6 10 12" />
        </svg>

        <h3 class="font-display font-bold text-wala-ink text-lg">
          {{ hasActiveFilters ? "No se encontraron clientes" : "No hay clientes registrados" }}
        </h3>
        <p class="text-sm text-wala-ink-secondary mt-1.5">
          {{
            hasActiveFilters
              ? "Intenta ajustar el buscador o cambiar el filtro activo."
              : "Los clientes aparecerán aquí cuando los registres o realices ventas."
          }}
        </p>

        <div v-if="hasActiveFilters" class="mt-5 flex justify-center">
          <button
            type="button"
            @click="clearAllFilters"
            class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
          >
            Limpiar filtros
          </button>
        </div>
      </div>

      <!-- Grid de tarjetas con items-start -->
      <div
        v-else
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-start"
      >
        <ClientCard
          v-for="client in displayedClients"
          :key="client.uuid"
          :client="client"
          @click="goToClientDetails(client)"
        />
      </div>
    </section>

    <!-- Modales -->
    <CreateClientModal
      :is-open="showCreateModal"
      @close="showCreateModal = false"
      @created="handleClientCreated"
    />

    <EditClientModal
      v-if="selectedClient"
      :is-open="showEditModal"
      :client="selectedClient"
      @close="showEditModal = false"
      @updated="handleClientUpdated"
    />

    <!-- Modal Registrar Promoción / Campaña -->
    <Teleport to="body">
      <div
        v-if="showPromoModal"
        class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-wala-ink/40"
        role="dialog"
        aria-modal="true"
        aria-labelledby="promo-modal-title"
        @click.self="showPromoModal = false"
      >
        <div
          class="bg-wala-surface border border-wala-divider rounded-t-2xl sm:rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 wala-sheet sm:wala-slide"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 id="promo-modal-title" class="font-display text-lg font-bold text-wala-ink">
                Registrar Promoción
              </h3>
              <p class="text-xs text-wala-ink-muted mt-0.5">
                Guarda campañas orgánicas (S/ 0) o registra su gasto en caja.
              </p>
            </div>
            <button
              type="button"
              @click="showPromoModal = false"
              aria-label="Cerrar modal"
              class="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-xl text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted inline-flex items-center justify-center transition-colors wala-focus"
            >
              <Xmark class="w-5 h-5" />
            </button>
          </div>

          <div class="space-y-3.5">
            <div>
              <label for="promo-title-input" class="block text-sm font-medium text-wala-ink mb-1.5">
                Nombre de la campaña / promoción <span class="text-wala-out">*</span>
              </label>
              <input
                id="promo-title-input"
                v-model="promoForm.title"
                type="text"
                data-preserve-case="true"
                placeholder="Ej: Promo 2x1 Fin de Semana"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>

            <div>
              <label for="promo-channel-select" class="block text-sm font-medium text-wala-ink mb-1.5">
                Canal
              </label>
              <select
                id="promo-channel-select"
                v-model="promoForm.channel"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="referral">Recomendación / Boca a boca</option>
                <option value="walk_in">Local / Cartelera</option>
                <option value="other">Otro</option>
              </select>
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1.5">
                Tipo de campaña
              </label>
              <div class="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  @click="promoForm.isPaid = false"
                  :class="[
                    'min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors wala-focus',
                    !promoForm.isPaid
                      ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                      : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:bg-wala-paper'
                  ]"
                >
                  Orgánica (S/ 0)
                </button>
                <button
                  type="button"
                  @click="promoForm.isPaid = true"
                  :class="[
                    'min-h-[44px] px-3 rounded-xl text-xs font-semibold transition-colors wala-focus',
                    promoForm.isPaid
                      ? 'border-2 border-wala-ink bg-wala-highlight text-wala-ink'
                      : 'border border-wala-divider bg-wala-surface text-wala-ink-secondary hover:bg-wala-paper'
                  ]"
                >
                  Con inversión en dinero
                </button>
              </div>
            </div>

            <div v-if="promoForm.isPaid" class="space-y-1.5 wala-slide">
              <label for="promo-cost-input" class="block text-sm font-medium text-wala-ink">
                Presupuesto / Gasto estimado (S/)
              </label>
              <input
                id="promo-cost-input"
                v-model.number="promoForm.cost"
                type="number"
                step="0.01"
                min="0"
                inputmode="decimal"
                placeholder="0.00"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
              <p class="text-xs text-wala-ink-secondary bg-wala-highlight border border-wala-divider rounded-xl px-3 py-2">
                Se abrirá el Libro Contable pre-llenado para descontarlo de Caja o Banco.
              </p>
            </div>
          </div>

          <div class="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              @click="showPromoModal = false"
              class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="!promoForm.title.trim() || savingPromo"
              @click="submitPromo"
              class="min-h-[44px] px-4 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
            >
              {{
                promoForm.isPaid
                  ? "Ir a registrar gasto"
                  : savingPromo
                    ? "Guardando..."
                    : "Guardar campaña"
              }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/firebaseInit";
import {
  Megaphone,
  NavArrowDown,
  NavArrowLeft,
  Plus,
  Search,
  Xmark,
} from "@iconoir/vue";
import { useClients } from "@/composables/useClients";
import { useBusinessStore } from "@/stores/businessStore";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useToast } from "@/composables/useToast";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import ClientsStats from "@/components/Clients/ClientsStats.vue";
import ClientCard from "@/components/Clients/ClientCard.vue";
import CreateClientModal from "@/components/Clients/CreateClientModal.vue";
import EditClientModal from "@/components/Clients/EditClientModal.vue";

const router = useRouter();
const route = useRoute();
const businessStore = useBusinessStore();
const accountsBalanceStore = useAccountsBalanceStore();
const { success, warning } = useToast();
const {
  clients,
  loading,
  searchQuery,
  filteredClients,
  clientsStats,
  fetchAllClients,
} = useClients();

const inputRef = ref(null);
const showCreateModal = ref(false);
const showEditModal = ref(false);
const selectedClient = ref(null);
const showPromoModal = ref(false);
const savingPromo = ref(false);
const promoMilestones = ref([]);
const promoForm = ref({ title: "", channel: "whatsapp", isPaid: false, cost: null });
const debtFilter = ref("all"); // 'all' | 'with_debt' | 'up_to_date'
const channelsExpanded = ref(
  typeof window !== "undefined" ? window.innerWidth >= 768 : true
);

const CHANNEL_LABELS = {
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  tiktok: "TikTok",
  referral: "Recomendación",
  walk_in: "Local",
  other: "Otro canal",
  unassigned: "Sin asignar",
};

function formatOriginChannel(channel) {
  return CHANNEL_LABELS[channel] || channel || "Sin asignar";
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

const quickPills = computed(() => {
  const all = clients.value || [];
  const withDebt = all.filter((c) => (c.pendingBalance || 0) > 0).length;
  const upToDate = all.length - withDebt;
  return [
    { label: "Todos", value: "all", count: all.length },
    { label: "Con deuda", value: "with_debt", count: withDebt },
    { label: "Al día", value: "up_to_date", count: upToDate },
  ];
});

const displayedClients = computed(() => {
  if (debtFilter.value === "with_debt") {
    return filteredClients.value.filter((c) => (c.pendingBalance || 0) > 0);
  }
  if (debtFilter.value === "up_to_date") {
    return filteredClients.value.filter((c) => (c.pendingBalance || 0) <= 0);
  }
  return filteredClients.value;
});

const hasActiveFilters = computed(
  () => debtFilter.value !== "all" || searchQuery.value.trim().length > 0
);

function setDebtFilter(filterValue) {
  debtFilter.value = filterValue;
}

function clearSearch() {
  searchQuery.value = "";
}

function clearAllFilters() {
  debtFilter.value = "all";
  searchQuery.value = "";
}

const originChannelBreakdown = computed(() => {
  const map = {};
  (clients.value || []).forEach((c) => {
    const ch = c.originChannel || "unassigned";
    if (!map[ch]) {
      map[ch] = {
        channel: ch,
        label: formatOriginChannel(ch),
        count: 0,
        totalSales: 0,
      };
    }
    map[ch].count += 1;
    map[ch].totalSales += Number(c.totalPurchases || 0);
  });
  return Object.values(map)
    .filter((row) => row.channel !== "unassigned" || row.count > 0)
    .sort((a, b) => b.totalSales - a.totalSales);
});

async function fetchPromoMilestones() {
  const businessId = route.params.businessId || businessStore.business?.id;
  if (!businessId) return;
  try {
    const q = query(
      collection(db, "businesses", businessId, "promoMilestones"),
      orderBy("createdAt", "desc")
    );
    const snap = await getDocs(q);
    promoMilestones.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    console.warn("⚠️ Error cargando promociones:", err);
  }
}

function openPromoModal() {
  promoForm.value = { title: "", channel: "whatsapp", isPaid: false, cost: null };
  showPromoModal.value = true;
}

async function submitPromo() {
  const businessId = route.params.businessId || businessStore.business?.id;
  if (!businessId || !promoForm.value.title.trim()) return;

  if (promoForm.value.isPaid) {
    await accountsBalanceStore.loadFromDailySummary().catch(() => {});
    if (!accountsBalanceStore.openingTransaction) {
      warning("Debes aperturar la caja del día antes de registrar un gasto de promoción.");
      return;
    }
    showPromoModal.value = false;
    router.push({
      path: `/business/${businessId}/basicAccountingRecordsBook`,
      query: {
        type: "expense",
        category: "overhead",
        prefillName: `Promoción (${formatOriginChannel(promoForm.value.channel)}): ${promoForm.value.title.trim()}`,
        prefillAmount: promoForm.value.cost ? String(promoForm.value.cost) : "",
      },
    });
    return;
  }

  savingPromo.value = true;
  try {
    await addDoc(collection(db, "businesses", businessId, "promoMilestones"), {
      title: promoForm.value.title.trim(),
      channel: promoForm.value.channel,
      cost: 0,
      createdAt: serverTimestamp(),
    });
    success("Promoción orgánica registrada correctamente");
    showPromoModal.value = false;
    await fetchPromoMilestones();
  } catch (err) {
    warning("Error al guardar promoción: " + err.message);
  } finally {
    savingPromo.value = false;
  }
}

onMounted(async () => {
  await Promise.all([fetchAllClients(), fetchPromoMilestones()]);
});

function openCreateModal() {
  showCreateModal.value = true;
}

async function handleClientCreated() {
  success("Cliente creado correctamente");
  await fetchAllClients();
}

async function handleClientUpdated() {
  success("Cliente actualizado correctamente");
  await fetchAllClients();
}

function goToClientDetails(client) {
  router.push({
    name: "ClientDetails",
    params: { clientId: client.uuid },
  });
}
</script>
