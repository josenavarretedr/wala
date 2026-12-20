<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        {{ isClientRequired ? "Asignar Cliente" : "Cliente (Opcional)" }}
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        {{
          isClientRequired
            ? (transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY'
                ? "Para ventas con delivery es necesario registrar un cliente y dirección de entrega"
                : "Para pagos parciales es necesario registrar el cliente")
            : "Puedes vincular esta venta a un cliente específico"
        }}
      </p>
    </div>

    <!-- Cliente Anónimo (solo si no es requerido) -->
    <div v-if="!isClientRequired" class="max-w-lg mx-auto">
      <button
        type="button"
        @click="selectAnonymousClient"
        :class="[
          'w-full p-4 rounded-xl transition-colors flex items-center justify-between wala-focus',
          isAnonymousSelected
            ? 'border-2 border-wala-ink bg-wala-quote'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-ink/30',
        ]"
      >
        <div class="flex items-center gap-3">
          <div
            :class="[
              'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
              isAnonymousSelected ? 'border-wala-ink' : 'border-wala-divider',
            ]"
          >
            <div
              v-if="isAnonymousSelected"
              class="w-2.5 h-2.5 rounded-full bg-wala-ink"
            ></div>
          </div>
          <div class="text-left">
            <div class="font-semibold text-sm text-wala-ink">Cliente Anónimo</div>
            <div class="text-xs text-wala-ink-muted">
              Venta sin cliente registrado
            </div>
          </div>
        </div>
        <User class="w-5 h-5 text-wala-ink-muted" />
      </button>
    </div>

    <!-- Búsqueda de Cliente -->
    <div
      v-if="!selectedClient || isAnonymousSelected"
      class="max-w-lg mx-auto space-y-4"
    >
      <div class="relative">
        <div
          class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none"
        >
          <Search class="w-4 h-4 text-wala-ink-muted" />
        </div>
        <input
          v-model="searchQuery"
          type="text"
          data-preserve-case="true"
          placeholder="Buscar cliente por nombre, RUC/DNI o teléfono..."
          class="w-full pl-10 pr-10 py-3 rounded-xl border border-wala-divider bg-wala-surface text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
          @input="handleSearch"
        />
        <div
          v-if="searchQuery"
          class="absolute inset-y-0 right-0 pr-3 flex items-center"
        >
          <button
            type="button"
            @click="clearSearch"
            class="text-wala-ink-muted hover:text-wala-ink p-1 rounded-lg wala-focus"
          >
            <Xmark class="w-4 h-4" />
          </button>
        </div>
      </div>

      <!-- Loading -->
      <div v-if="loading" class="text-center py-4">
        <div
          class="inline-block wala-spin rounded-full h-7 w-7 border-2 border-wala-system border-t-transparent"
        ></div>
        <p class="text-sm text-wala-ink-secondary mt-2">Buscando clientes...</p>
      </div>

      <!-- Resultados de búsqueda -->
      <div
        v-else-if="searchQuery && filteredClients.length > 0"
        class="bg-wala-surface border border-wala-divider rounded-xl divide-y divide-wala-divider max-h-64 overflow-y-auto"
      >
        <button
          type="button"
          v-for="client in filteredClients"
          :key="client.uuid"
          @click="selectClient(client)"
          :class="[
            'w-full p-3.5 transition-colors flex items-center justify-between wala-focus',
            selectedClient?.uuid === client.uuid
              ? 'bg-wala-system-soft/60'
              : 'hover:bg-wala-paper',
          ]"
        >
          <div class="flex items-center gap-3 min-w-0">
            <div
              :class="[
                'w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0',
                selectedClient?.uuid === client.uuid
                  ? 'border-wala-system'
                  : 'border-wala-divider',
              ]"
            >
              <div
                v-if="selectedClient?.uuid === client.uuid"
                class="w-2.5 h-2.5 rounded-full bg-wala-system"
              ></div>
            </div>
            <div class="text-left min-w-0">
              <div class="font-semibold text-sm text-wala-ink truncate">{{ client.name }}</div>
              <div class="flex items-center gap-2 text-xs text-wala-ink-muted mt-0.5 flex-wrap tabular-nums">
                <span v-if="client.rucOrDni" class="font-medium text-wala-system">DNI/RUC: {{ client.rucOrDni }}</span>
                <span v-if="client.phone">Tel: {{ client.phone }}</span>
              </div>
              <div
                v-if="client.pendingBalance > 0"
                class="text-xs text-wala-primary font-medium mt-0.5 tabular-nums"
              >
                Deuda: S/ {{ client.pendingBalance.toFixed(2) }}
              </div>
            </div>
          </div>
          <NavArrowRight class="w-4 h-4 text-wala-ink-muted shrink-0" />
        </button>
      </div>

      <!-- Sin resultados -->
      <div
        v-else-if="searchQuery && filteredClients.length === 0 && !loading"
        class="text-center py-6"
      >
        <Group class="w-12 h-12 mx-auto text-wala-ink-muted/60" />
        <p class="text-wala-ink-secondary font-medium mt-3">No se encontraron clientes</p>
        <p class="text-xs text-wala-ink-muted mt-1">
          Intenta con otro término o crea uno nuevo
        </p>
      </div>

      <!-- Botón crear nuevo cliente -->
      <button
        type="button"
        @click="openCreateClientModal"
        class="w-full p-3.5 rounded-xl border border-dashed border-wala-divider bg-wala-surface hover:border-wala-system hover:bg-wala-system-soft/40 transition-colors flex items-center justify-center gap-2 text-wala-ink-secondary hover:text-wala-system wala-focus"
      >
        <Plus class="w-4 h-4" />
        <span class="font-medium text-sm">Crear Nuevo Cliente</span>
        <span
          v-if="!isPremium"
          class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-wala-primary text-white text-xs font-semibold rounded-full"
        >
          <BrightCrown class="w-3.5 h-3.5" />
          Pro
        </span>
      </button>
    </div>

    <!-- Cliente seleccionado -->
    <div v-if="selectedClient && !isAnonymousSelected" class="max-w-lg mx-auto">
      <div class="bg-wala-system-soft/50 p-4 rounded-xl border-2 border-wala-system">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-10 h-10 rounded-full bg-wala-system flex items-center justify-center text-white font-display font-bold shrink-0"
            >
              {{ selectedClient.name.charAt(0).toUpperCase() }}
            </div>
            <div class="min-w-0">
              <div class="font-semibold text-wala-ink truncate">
                {{ selectedClient.name }}
              </div>
              <div class="flex items-center gap-2 text-xs text-wala-ink-secondary flex-wrap tabular-nums mt-0.5">
                <span v-if="selectedClient.rucOrDni" class="font-medium text-wala-system">DNI/RUC: {{ selectedClient.rucOrDni }}</span>
                <span v-if="selectedClient.phone">Tel: {{ selectedClient.phone }}</span>
              </div>
              <div
                v-if="selectedClient.pendingBalance > 0"
                class="text-xs text-wala-primary font-medium mt-1 tabular-nums"
              >
                Deuda actual: S/ {{ selectedClient.pendingBalance.toFixed(2) }}
              </div>
            </div>
          </div>
          <button
            type="button"
            @click="clearSelectedClient"
            class="text-wala-ink-muted hover:text-wala-ink p-1.5 rounded-lg wala-focus shrink-0"
          >
            <Xmark class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- Dirección de Envío (solo si es DELIVERY y se seleccionó un cliente no anónimo) -->
    <div v-if="transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY' && selectedClient && !isAnonymousSelected" class="max-w-lg mx-auto space-y-2 mt-4">
      <label class="block text-sm font-semibold text-wala-ink">
        Dirección de Envío / Ubicación de Entrega <span class="text-wala-out">*</span>
      </label>
      <div class="relative">
        <textarea
          v-model="deliveryAddress"
          rows="3"
          data-preserve-case="true"
          placeholder="Ingresa la dirección detallada o indicaciones de entrega para el motorizado..."
          class="w-full px-3.5 py-2.5 border border-wala-divider bg-wala-surface rounded-xl focus:border-wala-primary wala-focus transition-colors text-base sm:text-sm font-medium text-wala-ink"
          @input="syncDeliveryAddress"
        ></textarea>
      </div>
      <p class="text-xs text-wala-ink-muted">
        Esta dirección será compartida con la información del servicio de entrega.
      </p>
    </div>

    <!-- Validación para cliente requerido -->
    <div v-if="isClientRequired && !selectedClient" class="max-w-lg mx-auto">
      <div class="bg-wala-quote border border-wala-divider p-4 rounded-xl">
        <div class="flex items-start gap-3">
          <WarningTriangle class="w-5 h-5 text-wala-primary shrink-0 mt-0.5" />
          <p class="text-sm text-wala-ink-secondary">
            <span class="font-semibold text-wala-ink">Atención:</span>
            {{
              transactionStore.transactionToAdd.value.salesChannel === 'DELIVERY'
                ? "Debes seleccionar un cliente para continuar con una venta de delivery."
                : "Debes seleccionar un cliente para continuar con un pago parcial."
            }}
          </p>
        </div>
      </div>
    </div>

    <!-- Modal Crear Cliente -->
    <Teleport to="body">
      <div
        v-if="showCreateModal"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/50 backdrop-blur-sm"
        @click.self="closeCreateClientModal"
      >
        <div
          class="bg-wala-surface border border-wala-divider rounded-xl shadow-lg max-w-md w-full p-6 space-y-4"
        >
          <div class="flex items-center justify-between">
            <h2 class="font-display text-xl font-bold text-wala-ink">Nuevo Cliente</h2>
            <button
              type="button"
              @click="closeCreateClientModal"
              class="text-wala-ink-muted hover:text-wala-ink p-1 rounded-lg wala-focus"
            >
              <Xmark class="w-5 h-5" />
            </button>
          </div>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Nombre completo <span class="text-wala-out">*</span>
              </label>
              <input
                ref="nameInputRef"
                v-model="newClient.name"
                type="text"
                data-preserve-case="true"
                placeholder="Ej: Juan Pérez"
                class="w-full px-3.5 py-2.5 rounded-xl border border-wala-divider bg-wala-paper text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
                @keydown.enter.prevent="handleEnterInName"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                RUC o DNI (opcional)
              </label>
              <input
                v-model="newClient.rucOrDni"
                type="text"
                placeholder="Ej: 20601234567 / 45678901"
                maxlength="11"
                class="w-full px-3.5 py-2.5 rounded-xl border border-wala-divider bg-wala-paper text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Teléfono (opcional)
              </label>
              <input
                ref="phoneInputRef"
                v-model="newClient.phone"
                type="tel"
                placeholder="Ej: 999888777"
                class="w-full px-3.5 py-2.5 rounded-xl border border-wala-divider bg-wala-paper text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
                @keydown.enter.prevent="handleEnterInPhone"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                ¿Cómo nos conoció? (opcional)
              </label>
              <select
                v-model="newClient.originChannel"
                class="w-full px-3.5 py-2.5 rounded-xl border border-wala-divider bg-wala-paper text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
              >
                <option value="">Sin especificar</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="referral">Recomendación</option>
                <option value="walk_in">Local / Pasaba por aquí</option>
                <option value="other">Otro</option>
              </select>
            </div>
          </div>

          <div v-if="createError" class="text-sm text-wala-out">
            {{ createError }}
          </div>

          <div class="flex gap-3 pt-2">
            <button
              type="button"
              @click="closeCreateClientModal"
              class="flex-1 px-4 py-2.5 rounded-xl border border-wala-divider text-wala-ink hover:bg-wala-paper transition-colors text-sm font-medium wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              @click="createNewClient"
              :disabled="!newClient.name || creatingClient"
              class="flex-1 px-4 py-2.5 rounded-xl bg-wala-primary text-white hover:bg-wala-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-semibold wala-focus"
            >
              {{ creatingClient ? "Creando..." : "Crear Cliente" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useClientStore } from "@/stores/clientStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useBusinessStore } from "@/stores/businessStore";
import { ANONYMOUS_CLIENT_ID } from "@/types/client";
import {
  isClientRequiredForIncome,
  resolveIncomeClient,
  searchEntitiesByTokens,
} from "@/domain/transactions/transferAndEntityDomain";
import { useToast } from "@/composables/useToast";
import { useRoute } from "vue-router";
import { useSubscription } from "@/composables/useSubscription";
import { BrightCrown, User, Search, Xmark, NavArrowRight, Group, Plus, WarningTriangle } from "@iconoir/vue";

const route = useRoute();
const { isPremium } = useSubscription();
const { premium } = useToast();

const clientStore = useClientStore();
const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();

// Estado local
const searchQuery = ref("");
const selectedClient = ref(null);
const loading = ref(false);
const showCreateModal = ref(false);
const creatingClient = ref(false);
const createError = ref("");
const deliveryAddress = ref(transactionStore.transactionToAdd.value.deliveryAddress || "");

const newClient = ref({
  name: "",
  rucOrDni: "",
  phone: "",
});

const nameInputRef = ref(null);
const phoneInputRef = ref(null);

// Computed delegados al dominio puro
const clientRequirement = computed(() =>
  isClientRequiredForIncome(transactionStore.transactionToAdd.value)
);

const isClientRequired = computed(() => clientRequirement.value.required);

const isAnonymousSelected = computed(() => {
  return (
    !selectedClient.value || selectedClient.value.uuid === ANONYMOUS_CLIENT_ID
  );
});

const filteredClients = computed(() => {
  return searchEntitiesByTokens(clientStore.activeClients, searchQuery.value, [
    "name",
    "phone",
    "rucOrDni",
  ]);
});

// Functions
async function handleSearch() {
  loading.value = true;
  await new Promise((resolve) => setTimeout(resolve, 300));
  loading.value = false;
}

function selectAnonymousClient() {
  selectedClient.value = {
    uuid: ANONYMOUS_CLIENT_ID,
    name: "Cliente Anónimo",
    rucOrDni: null,
  };
  searchQuery.value = "";
  transactionStore.setClientInfo(ANONYMOUS_CLIENT_ID, "Cliente Anónimo", null);
}

function selectClient(client) {
  selectedClient.value = client;
  const resolved = resolveIncomeClient(transactionStore.transactionToAdd.value, client);
  transactionStore.setClientInfo(resolved.clientId, resolved.clientName, resolved.clientRucOrDni);
  searchQuery.value = "";

  // Si el cliente tiene dirección guardada, pre-cargarla
  if (resolved.deliveryAddress !== (transactionStore.transactionToAdd.value.deliveryAddress || "")) {
    deliveryAddress.value = resolved.deliveryAddress;
    transactionStore.transactionToAdd.value.deliveryAddress = resolved.deliveryAddress;
  }
}

function clearSelectedClient() {
  selectedClient.value = null;
  transactionStore.setClientInfo(null, null, null);
  deliveryAddress.value = "";
  transactionStore.transactionToAdd.value.deliveryAddress = "";

  if (!isClientRequired.value) {
    selectAnonymousClient();
  }
}

function clearSearch() {
  searchQuery.value = "";
}

let addressDebounceTimer = null;

function syncDeliveryAddress() {
  transactionStore.transactionToAdd.value.deliveryAddress = deliveryAddress.value;

  // Persistir en el perfil de cliente con debounce de 1 segundo
  if (selectedClient.value && selectedClient.value.uuid !== ANONYMOUS_CLIENT_ID) {
    if (addressDebounceTimer) clearTimeout(addressDebounceTimer);
    addressDebounceTimer = setTimeout(async () => {
      try {
        await clientStore.updateClient(selectedClient.value.uuid, { address: deliveryAddress.value });
        console.log("✅ Dirección del cliente guardada en perfil");
      } catch (err) {
        console.warn("⚠️ No se pudo guardar la dirección en el perfil del cliente:", err);
      }
    }, 1000);
  }
}

function openCreateClientModal() {
  if (!isPremium.value) {
    premium("Gestionada tus clientes.", {
      actionLink: {
        text: "Actualiza a Wala Pro",
        route: `/business/${route.params.businessId}/pro`,
      },
    });
    return;
  }

  showCreateModal.value = true;
  createError.value = "";
  setTimeout(() => {
    nameInputRef.value?.focus();
  }, 100);
}

function handleEnterInName() {
  phoneInputRef.value?.focus();
}

function handleEnterInPhone() {
  if (newClient.value.name && !creatingClient.value) {
    createNewClient();
  }
}

function closeCreateClientModal() {
  showCreateModal.value = false;
  newClient.value = { name: "", rucOrDni: "", phone: "", originChannel: "" };
  createError.value = "";
}

async function createNewClient() {
  if (!newClient.value.name) {
    createError.value = "El nombre es requerido";
    return;
  }

  creatingClient.value = true;
  createError.value = "";

  try {
    const client = await clientStore.createClient(newClient.value);
    selectClient(client);
    closeCreateClientModal();
  } catch (error) {
    console.error("Error creando cliente:", error);
    createError.value = "Error al crear el cliente. Inténtalo de nuevo.";
  } finally {
    creatingClient.value = false;
  }
}

// Lifecycle
onMounted(async () => {
  loading.value = true;

  // Cargar clientes del negocio
  const businessId = businessStore.getBusinessId;
  if (businessId) {
    await clientStore.fetchClients(businessId);
  }

  // Si es requerido, validar o limpiar
  if (isClientRequired.value) {
    if (isAnonymousSelected.value) {
      selectedClient.value = null;
      transactionStore.setClientInfo(null, null, null);
    } else {
      const tx = transactionStore.transactionToAdd.value;
      if (tx.clientId) {
        const storedClient = clientStore.activeClients.find(c => c.uuid === tx.clientId);
        if (storedClient) {
          selectedClient.value = storedClient;
        }
      }
    }
  } else {
    // Si ya hay un cliente seleccionado en el store, restaurarlo en selectedClient
    const tx = transactionStore.transactionToAdd.value;
    if (tx.clientId && tx.clientId !== ANONYMOUS_CLIENT_ID) {
      const storedClient = clientStore.activeClients.find(c => c.uuid === tx.clientId);
      if (storedClient) {
        selectedClient.value = storedClient;
      }
    } else {
      selectAnonymousClient();
    }
  }

  deliveryAddress.value = transactionStore.transactionToAdd.value.deliveryAddress || "";
  loading.value = false;
});

// Validar que si es requerido, DEBE tener un cliente real
watch(isClientRequired, (isRequired) => {
  if (isRequired && isAnonymousSelected.value) {
    selectedClient.value = null;
    transactionStore.setClientInfo(null, null);
  }
});
</script>

<style scoped>
/* Scrollbar personalizado */
.max-h-64::-webkit-scrollbar {
  width: 6px;
}

.max-h-64::-webkit-scrollbar-track {
  background: #f1f1f1;
  border-radius: 10px;
}

.max-h-64::-webkit-scrollbar-thumb {
  background: #888;
  border-radius: 10px;
}

.max-h-64::-webkit-scrollbar-thumb:hover {
  background: #555;
}
</style>
