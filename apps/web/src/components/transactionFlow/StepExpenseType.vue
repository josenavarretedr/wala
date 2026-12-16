<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Tipo de Gasto
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona la categoría del gasto para mejor organización.
      </p>
    </div>

    <!-- Categorías de gastos -->
    <div class="space-y-3">
      <h3 class="font-display text-sm font-bold uppercase tracking-wider text-wala-ink-muted">
        Categorías de Gastos Comunes
      </h3>

      <div class="grid grid-cols-1 gap-3">
        <!-- Costos de materiales -->
        <button
          type="button"
          @click="selectExpenseCategory('materials')"
          :class="[
            'w-full p-4 rounded-xl flex items-center gap-3.5 text-left transition-colors wala-focus',
            selectedCategory === 'materials'
              ? 'border-2 border-wala-out bg-wala-out-soft/60'
              : 'border border-wala-divider bg-wala-surface hover:border-wala-out',
          ]"
        >
          <Package class="w-6 h-6 text-wala-out shrink-0" />
          <div class="flex-1 min-w-0">
            <span class="font-display text-base font-bold text-wala-ink block">
              Insumos para vender o producir
            </span>
            <span class="text-xs text-wala-ink-secondary">
              Ingredientes, mercadería, empaques.
            </span>
          </div>
        </button>

        <!-- Salarios del equipo -->
        <button
          type="button"
          @click="selectExpenseCategory('labor')"
          :class="[
            'w-full p-4 rounded-xl flex items-center gap-3.5 text-left transition-colors wala-focus',
            selectedCategory === 'labor'
              ? 'border-2 border-wala-out bg-wala-out-soft/60'
              : 'border border-wala-divider bg-wala-surface hover:border-wala-out',
          ]"
        >
          <User class="w-6 h-6 text-wala-out shrink-0" />
          <div class="flex-1 min-w-0">
            <span class="font-display text-base font-bold text-wala-ink block">
              Salarios del equipo
            </span>
            <span class="text-xs text-wala-ink-secondary">
              Dueño, familiares, empleados, jornales, comisiones, honorarios.
            </span>
          </div>
        </button>

        <!-- Gastos Generales (Overhead) -->
        <button
          type="button"
          @click="selectExpenseCategory('overhead')"
          :class="[
            'w-full p-4 rounded-xl flex items-center gap-3.5 text-left transition-colors wala-focus',
            selectedCategory === 'overhead' && !selectedPreset
              ? 'border-2 border-wala-out bg-wala-out-soft/60'
              : 'border border-wala-divider bg-wala-surface hover:border-wala-out',
          ]"
        >
          <Settings class="w-6 h-6 text-wala-out shrink-0" />
          <div class="flex-1 min-w-0">
            <span class="font-display text-base font-bold text-wala-ink block">
              Gastos para que el negocio funcione
            </span>
            <span class="text-xs text-wala-ink-secondary">
              Alquiler, servicios, internet, mantenimiento, marketing, etc.
            </span>
          </div>
        </button>
      </div>
    </div>

    <!-- Negocio y Dueño -->
    <div class="space-y-3 pt-4 border-t border-wala-divider">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h3 class="font-display text-base font-bold text-wala-ink">
            Negocio y Dueño
          </h3>
          <p class="text-xs text-wala-ink-secondary">
            Separa los retiros personales de los gastos y salarios del negocio
          </p>
        </div>
        <span
          class="px-2.5 py-0.5 rounded-full font-display text-xs font-bold uppercase tracking-wider bg-wala-system-soft text-wala-system shrink-0"
        >
          Método WALA
        </span>
      </div>

      <button
        type="button"
        @click="selectOwnerFamilyPreset('owner_draw')"
        :class="[
          'w-full p-4 rounded-xl flex items-center gap-3.5 text-left transition-colors wala-focus',
          selectedPreset === 'owner_draw'
            ? 'border-2 border-wala-system bg-wala-system-soft/60'
            : 'border border-wala-divider bg-wala-surface hover:border-wala-system',
        ]"
      >
        <CoinsSwap class="w-6 h-6 text-wala-system shrink-0" />
        <div class="flex-1 min-w-0">
          <span class="font-display text-base font-bold text-wala-ink block">
            Retiro personal del dueño
          </span>
          <span class="text-xs text-wala-ink-secondary">
            Dinero que sacas para gastos personales/hogar (descuenta caja, no altera tu ganancia)
          </span>
        </div>
      </button>
    </div>

    <!-- Indicador de categoría seleccionada -->
    <div
      v-if="selectedCategory"
      class="p-4 bg-wala-quote border border-wala-divider rounded-xl flex items-start gap-3"
    >
      <CoinsSwap
        v-if="selectedPreset === 'owner_draw' || selectedCategory === 'owner_draw'"
        class="w-5 h-5 text-wala-system shrink-0 mt-0.5"
      />
      <Package
        v-else-if="selectedCategory === 'materials'"
        class="w-5 h-5 text-wala-out shrink-0 mt-0.5"
      />
      <User
        v-else-if="selectedCategory === 'labor'"
        class="w-5 h-5 text-wala-out shrink-0 mt-0.5"
      />
      <Settings
        v-else-if="selectedCategory === 'overhead'"
        class="w-5 h-5 text-wala-out shrink-0 mt-0.5"
      />
      <div class="flex-1 min-w-0 space-y-0.5">
        <p class="text-xs text-wala-ink-muted">Categoría seleccionada</p>
        <p class="font-display text-sm font-bold text-wala-ink">
          {{ getCategoryLabel(selectedCategory) }}
        </p>
        <p class="text-xs text-wala-ink-secondary">
          {{ getCategoryDescription(selectedCategory) }}
        </p>
        <p class="text-xs text-wala-ink-muted">
          {{ getCategoryExamples(selectedCategory) }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { Package, Settings, User, CoinsSwap } from "@iconoir/vue";
import { ref, watch, onMounted } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();

// Stores
const transactionStore = useTransactionStore();

// Variables reactivas
const selectedCategory = ref(
  transactionStore.transactionToAdd.value.category || null,
);
const selectedPreset = ref(
  transactionStore.transactionToAdd.value.expensePreset ||
    (["owner_salary", "family_salary"].includes(
      transactionStore.transactionToAdd.value.subcategory,
    )
      ? transactionStore.transactionToAdd.value.subcategory
      : null),
);

// Observar cambios y actualizar los stores correspondientes
watch(selectedCategory, (newCategory) => {
  transactionStore.setExpenseCategory(newCategory);
});

// Función para seleccionar categoría común
const selectExpenseCategory = (category) => {
  const previousCategory = selectedCategory.value;
  const shouldResetPreset =
    category !== "labor" ||
    previousCategory !== "labor" ||
    selectedPreset.value === "owner_draw";

  selectedCategory.value = category;
  transactionStore.setExpenseCategory(category);

  if (shouldResetPreset) {
    selectedPreset.value = null;
    transactionStore.setExpenseSubcategory(null);
    transactionStore.transactionToAdd.value.expensePreset = null;
    transactionStore.transactionToAdd.value.statementLine = null;
  }
};

// Función para seleccionar presets de Negocio y Dueño (Área 1)
const selectOwnerFamilyPreset = (preset) => {
  selectedPreset.value = preset;
  transactionStore.transactionToAdd.value.expensePreset = preset;

  if (preset === "owner_salary") {
    selectedCategory.value = "labor";
    transactionStore.setExpenseCategory("labor");
    transactionStore.setExpenseSubcategory("owner_salary");
    transactionStore.transactionToAdd.value.statementLine = null;
  } else if (preset === "family_salary") {
    selectedCategory.value = "labor";
    transactionStore.setExpenseCategory("labor");
    transactionStore.setExpenseSubcategory("family_salary");
    transactionStore.transactionToAdd.value.statementLine = null;
  } else if (preset === "owner_draw") {
    selectedCategory.value = "owner_draw";
    transactionStore.setExpenseCategory("owner_draw");
    transactionStore.setExpenseSubcategory("personal_withdrawal");
    transactionStore.transactionToAdd.value.statementLine = "owner_draw";
  }
};

onMounted(() => {
  const preset = route.query.preset;
  const category = route.query.category;

  if (preset && ["owner_salary", "family_salary", "owner_draw"].includes(preset)) {
    selectOwnerFamilyPreset(preset);
  } else if (category === "owner_draw") {
    selectOwnerFamilyPreset("owner_draw");
  } else if (category && ["materials", "labor", "overhead"].includes(category)) {
    selectExpenseCategory(category);
  }
});

// Función para obtener la etiqueta de la categoría
const getCategoryLabel = (category) => {
  if (selectedPreset.value === "owner_salary") {
    return "Salarios del equipo — Salario del dueño";
  }
  if (selectedPreset.value === "family_salary") {
    return "Salarios del equipo — Salario de los familiares";
  }
  if (selectedPreset.value === "owner_draw" || category === "owner_draw") {
    return "Retiro personal del dueño";
  }

  const labels = {
    materials: "Costos de materiales",
    labor: "Salarios del equipo",
    overhead: "Gastos Generales (Overhead)",
  };
  return labels[category] || category;
};

// Función para obtener la descripción de la categoría
const getCategoryDescription = (category) => {
  if (selectedPreset.value === "owner_draw" || category === "owner_draw") {
    return "Salida de efectivo para uso personal fuera del gasto operativo";
  }

  const descriptions = {
    materials: "Insumos | Mercadería",
    labor: "Salario del dueño, familiares y personal del negocio",
    overhead: "Todos los demás gastos operativos",
  };
  return descriptions[category] || "";
};

// Función para obtener los ejemplos de la categoría
const getCategoryExamples = (category) => {
  if (selectedPreset.value === "owner_draw" || category === "owner_draw") {
    return "Descuenta tu Caja/Banco pero no distorsiona la Ganancia Neta del negocio";
  }

  const examples = {
    materials:
      "Ejemplos: Materias primas, productos terminados, insumos directos",
    labor:
      "En el siguiente paso podrás indicar si es salario del dueño, de familiares u otro miembro del equipo",
    overhead:
      "Ejemplos: Alquiler, luz, agua, internet, sueldo administrativo, marketing, combustible",
  };
  return examples[category] || "";
};
</script>

<style scoped>
/* Animaciones suaves para tooltips */
.group:hover .group-hover\:opacity-100 {
  transition-delay: 200ms;
}
</style>
