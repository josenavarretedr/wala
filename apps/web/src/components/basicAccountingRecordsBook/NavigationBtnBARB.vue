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

// Función para validar si el botón "Siguiente" debe estar habilitado
const isNextButtonEnabled = computed(() => {
  const currentStepConfig = flow.currentStepConfig;
  const currentStepLabel = currentStepConfig?.label;
  const transactionData = transactionStore.transactionToAdd.value;

  // Debug: remover después de confirmar que funciona
  console.log("=== DEBUG isNextButtonEnabled ===");
  console.log("currentStepLabel:", currentStepLabel);
  console.log("transactionData:", transactionData);

  let result = false;

  switch (currentStepLabel) {
    case "Tipo de transacción":
      // Verificar que se haya seleccionado un tipo
      result =
        transactionData.type !== null && transactionData.type !== undefined;
      break;

    case "Tipo Egreso":
      result =
        transactionData.category !== null &&
        transactionData.category !== undefined;
      break;

    case "Cuenta":
      // Verificar que se haya seleccionado una cuenta
      result =
        transactionData.account !== null &&
        transactionData.account !== undefined;
      break;

    case "Detalles ingreso":
    case "Detalles pedido":
    case "Detalles cotización":
    case "Detalles egreso":
    case "Detalles transferencia":
      // Para ingresos, pedidos y cotizaciones, verificar que haya items
      if (
        currentStepLabel === "Detalles ingreso" ||
        currentStepLabel === "Detalles pedido" ||
        currentStepLabel === "Detalles cotización"
      ) {
        result = transactionData.items && transactionData.items.length > 0;
      }
      // Para egresos, verificar según la categoría
      else if (currentStepLabel === "Detalles egreso") {
        // Si es materials, verificar que haya materialItems
        if (transactionData.category === "materials") {
          result =
            transactionData.materialItems &&
            transactionData.materialItems.length > 0 &&
            transactionData.amount > 0;
        }
        // Para labor/overhead, verificar descripción, monto y categoría
        else {
          const baseValid =
            transactionData.description &&
            transactionData.description.trim() !== "" &&
            transactionData.amount !== null &&
            transactionData.amount !== undefined &&
            transactionData.amount > 0 &&
            transactionData.category !== null &&
            transactionData.category !== undefined;

          if (!baseValid) {
            result = false;
          } else {
            // ✅ VALIDAR CLASIFICACIÓN PARA LABOR/OVERHEAD (gastos nuevos y salarios dueño/familiares)
            const isNewExpense = transactionData.oldOrNewExpense === "new";

            if (transactionData.category === "labor") {
              const requiresPaylabor =
                isNewExpense ||
                ["owner_salary", "family_salary"].includes(
                  transactionData.subcategory,
                );
              result = requiresPaylabor
                ? transactionData.paylabor !== null &&
                  transactionData.paylabor !== undefined
                : baseValid;
            } else if (isNewExpense && transactionData.category === "overhead") {
              const hasOverheadUsage =
                transactionData.overheadUsage !== null &&
                transactionData.overheadUsage !== undefined;

              // Si es MIXED, validar splits
              if (transactionData.overheadUsage === "MIXED") {
                const hasSplits =
                  transactionData.splits && transactionData.splits.length > 0;
                result = hasOverheadUsage && hasSplits;
              } else {
                result = hasOverheadUsage;
              }
            } else {
              // Gasto existente u otra categoría sin clasificación especial
              result = baseValid;
            }
          }
        }
      }
      // Para transferencias, verificar que haya cuenta origen, destino y monto
      else if (currentStepLabel === "Detalles transferencia") {
        result =
          transactionData.fromAccount &&
          transactionData.toAccount &&
          transactionData.amount !== null &&
          transactionData.amount !== undefined &&
          transactionData.amount > 0 &&
          transactionData.fromAccount !== transactionData.toAccount;
      } else {
        result = true;
      }
      break;

    case "Preview ingreso":
    case "Preview pedido":
    case "Preview cotización":
      // Para preview de ingresos, pedidos y cotizaciones, siempre permitir finalizar
      result = true;
      break;

    case "Método de pago":
      // Verificar el estado de pago
      const paymentStatus = transactionData.paymentStatus;

      if (paymentStatus === "completed") {
        // Pago completo: verificar que tenga método en account o payments
        const hasAccount =
          transactionData.account !== null &&
          transactionData.account !== undefined;
        const hasPayments =
          transactionData.payments && transactionData.payments.length > 0;
        result = hasAccount || hasPayments;
      } else if (paymentStatus === "pending" || paymentStatus === "partial") {
        // Pago parcial: verificar que haya monto válido
        const totalPaid = transactionData.totalPaid || 0;
        const total = transactionStore.getTransactionToAddTotal();
        const hasPayments =
          transactionData.payments && transactionData.payments.length > 0;

        // Debe tener payments, y el monto debe ser mayor o igual a 0 y menor que el total (permite abono de 0 en crédito total)
        result = hasPayments && totalPaid >= 0 && totalPaid < total;
      } else {
        // Sin estado definido
        result = false;
      }
      break;

    case "Adjuntar cliente":
      // Verificar si hay cliente seleccionado
      const hasRealClient =
        transactionData.clientId &&
        transactionData.clientId !== null &&
        transactionData.clientId !== ANONYMOUS_CLIENT_ID;
      const hasClient =
        transactionData.clientId && transactionData.clientId !== null;
      const clientPaymentStatus = transactionData.paymentStatus;

      // Si es delivery, requiere cliente registrado (no anónimo) y dirección
      if (transactionData.salesChannel === 'DELIVERY') {
        const hasAddress =
          transactionData.deliveryAddress &&
          transactionData.deliveryAddress.trim() !== "";
        result = hasRealClient && hasAddress;
      }
      // Si es pago parcial, DEBE tener un cliente
      else if (
        clientPaymentStatus === "pending" ||
        clientPaymentStatus === "partial"
      ) {
        result = hasClient;
      } else {
        // Si es pago completo, siempre puede avanzar (cliente es opcional)
        result = true;
      }
      break;

    case "Adjuntar proveedor":
      // Para retiros personales y salarios de dueño/familiares, el proveedor es opcional
      const isInternalOwnerOrFamily =
        route.name !== "AddStock" &&
        (transactionData.category === "owner_draw" ||
          ["owner_salary", "family_salary", "personal_withdrawal"].includes(
            transactionData.subcategory,
          ));

      if (isInternalOwnerOrFamily) {
        result = true;
        break;
      }

      // Validar que se haya seleccionado un proveedor
      const hasSupplier =
        route.name === "AddStock"
          ? addStockFlow.addStockData.supplierId !== null && addStockFlow.addStockData.supplierId !== undefined
          : transactionData.supplierId !== null && transactionData.supplierId !== undefined;
      result = hasSupplier;
      break;

    case "Canal de venta":
      // Siempre habilitado — default LOCAL es válido
      // Si DELIVERY, verificar que haya plataforma seleccionada
      if (transactionData.salesChannel === 'DELIVERY') {
        result = transactionData.deliveryPlatform !== null &&
                 transactionData.platformCommissionPct !== null &&
                 transactionData.platformCommissionPct >= 0;
      } else {
        result = true; // LOCAL y TAKEAWAY siempre válidos
      }
      break;

    case "Preview egreso":
      // Para preview de egresos, siempre permitir finalizar
      result = true;
      break;

    case "Preview transferencia":
      // Para preview de transferencias, siempre permitir finalizar
      result = true;
      break;

    default:
      // Para otros pasos, habilitar por defecto
      result = true;
      break;
  }

  console.log("isNextButtonEnabled result:", result);
  console.log("flow.transactionLoading:", flow.transactionLoading);
  console.log("===========================");

  return result;
});

// Función para obtener el mensaje de validación apropiado
const getValidationMessage = () => {
  const currentStepConfig = flow.currentStepConfig;
  const currentStepLabel = currentStepConfig?.label;
  const transactionData = transactionStore.transactionToAdd.value;

  switch (currentStepLabel) {
    case "Tipo de transacción":
      return "Debes seleccionar un tipo de transacción";

    case "Tipo Egreso":
      return "Debes seleccionar un tipo de gasto";

    case "Cuenta":
      return "Debes seleccionar un método de pago";

    case "Detalles ingreso":
    case "Detalles pedido":
      return "Debes agregar al menos un producto";

    case "Decisión de pago":
      return "Debes seleccionar una opción para continuar";

    case "Preview pedido":
      return "Los datos del pedido están incompletos";

    case "Detalles egreso":
      // Mensaje específico según la categoría
      if (transactionData.category === "materials") {
        return "Debes agregar al menos un material a la compra";
      }
      if (transactionData.category === "labor") {
        if (
          !transactionData.description ||
          transactionData.description.trim() === ""
        ) {
          return "Selecciona a quién corresponde el salario y completa la descripción";
        }
        if (!transactionData.amount || transactionData.amount <= 0) {
          return "Ingresa un monto mayor a 0";
        }
        if (
          (transactionData.oldOrNewExpense === "new" ||
            ["owner_salary", "family_salary"].includes(
              transactionData.subcategory,
            )) &&
          !transactionData.paylabor
        ) {
          return "Selecciona el rol principal (atención directa, producción o administración)";
        }
      }
      return "Completa la descripción, monto y categoría del gasto";

    case "Detalles transferencia":
      return "Completa cuenta origen, destino y monto de transferencia";

    case "Método de pago":
      return "Selecciona un método de pago y tipo válido";

    case "Adjuntar cliente":
      if (transactionData.salesChannel === 'DELIVERY') {
        const hasRealClient =
          transactionData.clientId &&
          transactionData.clientId !== null &&
          transactionData.clientId !== ANONYMOUS_CLIENT_ID;
        const hasAddress =
          transactionData.deliveryAddress &&
          transactionData.deliveryAddress.trim() !== "";
        if (!hasRealClient) {
          return "Para delivery debes seleccionar un cliente registrado (no anónimo)";
        }
        if (!hasAddress) {
          return "Para delivery debes ingresar una dirección de envío";
        }
      }
      return "Debes seleccionar un cliente para continuar con un pago parcial";

    case "Adjuntar proveedor":
      return "Debes seleccionar un proveedor para continuar";

    case "Canal de venta":
      return "Selecciona una plataforma de delivery y configura la comisión";

    case "Preview transferencia":
      return "Los datos de la transferencia están incompletos";

    default:
      return "Completa los campos requeridos";
  }
};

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
