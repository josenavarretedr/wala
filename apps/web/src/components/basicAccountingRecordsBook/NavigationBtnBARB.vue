<template>
  <!-- Navegación editorial -->
  <div class="max-w-2xl mx-auto space-y-1.5">
    <div class="flex flex-row items-stretch gap-3">
      <!-- Botón Atrás (ligero, sin borde grueso) -->
      <button
        type="button"
        @click="flow.prevStep"
        :disabled="flow.isFirstStep"
        :class="[
          'flex-1 min-h-[48px] px-4 rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors wala-focus',
          flow.isFirstStep
            ? 'text-wala-ink-muted opacity-40 cursor-not-allowed'
            : 'text-wala-ink-secondary hover:bg-wala-muted hover:text-wala-ink cursor-pointer',
        ]"
      >
        <ArrowLeft class="w-4 h-4 shrink-0" />
        <span>Atrás</span>
      </button>

      <!-- Botón Finalizar (wala-system) -->
      <button
        v-if="flow.isLastStep"
        id="btn-next"
        type="button"
        @click="finalizarRegistro"
        :disabled="!isNextButtonEnabled || isFinalizando"
        :class="[
          'flex-[2] min-h-[48px] px-4 rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors wala-focus',
          flow.transactionLoading || !isNextButtonEnabled || isFinalizando
            ? 'bg-wala-muted text-wala-ink-muted cursor-not-allowed'
            : 'bg-wala-system hover:bg-wala-system-hover text-white cursor-pointer',
        ]"
      >
        <SpinnerIcon v-if="isFinalizando" size="md" class="shrink-0" />
        <Check v-else class="w-4 h-4 shrink-0" />
        <span>{{ isFinalizando ? "Procesando..." : "Finalizar" }}</span>
      </button>

      <!-- Botón Siguiente (wala-ink) -->
      <button
        v-else
        id="btn-next"
        type="button"
        @click="flow.nextStep"
        :disabled="!isNextButtonEnabled"
        :class="[
          'flex-[2] min-h-[48px] px-4 rounded-xl font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors wala-focus',
          isNextButtonEnabled
            ? 'bg-wala-ink hover:opacity-90 text-white cursor-pointer'
            : 'bg-wala-muted text-wala-ink-muted cursor-not-allowed',
        ]"
      >
        <span>Siguiente</span>
        <ArrowRight class="w-4 h-4 shrink-0" />
      </button>
    </div>

    <!-- Validación táctil visible sin depender de group-hover -->
    <p
      v-if="!isNextButtonEnabled"
      class="text-xs text-wala-ink-muted text-center"
    >
      {{ getValidationMessage() }}
    </p>
  </div>
</template>

<script setup>
import { ArrowLeft, ArrowRight, Check } from "@iconoir/vue";
import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useRouter, useRoute } from "vue-router";
import { useBusinessStore } from "@/stores/businessStore";
import { useAddStockFlowStore } from "@/stores/Inventory/AddStockFlow";
import { ANONYMOUS_CLIENT_ID } from "@/types/client";
import { validateStep } from "@/domain/transactions/validateTransactionDraft";
import { computed, ref, onMounted, onUnmounted } from "vue";
import SpinnerIcon from "@/components/ui/SpinnerIcon.vue";
import { useToast } from "@/composables/useToast";

const flow = useTransactionFlowStore();
const businessStore = useBusinessStore();
const transactionStore = useTransactionStore();
const addStockFlow = useAddStockFlowStore();
const router = useRouter();
const route = useRoute();

// Toast
const { success } = useToast();

// Estados para el loading
const isFinalizando = ref(false);

// Validación delegada al dominio puro
const stepValidation = computed(() => {
  const currentStepLabel = flow.currentStepConfig?.label;
  const transactionData = transactionStore.transactionToAdd.value;
  return validateStep(currentStepLabel, transactionData, {
    routeName: route.name,
    supplierId: addStockFlow.addStockData.supplierId,
  });
});

// Función para validar si el botón "Siguiente" debe estar habilitado
const isNextButtonEnabled = computed(() => stepValidation.value.valid);

// Función para obtener el mensaje de validación apropiado
const getValidationMessage = () =>
  stepValidation.value.message || "Completa los campos requeridos";

const finalizarRegistro = async () => {
  // Lógica para finalizar el registro de la transacción
  isFinalizando.value = true;
  flow.transactionLoading = true;

  try {
    console.log("🔄 Iniciando finalización de registro...");
    console.log("📊 Transacción a guardar:", {
      type: transactionStore.transactionToAdd.value.type,
      clientId: transactionStore.transactionToAdd.value.clientId,
      clientName: transactionStore.transactionToAdd.value.clientName,
      balance: transactionStore.transactionToAdd.value.balance,
      total: transactionStore.transactionToAdd.value.total,
      paymentStatus: transactionStore.transactionToAdd.value.paymentStatus,
    });

    // Detectar si es una cotización o un pedido
    const isQuote = transactionStore.transactionToAdd.value.type === "quote";
    const isOrder = transactionStore.transactionToAdd.value.type === "order";

    if (isOrder) {
      // Guardar como pedido (sin afectar inventario ni cuentas inmediatamente)
      console.log("📋 Guardando como pedido...");

      const result = await transactionStore.addOrder();

      console.log("✅ Pedido guardado:", result.orderNumber);

      const businessId = businessStore.getBusinessId;
      flow.transactionLoading = false;

      // Toast de éxito para pedido
      success(`Pedido ${result.orderNumber} registrado exitosamente`);
      setTimeout(() => {
        success("Redirigiendo al Kanban de órdenes...");
        router.replace({
          name: "Orders",
          params: {
            businessId,
          },
        });

        // Resetear y navegar
        transactionStore.resetTransactionToAdd();
        flow.resetFlow();
        isFinalizando.value = false;
      }, 500);
    } else if (isQuote) {
      // Guardar como cotización (sin afectar inventario ni cuentas)
      console.log("📋 Guardando como cotización...");

      // Obtener los días de expiración del transactionStore
      const expirationDays =
        transactionStore.transactionToAdd.value.expirationDays || 15;

      const result = await transactionStore.addQuote(expirationDays);

      console.log("✅ Cotización guardada:", result.quoteNumber);

      const businessId = businessStore.getBusinessId;
      const quoteId = result.quoteUuid;
      flow.transactionLoading = false;

      // Toast de éxito para cotización
      success(`Cotización ${result.quoteNumber} creada exitosamente`);
      setTimeout(() => {
        success("Redirigiendo a detalles de cotización...");
        router.replace({
          name: "QuoteDetails",
          params: {
            businessId,
            quoteId,
          },
        });

        // Resetear y navegar
        transactionStore.resetTransactionToAdd();
        flow.resetFlow();
        isFinalizando.value = false;
      }, 500);
    } else {
      // Flujo normal de transacción
      const result = await transactionStore.addTransaction();

      console.log("✅ Transacción guardada exitosamente");

      const businessId = businessStore.getBusinessId;
      const registerId = result.transactionId;

      // Si la transacción proviene de un pedido, marcar el pedido como finalizado/cobrado
      const orderId = transactionStore.transactionToAdd.value.orderId;
      if (orderId) {
        try {
          const { useOrders } = await import('@/composables/useOrders');
          const { updateOrderStatus } = useOrders();
          await updateOrderStatus(orderId, 'completed');
          console.log(`✅ Pedido ${orderId} marcado como completado/cobrado`);
        } catch (orderError) {
          console.warn('⚠️ No se pudo marcar el pedido como completado:', orderError);
        }
      }

      // Si proviene de un pago fijo recurrente (Área 7 Planificación), marcarlo como pagado en el período
      const recurringId = transactionStore.transactionToAdd.value.recurringId;
      const recurringPeriod = transactionStore.transactionToAdd.value.recurringPeriod;
      if (recurringId && recurringPeriod) {
        try {
          const { usePlanning } = await import('@/composables/usePlanning');
          const { markRecurringPaid } = usePlanning();
          await markRecurringPaid(recurringId, recurringPeriod);
          console.log(`✅ Pago fijo ${recurringId} marcado como pagado en ${recurringPeriod}`);
        } catch (planError) {
          console.warn('⚠️ No se pudo marcar pago fijo como pagado:', planError);
        }
      }

      // NO resetear loading aquí, mantener el botón deshabilitado hasta navegar
      flow.transactionLoading = false;
      // isFinalizando.value sigue en true para mantener botón deshabilitado

      // Primer toast: Éxito
      success("Se registró la transacción exitosamente");

      setTimeout(() => {
        success("Redirigiendo a detalles de transacción...");
        router.replace({
          name: "DetailsRecords",
          params: {
            businessId,
            registerId,
          },
        });

        // Resetear y navegar
        transactionStore.resetTransactionToAdd();
        flow.resetFlow();
        isFinalizando.value = false;
      }, 500); // Pequeña espera antes de navegar
    }
  } catch (error) {
    console.error("❌ Error en finalizarRegistro:", error);
    flow.transactionLoading = false;
    isFinalizando.value = false;
    throw error;
  }
};

// Handler para la tecla Enter
const handleEnterKey = (event) => {
  // Solo activar en la tecla Enter
  if (event.key !== "Enter") return;

  // Evitar activación si hay un modal abierto o input con foco
  const activeElement = document.activeElement;
  const isInputFocused =
    activeElement.tagName === "INPUT" ||
    activeElement.tagName === "TEXTAREA" ||
    activeElement.isContentEditable;

  // No activar si hay un input con foco (pueden tener su propio handler)
  if (isInputFocused) return;

  // Verificar si el botón está habilitado
  if (!isNextButtonEnabled.value) return;

  // Ejecutar la acción correspondiente
  if (flow.isLastStep) {
    if (!isFinalizando.value) {
      finalizarRegistro();
    }
  } else {
    flow.nextStep();
  }
};

// Lifecycle hooks
onMounted(() => {
  // Agregar listener para la tecla Enter
  window.addEventListener("keydown", handleEnterKey);
});

onUnmounted(() => {
  // Limpiar listener al desmontar
  window.removeEventListener("keydown", handleEnterKey);
});
</script>
