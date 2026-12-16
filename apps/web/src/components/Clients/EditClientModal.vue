<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-wala-ink/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-client-title"
      @click.self="closeModal"
    >
      <div
        class="bg-wala-surface border border-wala-divider rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto wala-sheet sm:wala-slide"
      >
        <!-- Header -->
        <div
          class="sticky top-0 z-10 bg-wala-surface border-b border-wala-divider px-5 py-4 flex items-center justify-between"
        >
          <div class="flex items-center gap-2.5">
            <EditPencil class="w-5 h-5 text-wala-ink shrink-0" />
            <h3 id="edit-client-title" class="font-display text-xl font-bold text-wala-ink">
              Editar Cliente
            </h3>
          </div>
          <button
            type="button"
            @click="closeModal"
            aria-label="Cerrar modal"
            class="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted inline-flex items-center justify-center transition-colors wala-focus"
          >
            <Xmark class="w-5 h-5" />
          </button>
        </div>

        <!-- Form Body -->
        <div class="p-5 space-y-4">
          <!-- Nombre (Requerido) -->
          <div>
            <label for="edit-client-name" class="block text-sm font-medium text-wala-ink mb-1.5">
              Nombre Completo <span class="text-wala-out">*</span>
            </label>
            <input
              id="edit-client-name"
              v-model="formData.name"
              type="text"
              data-preserve-case="true"
              placeholder="Ej: Juan Pérez"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              :class="{ 'border-wala-out bg-wala-out-soft/40': errors.name }"
              @input="errors.name = ''"
            />
            <p v-if="errors.name" class="mt-1 text-xs text-wala-out">
              {{ errors.name }}
            </p>
          </div>

          <!-- Teléfono (Opcional) -->
          <div>
            <label for="edit-client-phone" class="block text-sm font-medium text-wala-ink mb-1.5">
              Teléfono
            </label>
            <div class="flex items-center gap-2">
              <span
                class="min-h-[44px] px-3 rounded-xl bg-wala-paper border border-wala-divider text-sm font-mono font-medium text-wala-ink-secondary inline-flex items-center"
              >
                +51
              </span>
              <input
                id="edit-client-phone"
                v-model="formData.phone"
                type="tel"
                placeholder="987654321"
                maxlength="15"
                class="flex-1 rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted tabular-nums focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>
            <p class="mt-1 text-xs text-wala-ink-muted">
              Formato: 9 dígitos sin espacios
            </p>
          </div>

          <!-- DNI (Opcional) -->
          <div>
            <label for="edit-client-dni" class="block text-sm font-medium text-wala-ink mb-1.5">
              DNI
            </label>
            <input
              id="edit-client-dni"
              v-model="formData.dni"
              type="text"
              inputmode="numeric"
              placeholder="12345678"
              maxlength="8"
              @input="validateDni"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted font-mono tabular-nums focus:border-wala-primary focus:outline-none wala-focus"
            />
            <p class="mt-1 text-xs text-wala-ink-muted">
              Documento de identidad (8 dígitos)
            </p>
          </div>

          <!-- Canal de origen -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="edit-client-channel" class="block text-sm font-medium text-wala-ink mb-1.5">
                ¿Cómo nos conoció?
              </label>
              <select
                id="edit-client-channel"
                v-model="formData.originChannel"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
              >
                <option value="">Sin especificar</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="instagram">Instagram</option>
                <option value="tiktok">TikTok</option>
                <option value="referral">Recomendación / Boca a boca</option>
                <option value="walk_in">Local / Pasaba por aquí</option>
                <option value="other">Otro canal</option>
              </select>
            </div>
            <div>
              <label for="edit-client-detail" class="block text-sm font-medium text-wala-ink mb-1.5">
                Detalle / Campaña
              </label>
              <input
                id="edit-client-detail"
                v-model="formData.originDetail"
                type="text"
                data-preserve-case="true"
                placeholder="Ej: Promo 2x1 / Vecino"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>
          </div>

          <!-- Notas -->
          <div>
            <label for="edit-client-notes" class="block text-sm font-medium text-wala-ink mb-1.5">
              Notas o Preferencias
            </label>
            <textarea
              id="edit-client-notes"
              v-model="formData.notes"
              data-preserve-case="true"
              rows="2"
              placeholder="Preferencias del cliente"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 py-2.5 text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none resize-none wala-focus"
            ></textarea>
          </div>

          <label class="inline-flex items-center gap-2.5 min-h-[44px] text-sm text-wala-ink cursor-pointer">
            <input
              v-model="formData.isKeyClient"
              type="checkbox"
              class="w-4 h-4 rounded border-wala-divider text-wala-primary accent-wala-primary wala-focus"
            />
            <Star class="w-4 h-4 text-wala-primary shrink-0" />
            <span class="font-medium">Cliente clave / frecuente</span>
          </label>

          <!-- Error General -->
          <div
            v-if="errors.general"
            class="bg-wala-out-soft border border-wala-out/30 rounded-xl p-3 text-xs sm:text-sm text-wala-out"
          >
            {{ errors.general }}
          </div>
        </div>

        <!-- Footer Actions -->
        <div
          class="sticky bottom-0 bg-wala-surface border-t border-wala-divider px-5 py-4 flex items-center justify-end gap-3"
        >
          <button
            type="button"
            @click="closeModal"
            :disabled="loading"
            class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed wala-focus"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="handleSubmit"
            :disabled="loading || !isFormValid || !hasChanges"
            class="min-h-[44px] px-5 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2 wala-focus"
          >
            <Refresh v-if="loading" class="w-4 h-4 wala-spin" />
            <Check v-else class="w-4 h-4" />
            <span>{{ loading ? "Guardando..." : "Guardar" }}</span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch } from "vue";
import { Check, EditPencil, Refresh, Star, Xmark } from "@iconoir/vue";
import { useClients } from "@/composables/useClients";

const props = defineProps({
  isOpen: {
    type: Boolean,
    required: true,
  },
  client: {
    type: Object,
    required: true,
  },
});

const emit = defineEmits(["close", "updated"]);

const { updateClient } = useClients();

const loading = ref(false);
const formData = ref({
  name: "",
  phone: "",
  dni: "",
  originChannel: "",
  originDetail: "",
  notes: "",
  isKeyClient: false,
});

const originalData = ref({
  name: "",
  phone: "",
  dni: "",
  originChannel: "",
  originDetail: "",
  notes: "",
  isKeyClient: false,
});

const errors = ref({
  name: "",
  general: "",
});

watch(
  () => props.client,
  (newClient) => {
    if (newClient) {
      const normalized = {
        name: newClient.name || "",
        phone: newClient.phone || "",
        dni: newClient.dni || "",
        originChannel: newClient.originChannel || "",
        originDetail: newClient.originDetail || "",
        notes: newClient.notes || "",
        isKeyClient: Boolean(newClient.isKeyClient),
      };
      formData.value = { ...normalized };
      originalData.value = { ...normalized };
    }
  },
  { immediate: true }
);

function validateDni() {
  if (formData.value.dni) {
    formData.value.dni = formData.value.dni.replace(/\D/g, "").slice(0, 8);
  }
}

const isFormValid = computed(() => {
  return formData.value.name.trim().length > 0;
});

const hasChanges = computed(() => {
  return (
    formData.value.name.trim() !== originalData.value.name ||
    (formData.value.phone?.trim() || "") !== (originalData.value.phone || "") ||
    (formData.value.dni?.trim() || "") !== (originalData.value.dni || "") ||
    (formData.value.originChannel || "") !== (originalData.value.originChannel || "") ||
    (formData.value.originDetail?.trim() || "") !== (originalData.value.originDetail || "") ||
    (formData.value.notes?.trim() || "") !== (originalData.value.notes || "") ||
    Boolean(formData.value.isKeyClient) !== Boolean(originalData.value.isKeyClient)
  );
});

function validateForm() {
  errors.value = { name: "", general: "" };
  let isValid = true;

  if (!formData.value.name.trim()) {
    errors.value.name = "El nombre es obligatorio";
    isValid = false;
  } else if (formData.value.name.trim().length < 2) {
    errors.value.name = "El nombre debe tener al menos 2 caracteres";
    isValid = false;
  }

  return isValid;
}

async function handleSubmit() {
  if (!validateForm() || !hasChanges.value) return;

  loading.value = true;
  errors.value.general = "";

  try {
    await updateClient(props.client.uuid, {
      name: formData.value.name.trim(),
      phone: formData.value.phone.trim() || null,
      dni: formData.value.dni.trim() || null,
      originChannel: formData.value.originChannel || null,
      originDetail: formData.value.originDetail.trim() || null,
      notes: formData.value.notes.trim() || null,
      isKeyClient: Boolean(formData.value.isKeyClient),
    });

    emit("updated", props.client.uuid);
    closeModal();
  } catch (error) {
    console.error("❌ Error al actualizar cliente:", error);
    errors.value.general = error.message || "Error al actualizar el cliente";
  } finally {
    loading.value = false;
  }
}

function closeModal() {
  if (!loading.value) {
    emit("close");
    errors.value = { name: "", general: "" };
  }
}
</script>
