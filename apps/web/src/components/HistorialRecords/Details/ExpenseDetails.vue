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
        {{ formatDate(props.transactionData?.createdAt || new Date()) }}
      </p>
    </div>

    <!-- Recibo editorial -->
    <div
      class="bg-wala-surface sm:bg-wala-paper rounded-xl border border-wala-divider overflow-hidden divide-y divide-wala-divider"
    >
      <!-- 1. Total destacado con estado de pago y categoría -->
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
            {{ getPaymentStatus() === 'completed' ? 'Pagado' : 'Pago Parcial / Crédito' }}
          </span>

          <span
            v-if="props.transactionData.category"
            class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-wala-quote text-wala-ink border border-wala-divider"
          >
            <component :is="getExpenseTypeIcon" class="w-3.5 h-3.5 text-wala-out" />
            {{ getCategoryLabel(props.transactionData.category) }}
          </span>
        </div>
        <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-out tabular-nums">
          -S/ {{ getTotalAmount().toFixed(2) }}
        </div>
        <div class="text-xs text-wala-ink-muted">
          Total de la compra / gasto
        </div>
      </div>

      <!-- 2. Metadatos clave (Medio de pago y Proveedor) -->
      <div v-if="hasValidData" class="divide-y divide-wala-divider">
        <div
          v-if="props.transactionData.account"
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2">
            <component
              :is="getAccountIcon"
              :class="[
                'w-4 h-4',
                props.transactionData.account === 'cash'
                  ? 'text-wala-in'
                  : 'text-wala-system',
              ]"
            />
            Medio de pago
          </span>
          <span class="font-semibold text-wala-ink">{{ getAccountLabel }}</span>
        </div>

        <div
          v-if="props.transactionData.supplierId"
          class="flex items-center justify-between px-4 sm:px-5 py-3 text-sm gap-4"
        >
          <span class="text-wala-ink-secondary flex items-center gap-2 shrink-0">
            <Building class="w-4 h-4 text-wala-ink-muted" />
            Proveedor
          </span>
          <span class="font-semibold text-wala-ink truncate" :title="props.transactionData.supplierName">
            {{ props.transactionData.supplierName }}
          </span>
        </div>
      </div>

      <!-- Detalles del gasto -->
      <div v-if="hasValidData" class="p-4 sm:p-5">
        <!-- ========================================== -->
        <!-- VISTA PARA MATERIALS (Compra de Materiales) -->
        <!-- ========================================== -->
        <div v-if="isMaterialsExpense">
          <h3
            class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-3 flex items-center gap-2"
          >
            <Package class="w-4 h-4 text-wala-out" />
            Materiales
          </h3>

          <div class="divide-y divide-wala-divider">
            <!-- Lista de materiales -->
            <div
              v-for="material in props.transactionData.materialItems"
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
                {{ props.transactionData.materialItems.length }}
                material{{
                  props.transactionData.materialItems.length !== 1 ? "es" : ""
                }}
              </div>
              <div class="font-display text-xl font-extrabold text-wala-out">
                S/ {{ getTotalAmount().toFixed(2) }}
              </div>
            </div>
          </div>

          <!-- Notas para materials -->
          <div
            v-if="props.transactionData.notes"
            class="mt-4 pt-3.5 border-t border-wala-divider"
          >
            <div class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide mb-1.5">Notas</div>
            <div class="text-sm text-wala-ink-secondary italic bg-wala-quote p-3 rounded-xl border border-wala-divider">
              {{ props.transactionData.notes }}
            </div>
          </div>
        </div>

        <!-- ========================================== -->
        <!-- VISTA PARA LABOR/OVERHEAD (Gastos Simples) -->
        <!-- ========================================== -->
        <div v-else class="space-y-4">
          <h3
            class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
          >
            <DatabaseExport class="w-4 h-4 text-wala-out" />
            Detalles del Gasto
          </h3>

          <!-- Información principal del gasto (Filas limpias) -->
          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <!-- Descripción -->
            <div class="p-3.5">
              <div class="text-xs text-wala-ink-muted mb-0.5">
                Descripción
              </div>
              <div class="font-semibold text-sm text-wala-ink">
                {{ props.transactionData.description }}
              </div>
            </div>

            <!-- Categoría -->
            <div v-if="props.transactionData.category" class="p-3.5 flex items-center justify-between gap-3">
              <span class="text-xs text-wala-ink-muted">Categoría</span>
              <span class="inline-flex items-center gap-1.5 font-semibold text-sm text-wala-ink">
                <component :is="getCategoryIcon" class="w-4 h-4 text-wala-out" />
                {{ getCategoryLabel(props.transactionData.category) }}
              </span>
            </div>

            <!-- Bucket contable -->
            <div v-if="props.transactionData.bucket" class="p-3.5 flex items-center justify-between gap-3">
              <span class="text-xs text-wala-ink-muted">Clasificación contable</span>
              <span
                class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-quote text-wala-ink border border-wala-divider"
              >
                {{ getBucketLabel(props.transactionData.bucket) }}
              </span>
            </div>

            <!-- PayLabor role -->
            <div v-if="props.transactionData.paylabor" class="p-3.5 flex items-center justify-between gap-3">
              <span class="text-xs text-wala-ink-muted">Rol del trabajador</span>
              <span class="text-sm font-medium text-wala-ink">
                {{ getPayLaborLabel(props.transactionData.paylabor) }}
              </span>
            </div>

            <!-- Overhead Usage -->
            <div v-if="props.transactionData.overheadUsage" class="p-3.5 flex items-center justify-between gap-3">
              <span class="text-xs text-wala-ink-muted">Impacto del gasto</span>
              <span class="text-sm font-medium text-wala-ink">
                {{
                  getOverheadUsageLabel(props.transactionData.overheadUsage)
                }}
              </span>
            </div>

            <!-- Splits (prorrateo) -->
            <div
              v-if="
                props.transactionData.splits &&
                props.transactionData.splits.length > 0
              "
              class="p-3.5 space-y-2.5"
            >
              <div class="text-xs text-wala-ink-muted">
                Prorrateo del gasto
              </div>
              <div class="bg-wala-paper rounded-xl p-3 space-y-2 border border-wala-divider tabular-nums">
                <div
                  v-for="(split, idx) in props.transactionData.splits"
                  :key="idx"
                  class="flex items-center justify-between text-sm"
                >
                  <span class="text-wala-ink-secondary">{{
                    getBucketLabel(split.bucket)
                  }}</span>
                  <div class="flex items-center gap-2">
                    <span class="font-semibold text-wala-ink">
                      S/ {{ (split.amount || 0).toFixed(2) }}
                    </span>
                    <span class="text-xs text-wala-ink-muted">
                      ({{ Math.round((split.percentage || 0) * 100) }}%)
                    </span>
                  </div>
                </div>
                <!-- Barra visual -->
                <div class="flex h-2 rounded-full overflow-hidden mt-1">
                  <div
                    v-for="(split, idx) in props.transactionData.splits"
                    :key="'bar-' + idx"
                    :class="idx === 0 ? 'bg-wala-primary' : 'bg-wala-system'"
                    :style="{
                      width: `${Math.round((split.percentage || 0) * 100)}%`,
                    }"
                  ></div>
                </div>
              </div>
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
            <div v-if="props.transactionData.notes" class="p-3.5">
              <div class="text-xs text-wala-ink-muted mb-1">Notas</div>
              <div class="text-sm text-wala-ink-secondary italic">
                {{ props.transactionData.notes }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Estado vacío -->
      <div v-else class="p-8 text-center">
        <div
          class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mx-auto mb-3"
        >
          <Package class="w-5 h-5 text-wala-ink-muted" />
        </div>
        <h3 class="font-semibold text-sm text-wala-ink-secondary mb-1">
          No hay información del gasto
        </h3>
        <p class="text-xs text-wala-ink-muted">
          Los detalles del gasto no están disponibles
        </p>
      </div>

      <!-- 4. AL FINAL: Información de pago parcial o múltiples pagos (solo cuando aplica) -->
      <div
        v-if="
          hasValidData &&
          (getPaymentStatus() !== 'completed' ||
            (props.transactionData.payments &&
              props.transactionData.payments.length > 1))
        "
        class="p-4 sm:p-5 bg-wala-quote/50 space-y-4"
      >
        <h3
          class="text-xs font-semibold text-wala-ink-muted uppercase tracking-wide flex items-center gap-2"
        >
          <TaskList class="w-4 h-4 text-wala-system" />
          Historial de Pagos
        </h3>

        <div
          v-if="getPaymentStatus() !== 'completed'"
          class="space-y-2 text-sm pb-3 border-b border-wala-divider tabular-nums"
        >
          <div class="flex justify-between items-center">
            <span class="text-wala-ink-secondary">Pagado / Abono inicial:</span>
            <span class="font-semibold text-wala-in">
              S/ {{ (props.transactionData.totalPaid ?? getInitialPayment()).toFixed(2) }}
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
            props.transactionData.payments &&
            props.transactionData.payments.length > 0
          "
        >
          <h4 class="text-xs font-semibold text-wala-ink-secondary mb-2">Pagos registrados</h4>
          <div class="divide-y divide-wala-divider border border-wala-divider rounded-xl bg-wala-surface">
            <div
              v-for="(payment, index) in props.transactionData.payments"
              :key="index"
              class="flex justify-between items-center text-xs p-3 tabular-nums"
            >
              <div class="flex items-center gap-2">
                <span class="text-wala-ink-secondary font-medium">
                  {{ isInitialPayment(payment, props.transactionData) ? "Pago Inicial" : `Abono #${index + (props.transactionData.payments.some(p => isInitialPayment(p, props.transactionData)) ? 0 : 1)}` }}
                </span>
                <span
                  :class="[
                    'px-2 py-0.5 rounded-full text-xs font-semibold',
                    (payment.account || payment.method) === 'cash'
                      ? 'bg-wala-in-soft text-wala-in'
                      : 'bg-wala-system-soft text-wala-system',
                  ]"
                >
                  {{ (payment.account || payment.method) === "cash" ? "Efectivo" : "Yape / Plin" }}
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
  </div>
</template>

<script setup>
import { computed } from "vue";
import { classifyOverhead } from "@/utils/overheadClassifier";
import PremiumLockWrapper from "@/components/PremiumLockWrapper.vue";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";
import { useRoute } from "vue-router";
import { getInitialPaymentAmount, isInitialPayment } from "@/utils/paymentCalculator";
import {
  DatabaseExport,
  ShieldQuestion,
  Coins,
  CreditCard,
  Package,
  User,
  Settings,
  SmartphoneDevice,
  Brain,
  CheckCircle,
  Wallet,
  Group,
  CoinsSwap,
  Building,
  TaskList,
} from "@iconoir/vue";

const props = defineProps({
  transactionData: {
    type: Object,
    required: true,
  },
});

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
  return props.transactionData.category === "materials";
});

/**
 * Verifica si es un expense de tipo overhead
 */
const isOverheadExpense = computed(() => {
  return props.transactionData.category === "overhead";
});

/**
 * Obtiene la clasificación automática de overhead
 */
const overheadClassification = computed(() => {
  if (!isOverheadExpense.value) return null;

  const description = props.transactionData.description;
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
      props.transactionData.materialItems &&
      Array.isArray(props.transactionData.materialItems) &&
      props.transactionData.materialItems.length > 0
    );
  }

  // Para labor/overhead: validar description y amount
  return props.transactionData.description && props.transactionData.amount;
});

/**
 * Calcula el total del gasto
 */
const getTotalAmount = () => {
  // Para materials: sumar todos los items
  if (isMaterialsExpense.value && props.transactionData.materialItems) {
    return props.transactionData.materialItems.reduce((sum, material) => {
      return sum + (material.cost || 0) * (material.quantity || 0);
    }, 0);
  }

  // Para labor/overhead: usar el amount directo
  return props.transactionData.amount || 0;
};

const getPaymentStatus = () => {
  return props.transactionData.paymentStatus || "completed";
};

const getInitialPayment = () => {
  return getInitialPaymentAmount(props.transactionData);
};

const getBalance = () => {
  return props.transactionData.balance || 0;
};

// ========================================
// UTILITY FUNCTIONS
// ========================================

// Función para formatear fecha (segura ante Timestamp de Firebase)
const formatDate = (date) => {
  if (!date) return "";
  let dateObj = date;
  if (date.toDate && typeof date.toDate === "function") {
    dateObj = date.toDate();
  } else if (date.seconds !== undefined) {
    dateObj = new Date(date.seconds * 1000);
  } else if (!(date instanceof Date)) {
    dateObj = new Date(date);
  }
  if (isNaN(dateObj.getTime())) return "";

  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(dateObj);
};

// Computed para obtener la etiqueta del tipo de transacción
const getTypeLabel = computed(() => {
  const type = props.transactionData.type;
  const labels = {
    income: "Ingreso",
    expense: "Gasto",
    change: "Transferencia",
  };
  return labels[type] || "Transacción";
});

// Computed para obtener la etiqueta de la cuenta
const getAccountLabel = computed(() => {
  const account = props.transactionData.account;
  const labels = {
    cash: "Efectivo",
    bank: "Yape/Plin",
  };
  return labels[account] || "No especificado";
});

// Computed para obtener el ícono de la cuenta
const getAccountIcon = computed(() => {
  const account = props.transactionData.account;
  return account === "cash" ? Coins : SmartphoneDevice;
});

// Función para obtener la etiqueta de la categoría
const getCategoryLabel = (category) => {
  const sub = props.transactionData.subcategory;
  if (sub === "owner_salary") return "Salarios del equipo · Salario del dueño";
  if (sub === "family_salary") return "Salarios del equipo · Salario de los familiares";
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

// Función para obtener la etiqueta del bucket contable
const getBucketLabel = (bucket) => {
  const labels = {
    DIRECT_MATERIAL: "Material directo",
    COGS_RESALE: "Mercadería para reventa",
    DIRECT_LABOR: "Mano de obra directa",
    MANUFACTURING_OH: "Costos indirectos de producción",
    OVERHEAD: "Gastos generales",
  };
  return labels[bucket] || bucket;
};

// Función para obtener la etiqueta del rol paylabor
const getPayLaborLabel = (role) => {
  const labels = {
    DIRECT_SERVICE: "Atención directa / servicio profesional",
    PRODUCTION_SUPPORT: "Producción general (cocina, taller, fábrica)",
    ADMIN_SUPPORT: "Administración / apoyo",
  };
  return labels[role] || role;
};

// Función para obtener la etiqueta del uso overhead
const getOverheadUsageLabel = (usage) => {
  const labels = {
    PRODUCE: "Producción o prestación de servicio",
    ADMIN: "Atención o gestión",
    MIXED: "Uso general (ambas áreas)",
  };
  return labels[usage] || usage;
};

// Computed para obtener el ícono de la categoría
const getCategoryIcon = computed(() => {
  const tx = props.transactionData;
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
  const tx = props.transactionData;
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
