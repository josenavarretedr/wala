<template>
  <div class="space-y-6 wala-slide">
    <!-- Título editorial con doodle -->
    <div class="text-center space-y-2">
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="72" height="62" viewBox="0 0 220 190" fill="none">
          <rect width="220" height="190" fill="#FFFFFF" />
          <path
            d="M 48 26 Q 110 22 172 28 L 168 164 L 146 152 L 128 166 L 110 152 L 92 166 L 74 152 L 52 164 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <path
            d="M 74 68 L 146 68 M 74 96 L 132 96"
            stroke="#2F6F73"
            stroke-width="6"
            stroke-linecap="round"
          />
          <path
            d="M 88 128 L 132 128"
            stroke="#DC2626"
            stroke-width="7"
            stroke-linecap="round"
          />
        </svg>
      </div>
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Resumen del Gasto
      </h1>
      <p class="font-mono text-xs text-wala-ink-muted">
        {{ formatDate(new Date()) }}
      </p>
    </div>

    <!-- Recibo editorial con divide-y -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- 1. Hero Total + Pills de estado y categoría -->
      <div
        v-if="hasValidData"
        class="p-5 sm:p-6 text-center space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-center gap-2">
          <span
            :class="[
              'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold',
              getPaymentStatus() === 'completed'
                ? 'bg-wala-out-soft text-wala-out'
                : 'bg-wala-highlight text-wala-ink',
            ]"
          >
            <WarningCircle v-if="getPaymentStatus() !== 'completed'" class="w-3.5 h-3.5 text-wala-primary" />
            {{
              getPaymentStatus() === 'completed'
                ? 'Pagado'
                : getPaymentStatus() === 'credit'
                ? 'Crédito Total'
                : 'Pago Parcial'
            }}
          </span>

          <span
            v-if="transactionStore.transactionToAdd.value.category"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-quote text-wala-ink border border-wala-divider"
          >
            <component :is="getExpenseTypeIcon" class="w-3.5 h-3.5 text-wala-out" />
            {{ getCategoryLabel(transactionStore.transactionToAdd.value.category) }}
          </span>
        </div>

        <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-out tabular-nums">
          -S/ {{ getTotalAmount().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">
          Total de la compra / gasto
        </div>
      </div>

      <!-- 2. Metadatos clave (Medio de pago y Proveedor primero) -->
      <div v-if="hasValidData" class="divide-y divide-wala-divider">
        <div class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm">
          <span class="text-wala-ink-secondary flex items-center gap-2">
            <component
              :is="getAccountIcon"
              :class="[
                'w-4 h-4',
                transactionStore.transactionToAdd.value.account === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            Medio de pago
          </span>
          <span class="font-semibold text-wala-ink">{{ getAccountLabel }}</span>
        </div>

        <div
          v-if="transactionStore.transactionToAdd.value.supplierId"
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm gap-4"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2 shrink-0">
            <Building class="w-4 h-4 text-wala-ink-muted" />
            Proveedor
          </span>
          <span class="font-semibold text-wala-ink truncate" :title="transactionStore.transactionToAdd.value.supplierName">
            {{ transactionStore.transactionToAdd.value.supplierName }}
          </span>
        </div>
      </div>

      <!-- 3. BLOQUE PRIORITARIO: Materiales Comprados o Detalles del Gasto -->
      <div v-if="hasValidData" class="p-4 sm:p-5">
        <!-- VISTA PARA MATERIALS (Compra de Materiales) -->
        <div v-if="isMaterialsExpense">
          <h3
            class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-3 flex items-center gap-2"
          >
            <Package class="w-4 h-4 text-wala-out" />
            Materiales Comprados
          </h3>

          <div class="divide-y divide-wala-divider">
            <div
              v-for="material in transactionStore.transactionToAdd.value.materialItems"
              :key="material.uuid"
              class="py-3 first:pt-0 last:pb-0"
            >
              <div class="flex justify-between items-start gap-3">
                <div class="flex-1 min-w-0">
                  <div class="font-semibold text-sm text-wala-ink truncate mb-0.5">
                    {{ material.description.trim().toUpperCase() }}
                  </div>
                  <div v-if="material.variantLabel" class="mb-1">
                    <span
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider"
                    >
                      {{ material.variantLabel }}
                    </span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5 text-xs text-wala-ink-secondary tabular-nums">
                    <span class="font-medium text-wala-ink">
                      {{ material.quantity }}
                      {{ material.presentationName || material.unit || "uni" }}
                    </span>
                    <span
                      v-if="material.conversionFactor && material.conversionFactor !== 1"
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-system-soft text-wala-system"
                    >
                      = {{ material.baseQuantity || (material.quantity * material.conversionFactor) }} {{ material.unit || "uni" }}
                    </span>
                    <span>× S/ {{ Number(material.cost || 0).toFixed(2) }}</span>
                  </div>
                  <div
                    v-if="material.conversionFactor && material.conversionFactor !== 1"
                    class="text-xs text-wala-ink-muted mt-0.5 tabular-nums"
                  >
                    Costo base: S/ {{ Number(material.baseUnitCost ?? (material.cost / material.conversionFactor)).toFixed(2) }} / {{ material.unit || "uni" }}
                  </div>
                </div>
                <div class="text-right tabular-nums shrink-0">
                  <div class="font-bold text-sm text-wala-ink">
                    S/ {{ (material.quantity * material.cost).toFixed(2) }}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Resumen final de materials -->
          <div class="mt-4 pt-3.5 border-t border-wala-divider tabular-nums">
            <div class="flex justify-between items-center">
              <div class="text-xs text-wala-ink-muted font-medium">
                {{ transactionStore.transactionToAdd.value.materialItems.length }}
                material{{
                  transactionStore.transactionToAdd.value.materialItems.length !== 1 ? "es" : ""
                }}
              </div>
              <div class="font-display text-xl font-extrabold text-wala-out">
                S/ {{ getTotalAmount().toFixed(2) }}
              </div>
            </div>
          </div>

          <!-- Notas para materials -->
          <div
            v-if="transactionStore.transactionToAdd.value.notes"
            class="mt-4 pt-3.5 border-t border-wala-divider"
          >
            <div class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-1.5">Notas</div>
            <div class="text-sm text-wala-ink-secondary italic bg-wala-quote p-3 rounded-xl border border-wala-divider">
              {{ transactionStore.transactionToAdd.value.notes }}
            </div>
          </div>
        </div>

        <!-- VISTA PARA LABOR/OVERHEAD/OWNER_DRAW (Gastos Simples) -->
        <div v-else class="space-y-3">
          <h3
            class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
          >
            <DatabaseExport class="w-4 h-4 text-wala-out" />
            Detalles del Gasto
          </h3>

          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <!-- Descripción -->
            <div class="p-3.5">
              <div class="text-xs text-wala-ink-muted mb-0.5">
                Descripción
              </div>
              <div class="font-semibold text-sm text-wala-ink">
                {{ transactionStore.transactionToAdd.value.description }}
              </div>
            </div>

            <!-- Categoría -->
            <div v-if="transactionStore.transactionToAdd.value.category" class="p-3.5 flex items-center justify-between gap-3">
              <span class="text-xs text-wala-ink-muted">Categoría</span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-sm text-wala-ink">
                <component :is="getCategoryIcon" class="w-4 h-4 text-wala-out" />
                {{ getCategoryLabel(transactionStore.transactionToAdd.value.category) }}
              </span>
            </div>

            <!-- Clasificación Automática de Overhead -->
            <div v-if="isOverheadExpense" class="p-3.5">
              <PremiumLockWrapper
                :isPremium="isPremium"
                :isLocked="!hasAccess('aiClassification')"
                badgeText="Asesoría"
                @locked-click="handlePremiumClick"
              >
                <template #content="{ contentClasses }">
                  <div
                    v-if="overheadClassification"
                    :class="['space-y-2', contentClasses]"
                  >
                    <div class="flex items-center justify-between">
                      <div class="text-xs font-medium text-wala-ink-muted">
                        Clasificación automática
                      </div>
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-in-soft text-wala-in tabular-nums"
                      >
                        {{
                          (overheadClassification.confidence * 100).toFixed(0)
                        }}%
                      </span>
                    </div>
                    <div class="bg-wala-paper rounded-xl p-3 space-y-2 border border-wala-divider">
                      <div>
                        <div class="text-xs text-wala-ink-muted mb-0.5">
                          Categoría
                        </div>
                        <div class="text-sm font-semibold text-wala-ink">
                          {{ overheadClassification.subcategory }}
                        </div>
                      </div>
                      <div v-if="overheadClassification.subsubcategory">
                        <div class="text-xs text-wala-ink-muted mb-0.5">
                          Subcategoría
                        </div>
                        <div class="text-sm font-medium text-wala-ink">
                          {{ overheadClassification.subsubcategory }}
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Estado: Clasificación Pendiente -->
                  <div
                    v-if="!overheadClassification"
                    :class="['space-y-2', contentClasses]"
                  >
                    <div class="flex items-center gap-2">
                      <Brain class="w-4 h-4 text-wala-primary shrink-0" />
                      <div class="text-xs font-semibold text-wala-ink">
                        Clasificación pendiente
                      </div>
                      <span
                        class="ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-highlight text-wala-ink"
                      >
                        IA procesará
                      </span>
                    </div>
                    <div class="bg-wala-quote rounded-xl p-3 border border-wala-divider">
                      <p class="text-xs text-wala-ink-secondary">
                        Este gasto será clasificado automáticamente por IA
                        después de guardarlo.
                      </p>
                    </div>
                  </div>
                </template>
              </PremiumLockWrapper>
            </div>

            <!-- Notas -->
            <div v-if="transactionStore.transactionToAdd.value.notes" class="p-3.5">
              <div class="text-xs text-wala-ink-muted mb-1">Notas</div>
              <div class="text-sm text-wala-ink-secondary italic">
                {{ transactionStore.transactionToAdd.value.notes }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Estado sin datos -->
      <div v-else class="p-8 text-center">
        <div
          class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mx-auto mb-3"
        >
          <DatabaseExport class="w-5 h-5 text-wala-ink-muted" />
        </div>
        <h3 class="font-semibold text-sm text-wala-ink-secondary mb-1">No hay información del gasto</h3>
        <p class="text-xs text-wala-ink-muted">
          Completa los detalles en el paso anterior para ver el resumen
        </p>
      </div>

      <!-- 4. AL FINAL: Pago parcial / Crédito o múltiples pagos (solo cuando aplica) -->
      <div
        v-if="
          hasValidData &&
          (getPaymentStatus() !== 'completed' ||
            (transactionStore.transactionToAdd.value.payments &&
              transactionStore.transactionToAdd.value.payments.length > 1))
        "
        class="p-4 sm:p-5 bg-wala-quote/50 space-y-4"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
        >
          <TaskList class="w-4 h-4 text-wala-system" />
          Detalle de Pago / Crédito
        </h3>

        <div
          v-if="getPaymentStatus() !== 'completed'"
          class="space-y-2 text-sm pb-3 border-b border-wala-divider tabular-nums"
        >
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Abono inicial:</span>
            <span class="font-semibold text-wala-primary">
              S/ {{ getInitialPayment().toFixed(2) }}
            </span>
          </div>
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Saldo pendiente:</span>
            <span class="font-semibold text-wala-out">
              S/ {{ getBalance().toFixed(2) }}
            </span>
          </div>
        </div>

        <div
          v-if="
            transactionStore.transactionToAdd.value.payments &&
            transactionStore.transactionToAdd.value.payments.length > 0
          "
        >
          <h4 class="text-xs font-semibold text-wala-ink-secondary mb-2">Pagos registrados</h4>
          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <div
              v-for="(payment, index) in transactionStore.transactionToAdd.value.payments"
              :key="index"
              class="flex justify-between items-center text-xs p-3 tabular-nums"
            >
              <div class="flex items-center gap-2">
                <span class="text-wala-ink-secondary font-medium">
                  Pago {{ index + 1 }} {{ index === 0 ? "(Inicial)" : "" }}
                </span>
                <span
                  :class="[
                    'px-2 py-0.5 rounded-full text-xs font-semibold',
                    payment.account === 'cash'
                      ? 'bg-wala-in-soft text-wala-in'
                      : 'bg-wala-system-soft text-wala-system',
                  ]"
                >
                  {{ payment.account === "cash" ? "Efectivo" : "Yape / Plin" }}
                </span>
              </div>
              <span class="font-semibold text-wala-ink">
                S/ {{ payment.amount.toFixed(2) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Nota informativa -->
    <div
      v-if="hasValidData"
      class="bg-wala-quote rounded-xl p-4 border border-wala-divider"
    >
      <div class="flex items-start gap-3">
        <ShieldQuestion class="w-5 h-5 text-wala-system shrink-0 mt-0.5" />
        <div>
          <div class="font-semibold text-sm text-wala-ink mb-0.5">
            ¿Todo luce correcto?
          </div>
          <div class="text-xs text-wala-ink-secondary">
            Revisa la información antes de continuar. Una vez registrado, el
            gasto se guardará en tu historial y afectará tus reportes
            financieros.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { classifyOverhead } from "@/utils/overheadClassifier";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";
import { useRoute } from "vue-router";
import {
  DatabaseExport,
  ShieldQuestion,
  Coins,
  SmartphoneDevice,
  Package,
  User,
  Settings,
  Brain,
  Wallet,
  Group,
  CoinsSwap,
  Building,
  TaskList,
  WarningCircle,
} from "@iconoir/vue";

const transactionStore = useTransactionStore();
const route = useRoute();
const { isPremium, hasAccess } = useSubscription();
const { premium } = useToast();

// ========================================
// METHODS
// ========================================

const handlePremiumClick = () => {
  premium("La clasificación automática con IA está disponible en WALA Asesoría.", {
    actionLink: {
      text: "Ver WALA Asesoría",
      route: `/business/${route.params.businessId}/pro`,
    },
  });
};

// ========================================
// COMPUTED PROPERTIES
// ========================================

/**
 * Verifica si es un expense de tipo materials
 */
const isMaterialsExpense = computed(() => {
  return transactionStore.transactionToAdd.value.category === "materials";
});

/**
 * Verifica si es un expense de tipo overhead
 */
const isOverheadExpense = computed(() => {
  return transactionStore.transactionToAdd.value.category === "overhead";
});

/**
 * Obtiene la clasificación automática de overhead
 */
const overheadClassification = computed(() => {
  if (!isOverheadExpense.value) return null;

  const description = transactionStore.transactionToAdd.value.description;
  if (!description) return null;

  return classifyOverhead(description);
});

/**
 * Verifica si hay datos válidos para mostrar
 */
const hasValidData = computed(() => {
  // Para materials: validar que haya materialItems
  if (isMaterialsExpense.value) {
    return (
      transactionStore.transactionToAdd.value.materialItems &&
      transactionStore.transactionToAdd.value.materialItems.length > 0
    );
  }

  // Para labor/overhead: validar description y amount
  return (
    transactionStore.transactionToAdd.value.description &&
    transactionStore.transactionToAdd.value.amount
  );
});

/**
 * Calcula el total del gasto
 */
const getTotalAmount = () => {
  // Para materials: sumar todos los items
  if (isMaterialsExpense.value) {
    const items = transactionStore.transactionToAdd.value.materialItems || [];
    return items.reduce((sum, material) => {
      return sum + (material.cost || 0) * (material.quantity || 0);
    }, 0);
  }

  // Para labor/overhead: usar el amount directo
  return transactionStore.transactionToAdd.value.amount || 0;
};

const getPaymentStatus = () => {
  return transactionStore.transactionToAdd.value.paymentStatus || "completed";
};

const getInitialPayment = () => {
  const payments = transactionStore.transactionToAdd.value.payments;
  if (payments && payments.length > 0) {
    return payments[0].amount || 0;
  }
  return 0;
};

const getBalance = () => {
  return transactionStore.transactionToAdd.value.balance || 0;
};

// ========================================
// UTILITY FUNCTIONS
// ========================================

// Función para formatear fecha
const formatDate = (date) => {
  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

// Computed para obtener la etiqueta del tipo de transacción
const getTypeLabel = computed(() => {
  const type = transactionStore.transactionToAdd.value.type;
  const labels = {
    income: "Ingreso",
    expense: "Gasto",
    change: "Transferencia",
  };
  return labels[type] || "Transacción";
});

// Computed para obtener la etiqueta de la cuenta
const getAccountLabel = computed(() => {
  const account = transactionStore.transactionToAdd.value.account;
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || "No especificado";
});

// Computed para obtener el ícono de la cuenta
const getAccountIcon = computed(() => {
  const account = transactionStore.transactionToAdd.value.account;
  return account === "cash" ? Coins : SmartphoneDevice;
});

// Función para obtener la etiqueta de la categoría
const getCategoryLabel = (category) => {
  const sub = transactionStore.transactionToAdd.value.subcategory;
  if (sub === "owner_salary") return "Salario del dueño";
  if (sub === "family_salary") return "Salario de los familiares";
  if (category === "owner_draw" || sub === "personal_withdrawal") {
    return "Retiro personal del dueño";
  }

  const labels = {
    materials: "Costos de materiales",
    labor: "Salarios del equipo",
    overhead: "Gastos indirectos",
    owner_draw: "Retiro personal del dueño",
  };
  return labels[category] || category;
};

// Computed para obtener el ícono de la categoría
const getCategoryIcon = computed(() => {
  const tx = transactionStore.transactionToAdd.value;
  if (tx.subcategory === "owner_salary") return Wallet;
  if (tx.subcategory === "family_salary") return Group;
  if (tx.category === "owner_draw" || tx.subcategory === "personal_withdrawal") {
    return CoinsSwap;
  }
  const category = tx.category;
  const icons = {
    materials: Package,
    labor: User,
    overhead: Settings,
    owner_draw: CoinsSwap,
  };
  return icons[category] || Package;
});

// Computed para obtener el ícono del tipo de gasto
const getExpenseTypeIcon = computed(() => {
  const tx = transactionStore.transactionToAdd.value;
  if (tx.subcategory === "owner_salary") return Wallet;
  if (tx.subcategory === "family_salary") return Group;
  if (tx.category === "owner_draw" || tx.subcategory === "personal_withdrawal") {
    return CoinsSwap;
  }
  const category = tx.category;
  const icons = {
    materials: Package,
    labor: User,
    overhead: Settings,
    owner_draw: CoinsSwap,
  };
  return icons[category] || DatabaseExport;
});
</script>
