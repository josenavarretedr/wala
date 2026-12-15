<template>
  <!-- Modal de Feedback con estilo Editorial Serena -->
  <Transition name="fade">
    <div
      v-if="modelValue"
      class="fixed inset-0 bg-wala-ink/40 flex items-center justify-center z-[60] p-4"
      @click.self="$emit('update:modelValue', false)"
    >
      <div
        class="wala-slide w-full max-w-md bg-wala-surface rounded-xl border border-wala-divider p-5 sm:p-6"
      >
        <!-- Header del modal -->
        <div class="flex items-center gap-3 mb-4">
          <div
            class="w-10 h-10 bg-wala-primary-soft rounded-lg flex items-center justify-center shrink-0"
          >
            <Megaphone class="w-5 h-5 text-wala-primary" />
          </div>
          <div>
            <h3 class="font-display text-lg font-bold text-wala-ink">
              Reportar un problema
            </h3>
            <p class="text-xs text-wala-ink-muted">
              Cuéntanos qué ha pasado o envía tu feedback
            </p>
          </div>
        </div>

        <!-- Formulario -->
        <form @submit.prevent="handleSubmit" class="space-y-4">
          <!-- Nombre -->
          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1.5">
              Nombre (opcional)
            </label>
            <input
              v-model="form.name"
              type="text"
              data-preserve-case="true"
              class="w-full px-3.5 py-2.5 bg-wala-paper border border-wala-divider rounded-lg text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
              placeholder="Tu nombre"
            />
          </div>

          <!-- Email -->
          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1.5">
              Email (opcional)
            </label>
            <input
              v-model="form.email"
              type="email"
              data-preserve-case="true"
              class="w-full px-3.5 py-2.5 bg-wala-paper border border-wala-divider rounded-lg text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors"
              placeholder="tu@email.com"
            />
          </div>

          <!-- Mensaje -->
          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1.5">
              Mensaje <span class="text-wala-primary">*</span>
            </label>
            <textarea
              v-model="form.message"
              rows="4"
              data-preserve-case="true"
              class="w-full px-3.5 py-2.5 bg-wala-paper border border-wala-divider rounded-lg text-sm text-wala-ink focus:border-wala-primary wala-focus transition-colors resize-none"
              placeholder="Describe el problema o envía tu feedback..."
              required
            ></textarea>
          </div>

          <!-- Botones -->
          <div class="flex gap-3 pt-2">
            <button
              type="button"
              @click="$emit('update:modelValue', false)"
              class="flex-1 min-h-[44px] px-4 text-sm font-semibold text-wala-ink border border-wala-divider bg-wala-surface rounded-xl hover:bg-wala-muted transition-colors wala-focus"
            >
              Cancelar
            </button>
            <button
              type="submit"
              :disabled="!form.message || isSubmitting"
              class="flex-1 min-h-[44px] px-4 text-sm font-semibold text-white bg-wala-primary rounded-xl hover:bg-wala-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed wala-focus"
            >
              {{ isSubmitting ? "Enviando..." : "Enviar" }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { ref, reactive, watch } from "vue";
import { Megaphone } from "@iconoir/vue";
import { useAuthStore } from "@/stores/authStore";
import * as Sentry from "@sentry/vue";

const authStore = useAuthStore();

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true,
  },
});

const emit = defineEmits(["update:modelValue"]);

const isSubmitting = ref(false);

const form = reactive({
  name: "",
  email: "",
  message: "",
});

// Pre-llenar datos del usuario cuando se abre el modal
watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen && authStore.user) {
      form.name = authStore.user.displayName || "";
      form.email = authStore.user.email || "";
    }
  }
);

const handleSubmit = async () => {
  if (!form.message) return;

  isSubmitting.value = true;

  try {
    const feedbackData = {
      message: form.message,
    };

    if (form.name) {
      feedbackData.name = form.name;
    }
    if (form.email) {
      feedbackData.email = form.email;
    }

    await Sentry.captureFeedback(feedbackData);

    // Solo limpiar el mensaje
    form.message = "";

    // Cerrar modal
    emit("update:modelValue", false);

    // Notificación de éxito
    alert("¡Gracias por tu feedback! Lo hemos recibido correctamente.");
  } catch (error) {
    console.error("Error al enviar feedback:", error);
    alert("Hubo un error al enviar el feedback. Por favor, intenta de nuevo.");
  } finally {
    isSubmitting.value = false;
  }
};
</script>

<style scoped>
/* Transición para el modal */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.fade-enter-active > div,
.fade-leave-active > div {
  transition: transform 0.3s ease;
}

.fade-enter-from > div,
.fade-leave-to > div {
  transform: scale(0.95);
}
</style>
