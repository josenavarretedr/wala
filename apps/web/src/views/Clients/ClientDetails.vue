<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header class="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-wala-divider">
      <div class="min-w-0 flex-1">
        <router-link
          :to="{ name: 'ClientsDashboard', params: { businessId: route.params.businessId } }"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Clientes</span>
        </router-link>

        <div v-if="loading && !client" class="mt-2 space-y-2.5">
          <div class="h-8 w-56 max-w-full bg-wala-muted rounded animate-pulse"></div>
          <div class="h-5 w-72 max-w-full bg-wala-muted rounded animate-pulse"></div>
        </div>

        <template v-else-if="client">
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em] truncate">
            {{ client.name }}
          </h1>

          <!-- Chips uniformes de identidad y contexto -->
          <div class="flex flex-wrap items-center gap-2 mt-2.5">
            <span
              v-if="(client.pendingBalance || 0) > 0"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-wala-out-soft text-wala-out border border-wala-out/25"
            >
              <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
              <span>Con Deuda</span>
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-wala-in-soft text-wala-in border border-wala-in/25"
            >
              <Check class="w-3.5 h-3.5 shrink-0" />
              <span>Al día</span>
            </span>

            <a
              v-if="client.phone && whatsappHref"
              :href="whatsappHref"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-wala-in-soft text-wala-in border border-wala-in/25 hover:bg-wala-in/15 transition-colors tabular-nums wala-focus"
            >
              <Phone class="w-3.5 h-3.5 shrink-0" />
              <span>{{ formatPhone(client.phone) }}</span>
            </a>

            <span
              v-if="client.dni"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono font-medium bg-wala-surface text-wala-ink-secondary border border-wala-divider tabular-nums"
            >
              <CreditCard class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" />
              <span>{{ client.dni }}</span>
            </span>

            <span
              v-if="client.isKeyClient"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-wala-highlight text-wala-ink border border-wala-divider"
            >
              <Star class="w-3.5 h-3.5 text-wala-primary shrink-0" />
              <span>Cliente clave</span>
            </span>

            <span
              v-if="client.originChannel"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-wala-surface text-wala-ink-secondary border border-wala-divider"
            >
              <Megaphone class="w-3.5 h-3.5 text-wala-system shrink-0" />
              <span>
                {{ formatOriginChannel(client.originChannel) }}{{ client.originDetail ? ` · ${client.originDetail}` : "" }}
              </span>
            </span>
          </div>

          <!-- Caja editorial de notas -->
          <div
            v-if="client.notes"
            class="mt-3 bg-wala-quote border border-wala-divider rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-wala-ink flex items-start gap-2"
          >
            <Notes class="w-4 h-4 text-wala-ink-secondary shrink-0 mt-0.5" />
            <span>{{ client.notes }}</span>
          </div>
        </template>
      </div>

      <!-- Acciones de la ficha -->
      <div
        v-if="client && !loading"
        class="flex items-center gap-2.5 shrink-0"
      >
        <button
          type="button"
          @click="openEditModal"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <EditPencil class="w-4 h-4" />
          <span>Editar</span>
        </button>
        <button
          type="button"
          @click="openDeleteModal"
          class="min-h-[44px] px-4 rounded-xl border border-wala-out/40 bg-wala-surface hover:bg-wala-out-soft text-wala-out text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <Trash class="w-4 h-4" />
          <span>Eliminar</span>
        </button>
      </div>
    </header>

    <!-- Estado de Carga -->
    <div v-if="loading && !client" class="space-y-5">
      <AppSkeleton variant="card" />
      <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5">
        <AppSkeleton variant="rows" :rows="4" />
      </div>
    </div>

    <!-- Error state -->
    <div
      v-else-if="error && !loading"
      class="bg-wala-surface border border-wala-divider rounded-xl p-8 text-center max-w-md mx-auto space-y-3"
    >
      <WarningTriangle class="w-10 h-10 text-wala-out mx-auto" />
      <h3 class="font-display text-lg font-bold text-wala-ink">
        Error al cargar cliente
      </h3>
      <p class="text-sm text-wala-ink-secondary">{{ error }}</p>
      <button
        type="button"
        @click="goBack"
        class="min-h-[44px] px-4 rounded-xl bg-wala-ink text-white text-sm font-semibold transition-colors wala-focus"
      >
        Volver a Clientes
      </button>
    </div>

    <!-- Contenido principal -->
    <template v-else-if="client">
      <!-- Control segmentado editorial -->
      <div
        role="tablist"
        aria-label="Secciones del cliente"
        class="inline-flex bg-wala-surface border border-wala-divider rounded-xl p-1"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="currentTab === 'resumen'"
          @click="currentTab = 'resumen'"
          :class="[
            'min-h-[38px] px-4 rounded-lg text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors wala-focus',
            currentTab === 'resumen'
              ? 'bg-wala-ink text-white font-semibold'
              : 'text-wala-ink-muted hover:text-wala-ink font-medium'
          ]"
        >
          <StatsReport class="w-4 h-4 shrink-0" />
          <span>Resumen</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="currentTab === 'transacciones'"
          @click="currentTab = 'transacciones'"
          :class="[
            'min-h-[38px] px-4 rounded-lg text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors wala-focus',
            currentTab === 'transacciones'
              ? 'bg-wala-ink text-white font-semibold'
              : 'text-wala-ink-muted hover:text-wala-ink font-medium'
          ]"
        >
          <List class="w-4 h-4 shrink-0" />
          <span>Transacciones</span>
        </button>
      </div>

      <!-- Contenido con único Transition wala-fade -->
      <Transition name="wala-fade" mode="out-in">
        <div v-if="currentTab === 'resumen'" key="resumen">
          <ClientStats :financial-stats="financialStats" />
        </div>
        <div v-else key="transacciones">
          <ClientTransactionsList
            :transactions="transactions"
            :loading="loading"
          />
        </div>
      </Transition>
    </template>

    <!-- Modal de edición -->
    <EditClientModal
      v-if="client"
      :is-open="showEditModal"
      :client="client"
      @close="showEditModal = false"
      @updated="handleClientUpdated"
    />

    <!-- Modal Editorial Confirmar Eliminación -->
    <Teleport to="body">
      <div
        v-if="showDeleteModal && client"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/40"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-client-title"
        @click.self="closeDeleteModal"
      >
        <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 wala-slide">
          <div class="space-y-1.5">
            <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-out-soft text-wala-out">
              Desactivar cliente
            </span>
            <h3 id="delete-client-title" class="font-display text-lg font-bold text-wala-ink">
              ¿Eliminar a {{ client.name }}?
            </h3>
            <p class="text-xs sm:text-sm text-wala-ink-secondary">
              Esta acción marcará al cliente como inactivo y regresarás al listado de clientes.
            </p>
          </div>

          <div class="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              @click="closeDeleteModal"
              :disabled="isDeleting"
              class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors disabled:opacity-50 wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="isDeleting"
              @click="confirmDelete"
              class="min-h-[44px] px-4 rounded-xl bg-wala-out hover:bg-wala-out/90 text-white text-sm font-semibold disabled:opacity-50 transition-colors wala-focus"
            >
              {{ isDeleting ? "Eliminando..." : "Eliminar cliente" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Check,
  CreditCard,
  EditPencil,
  List,
  Megaphone,
  NavArrowLeft,
  Notes,
  Phone,
  Star,
  StatsReport,
  Trash,
  WarningTriangle,
} from "@iconoir/vue";
import { useClientDetails, useClients } from "@/composables/useClients";
import { useToast } from "@/composables/useToast";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import ClientStats from "@/components/Clients/ClientStats.vue";
import ClientTransactionsList from "@/components/Clients/ClientTransactionsList.vue";
import EditClientModal from "@/components/Clients/EditClientModal.vue";

const route = useRoute();
const router = useRouter();
const { success, warning } = useToast();

const clientId = computed(() => route.params.clientId);

const {
  client,
  transactions,
  loading,
  error,
  financialStats,
  getWhatsAppLink,
  initialize,
} = useClientDetails(clientId.value);

const { deleteClient } = useClients();

const currentTab = ref("resumen");
const showEditModal = ref(false);
const showDeleteModal = ref(false);
const isDeleting = ref(false);

const whatsappHref = computed(() => {
  if (!client.value?.phone) return null;
  return getWhatsAppLink(client.value.phone, `Hola ${client.value.name}`);
});

onMounted(async () => {
  await initialize();
});

function goBack() {
  router.push({
    name: "ClientsDashboard",
    params: { businessId: route.params.businessId },
  });
}

function openEditModal() {
  showEditModal.value = true;
}

function openDeleteModal() {
  showDeleteModal.value = true;
}

function closeDeleteModal() {
  if (!isDeleting.value) {
    showDeleteModal.value = false;
  }
}

async function confirmDelete() {
  if (!client.value) return;
  isDeleting.value = true;
  try {
    await deleteClient(client.value.uuid);
    showDeleteModal.value = false;
    success("Cliente eliminado correctamente");
    router.push({
      name: "ClientsDashboard",
      params: { businessId: route.params.businessId },
    });
  } catch (err) {
    console.error("❌ Error al eliminar cliente:", err);
    warning("Error al eliminar el cliente: " + err.message);
  } finally {
    isDeleting.value = false;
  }
}

async function handleClientUpdated() {
  success("Cliente actualizado correctamente");
  await initialize();
}

function formatOriginChannel(channel) {
  const labels = {
    whatsapp: "WhatsApp",
    instagram: "Instagram",
    tiktok: "TikTok",
    referral: "Recomendación",
    walk_in: "Local",
    other: "Otro canal",
  };
  return labels[channel] || channel;
}

function formatPhone(phone) {
  if (!phone) return "";
  const clean = String(phone).replace(/\D/g, "");
  if (clean.length === 9) {
    return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6)}`;
  }
  return phone;
}
</script>
