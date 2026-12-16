<template>
  <div class="space-y-6 wala-slide">
    <!-- Título mejorado -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Detalles del Gasto
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        {{
          transactionStore.transactionToAdd.value.category === "materials"
            ? "Registra los materiales o insumos comprados"
            : "Describe qué necesitó el negocio y cuánto costó"
        }}
      </p>
    </div>

    <!-- ========================================== -->
    <!-- FLUJO PARA MATERIALS (Compra de Materiales) -->
    <!-- ========================================== -->
    <div
      v-if="transactionStore.transactionToAdd.value.category === 'materials'"
      class="space-y-6"
    >
      <!-- Buscador de materiales/productos -->
      <div
        class="space-y-3"
        v-if="!transactionStore.itemToAddInExpenseMaterial.value.description"
      >
        <h2 class="text-base font-semibold text-wala-ink">
          Buscar
          <span
            v-if="
              !transactionStore.transactionToAdd.value.materialItems ||
              transactionStore.transactionToAdd.value.materialItems.length === 0
            "
            >material o insumo</span
          >
          <span v-else>otros materiales</span>
        </h2>
        <Suspense>
          <template #default>
            <SearchProductForExpenseAsync />
          </template>
          <template #fallback>
            <div class="flex items-center justify-center py-6">
              <div class="text-center">
                <div
                  class="inline-block wala-spin rounded-full h-7 w-7 border-2 border-wala-out border-t-transparent"
                ></div>
                <p class="text-sm text-wala-ink-secondary mt-2">Cargando productos...</p>
              </div>
            </div>
          </template>
        </Suspense>
      </div>

      <!-- Material seleccionado -->
      <div
        class="space-y-2.5"
        v-if="transactionStore.itemToAddInExpenseMaterial.value.description"
      >
        <label class="text-sm font-semibold text-wala-ink"
          >Material Seleccionado</label
        >
        <div class="relative">
          <!-- Badge de estado -->
          <Transition name="wala-fade">
            <div
              v-if="
                transactionStore.itemToAddInExpenseMaterial.value
                  .oldOrNewProduct
              "
              class="absolute -top-2.5 right-2 px-2.5 py-0.5 rounded-full text-xs font-semibold z-10 border"
              :class="{
                'bg-wala-system-soft text-wala-system border-wala-system/25':
                  transactionStore.itemToAddInExpenseMaterial.value
                    .oldOrNewProduct === 'old',
                'bg-wala-in-soft text-wala-in border-wala-in/25':
                  transactionStore.itemToAddInExpenseMaterial.value
                    .oldOrNewProduct === 'new',
              }"
            >
              {{
                transactionStore.itemToAddInExpenseMaterial.value
                  .oldOrNewProduct === "old"
                  ? "Existente"
                  : "Nuevo"
              }}
            </div>
          </Transition>

          <input
            v-model="
              transactionStore.itemToAddInExpenseMaterial.value.description
            "
            type="text"
            disabled
            placeholder="Selecciona un material arriba"
            class="w-full px-4 py-3 pr-10 bg-wala-muted/60 border border-wala-divider rounded-xl text-wala-ink placeholder-wala-ink-muted font-semibold"
          />

          <div
            v-if="
              transactionStore.itemToAddInExpenseMaterial.value.variantLabel
            "
            class="mt-2"
          >
            <span
              class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider"
            >
              {{
                transactionStore.itemToAddInExpenseMaterial.value.variantLabel
              }}
            </span>
          </div>

          <Transition name="wala-fade">
            <button
              type="button"
              v-if="
                transactionStore.itemToAddInExpenseMaterial.value.description
              "
              @click="handleResetMaterial"
              class="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-wala-ink-muted hover:text-wala-out rounded-lg transition-colors wala-focus"
            >
              <Xmark class="w-4 h-4" />
            </button>
          </Transition>
        </div>
      </div>

      <!-- Tipo de ítem en inventario (solo si es NUEVO) -->
      <div
        v-if="
          transactionStore.itemToAddInExpenseMaterial.value.description &&
          transactionStore.itemToAddInExpenseMaterial.value.oldOrNewProduct === 'new'
        "
        class="space-y-2"
      >
        <label class="block text-sm font-semibold text-wala-ink">
          ¿Qué estás registrando?
        </label>
        <div
          class="grid gap-2.5"
          :class="canSelectRawMaterial ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <button
            v-if="canSelectRawMaterial"
            type="button"
            @click="selectNewMaterialType('RAW_MATERIAL')"
            class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
            :class="[
              transactionStore.itemToAddInExpenseMaterial.value.productType === 'RAW_MATERIAL'
                ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/40',
            ]"
          >
            <div class="font-bold text-sm text-wala-ink">Insumo / Materia Prima</div>
            <div class="text-xs text-wala-ink-secondary mt-0.5">
              Para preparar recetas o prestar servicios
            </div>
          </button>

          <button
            type="button"
            @click="selectNewMaterialType('MERCH')"
            class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
            :class="[
              transactionStore.itemToAddInExpenseMaterial.value.productType === 'MERCH'
                ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/40',
            ]"
          >
            <div class="font-bold text-sm text-wala-ink">Mercadería</div>
            <div class="text-xs text-wala-ink-secondary mt-0.5">
              Producto para compra y venta directa
            </div>
          </button>
        </div>
      </div>

      <!-- Unidad mínima (para NUEVO) + Lógica "La Casera" (¿Cómo lo compraste?) -->
      <div
        v-if="transactionStore.itemToAddInExpenseMaterial.value.description"
        class="space-y-3 bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider p-3.5 rounded-xl border border-wala-divider"
      >
        <!-- Unidad mínima cuando es producto nuevo -->
        <div
          v-if="transactionStore.itemToAddInExpenseMaterial.value.oldOrNewProduct === 'new'"
          class="space-y-1.5"
        >
          <label class="block text-sm font-semibold text-wala-ink">
            Unidad mínima en almacén
          </label>
          <select
            v-model="transactionStore.itemToAddInExpenseMaterial.value.unit"
            class="w-full min-h-[48px] px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base text-wala-ink focus:border-wala-primary wala-focus transition-colors"
          >
            <option
              v-for="opt in newMaterialUnitOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>
          <p class="text-xs text-wala-ink-muted">
            Es la unidad más pequeña con la que cuentas tu stock o consumes en recetas (ej. Unidad, Kg, Litro).
          </p>
        </div>

        <!-- Selector "¿Cómo lo compraste?" para NUEVO -->
        <div
          v-if="transactionStore.itemToAddInExpenseMaterial.value.oldOrNewProduct === 'new'"
          class="space-y-2.5"
        >
          <label class="block text-sm font-semibold text-wala-ink">
            ¿Cómo lo compraste?
          </label>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              @click="setPurchaseMode('unit')"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                purchaseMode === 'unit'
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">
                Por {{ baseUnitShortLabel.toLowerCase() }} suelta
              </div>
              <div class="text-xs text-wala-ink-muted mt-0.5 tabular-nums">
                x1 {{ baseMaterialUnit }}
              </div>
            </button>

            <button
              type="button"
              @click="setPurchaseMode('package')"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                purchaseMode === 'package'
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">
                En paquete / caja / saco
              </div>
              <div class="text-xs text-wala-ink-muted mt-0.5">
                Trae varias {{ baseMaterialUnit }}
              </div>
            </button>
          </div>
        </div>

        <!-- Selector de Presentación para Compra (Producto EXISTENTE) -->
        <div
          v-if="transactionStore.itemToAddInExpenseMaterial.value.oldOrNewProduct === 'old'"
          class="space-y-2.5"
        >
          <div class="flex items-center justify-between gap-2">
            <label class="block text-sm font-semibold text-wala-ink">
              ¿Cómo lo compraste?
            </label>
            <span class="text-xs text-wala-ink-muted">
              Almacén en: <strong class="text-wala-ink">{{ baseUnitShortLabel }}</strong>
            </span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              v-for="pres in availablePresentations"
              :key="pres.id"
              type="button"
              @click="selectMaterialPresentation(pres)"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                !isCreatingPackageOnTheFly && currentMaterialPresentation?.id === pres.id
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">
                {{ pres.name }}
              </div>
              <div class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                x{{ pres.factor }} {{ baseMaterialUnit }}
              </div>
            </button>

            <button
              type="button"
              @click="activateNewPackageOnTheFly"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus border-dashed"
              :class="[
                isCreatingPackageOnTheFly
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-primary/60',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-primary">
                + Otro empaque
              </div>
              <div class="text-xs text-wala-ink-muted mt-1">
                Se guarda automático
              </div>
            </button>
          </div>
        </div>

        <!-- Panel "La Casera": Presets + Nombre + Contenido del Empaque -->
        <div
          v-if="isCustomPackageActive"
          class="p-3.5 rounded-xl bg-wala-quote/70 border border-wala-divider space-y-3"
        >
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="preset in currentPackagePresets"
              :key="preset.id"
              type="button"
              @click="applyPackagePreset(preset)"
              class="px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors wala-focus"
              :class="[
                selectedPresetId === preset.id
                  ? 'bg-wala-primary text-white'
                  : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:border-wala-primary/50',
              ]"
            >
              {{ preset.label }}
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="space-y-1">
              <label class="block text-xs font-semibold text-wala-ink">
                Nombre del empaque *
              </label>
              <input
                v-model="customPackageName"
                type="text"
                placeholder="Ej: Paquete, Caja, Saco"
                class="w-full min-h-[48px] px-3.5 py-2.5 border border-wala-divider bg-wala-surface rounded-xl text-base text-wala-ink font-medium focus:border-wala-primary wala-focus"
              />
            </div>

            <div class="space-y-1">
              <label class="block text-xs font-semibold text-wala-ink">
                ¿Cuánto trae cada empaque? ({{ baseMaterialUnit }}) *
              </label>
              <input
                v-model.number="customPackageFactor"
                type="number"
                min="0.001"
                step="any"
                :placeholder="String(activePresetPlaceholder)"
                class="w-full min-h-[48px] px-3.5 py-2.5 border border-wala-divider bg-wala-surface rounded-xl text-base text-center font-bold text-wala-ink tabular-nums focus:border-wala-primary wala-focus"
              />
            </div>
          </div>
          <p v-if="customPackageFactor === 1" class="text-xs text-wala-out font-medium">
            Para empaque, ingresa una cantidad distinta a 1 {{ baseMaterialUnit }}.
          </p>
        </div>
      </div>

      <!-- Formulario: Cantidad y Costo -->
      <Transition name="wala-slide">
        <div
          v-if="transactionStore.itemToAddInExpenseMaterial.value.description"
          class="space-y-3"
        >
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <!-- Cantidad -->
            <div class="space-y-1.5">
              <label class="text-sm font-medium text-wala-ink">
                Cantidad comprada
                <span class="text-xs text-wala-primary font-semibold">
                  ({{ activePresentationLabel }})
                </span>
              </label>
              <div class="relative">
                <input
                  ref="quantityInputMaterial"
                  v-model.number="
                    transactionStore.itemToAddInExpenseMaterial.value.quantity
                  "
                  type="number"
                  placeholder="0"
                  :min="isFractionalMaterialPres ? 0.01 : 1"
                  :step="isFractionalMaterialPres ? 0.01 : 1"
                  @keydown.enter="focusCostInput"
                  class="w-full min-h-[48px] px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-center text-base font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                />
                <div
                  class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 bg-wala-primary rounded-full"
                ></div>
              </div>
              <p
                v-if="quantityValidationError"
                class="text-xs text-wala-out font-medium"
              >
                {{ quantityValidationError }}
              </p>
              <p
                v-else-if="
                  activeConversionFactor !== 1 &&
                  transactionStore.itemToAddInExpenseMaterial.value.quantity > 0
                "
                class="text-xs text-wala-in font-medium flex items-center gap-1 tabular-nums"
              >
                <Check class="w-3.5 h-3.5 shrink-0" />
                <span>Entrarán {{ equivalentMaterialBaseQty }} {{ baseMaterialUnit }} a tu almacén</span>
              </p>
              <p v-else class="text-xs text-wala-ink-muted">
                ¿Cuántos {{ activePresentationLabel }} compraste?
              </p>
            </div>

            <!-- Costo por presentación o unidad -->
            <div class="space-y-1.5">
              <label class="text-sm font-medium text-wala-ink">
                ¿Cuánto pagaste por cada {{ activePresentationLabel }}? (S/)
              </label>
              <div class="relative">
                <input
                  ref="costInputMaterial"
                  v-model.number="
                    transactionStore.itemToAddInExpenseMaterial.value.cost
                  "
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  @keydown.enter="handleAddMaterialOnEnter"
                  class="w-full min-h-[48px] px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-center text-base font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                />
                <div
                  class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 bg-wala-out rounded-full"
                ></div>
              </div>
              <p
                v-if="
                  activeConversionFactor !== 1 &&
                  transactionStore.itemToAddInExpenseMaterial.value.cost > 0
                "
                class="text-xs text-wala-system font-medium tabular-nums"
              >
                Costo por {{ baseMaterialUnit }}: S/ {{ equivalentMaterialUnitCost.toFixed(2) }} / {{ baseMaterialUnit }}
              </p>
              <p v-else class="text-xs text-wala-ink-muted">
                Costo por {{ activePresentationLabel }}
              </p>
            </div>
          </div>

          <!-- Comprobación didáctica en vivo ("La Casera") -->
          <div
            v-if="
              activeConversionFactor !== 1 &&
              transactionStore.itemToAddInExpenseMaterial.value.quantity > 0 &&
              transactionStore.itemToAddInExpenseMaterial.value.cost > 0
            "
            class="p-3 rounded-xl bg-wala-in-soft/60 border border-wala-in/25 text-xs text-wala-ink space-y-1 tabular-nums"
          >
            <div class="font-semibold text-wala-in flex items-center gap-1.5">
              <Check class="w-4 h-4 shrink-0" />
              <span>
                Resumen de conversión: {{ transactionStore.itemToAddInExpenseMaterial.value.quantity }} {{ activePresentationLabel }}
                = {{ equivalentMaterialBaseQty }} {{ baseMaterialUnit }} a S/ {{ equivalentMaterialUnitCost.toFixed(2) }} c/u
              </span>
            </div>
            <div class="text-wala-ink-secondary">
              Comprobación: {{ transactionStore.itemToAddInExpenseMaterial.value.quantity }} × S/ {{ Number(transactionStore.itemToAddInExpenseMaterial.value.cost).toFixed(2) }}
              = <strong class="text-wala-ink">S/ {{ (Number(transactionStore.itemToAddInExpenseMaterial.value.quantity) * Number(transactionStore.itemToAddInExpenseMaterial.value.cost)).toFixed(2) }}</strong>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Botón Agregar Material -->
      <button
        type="button"
        @click="handleAddMaterial"
        :disabled="!canAddMaterial"
        class="w-full py-3 bg-wala-primary hover:bg-wala-primary-hover text-white font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 wala-focus"
      >
        <KeyframePlus class="w-5 h-5" />
        Agregar Material
      </button>

      <!-- Lista de materiales agregados -->
      <div
        class="space-y-3 pt-2 border-t border-wala-divider"
        v-if="
          transactionStore.transactionToAdd.value.materialItems &&
          transactionStore.transactionToAdd.value.materialItems.length > 0
        "
      >
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-wala-ink">
            Materiales Agregados
          </h3>
          <div
            v-if="
              transactionStore.transactionToAdd.value.materialItems &&
              transactionStore.transactionToAdd.value.materialItems.length > 0
            "
            class="text-xs text-wala-ink-muted font-medium tabular-nums"
          >
            {{ transactionStore.transactionToAdd.value.materialItems.length }}
            material{{
              transactionStore.transactionToAdd.value.materialItems.length > 1
                ? "es"
                : ""
            }}
          </div>
        </div>

        <!-- Lista de items -->
        <div class="space-y-3">
          <template
            v-if="
              transactionStore.transactionToAdd.value.materialItems &&
              transactionStore.transactionToAdd.value.materialItems.length > 0
            "
          >
            <div class="bg-wala-surface sm:bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider">
              <div
                v-for="material in transactionStore.transactionToAdd.value
                  .materialItems"
                :key="material.uuid"
                class="p-3.5"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1 flex-wrap">
                      <h4 class="font-semibold text-sm text-wala-ink truncate">
                        {{ material.description }}
                      </h4>
                      <span
                        v-if="material.variantLabel"
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider shrink-0"
                      >
                        {{ material.variantLabel }}
                      </span>
                      <span
                        v-if="material.oldOrNewProduct === 'new'"
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-in-soft text-wala-in shrink-0"
                      >
                        Nuevo · {{ material.productType === 'RAW_MATERIAL' ? 'Insumo' : 'Mercadería' }}
                      </span>
                    </div>
                    <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-wala-ink-secondary tabular-nums">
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
                      <span>•</span>
                      <span>
                        S/ {{ material.cost?.toFixed(2) || "0.00" }}/{{ material.presentationName || material.unit || "uni" }}
                        <span v-if="material.conversionFactor && material.conversionFactor !== 1" class="text-xs text-wala-ink-muted">
                          (S/ {{ (material.baseUnitCost ?? (material.cost / material.conversionFactor)).toFixed(2) }}/{{ material.unit }})
                        </span>
                      </span>
                      <span>•</span>
                      <span class="font-semibold text-wala-ink">
                        Total: S/ {{ ((material.cost || 0) * (material.quantity || 0)).toFixed(2) }}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    @click="
                      transactionStore.removeMaterialItemFromExpense(
                        material.uuid,
                      )
                    "
                    class="shrink-0 p-1.5 text-wala-ink-muted hover:text-wala-out hover:bg-wala-out-soft rounded-lg transition-colors wala-focus"
                  >
                    <Xmark class="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            <!-- Total -->
            <div
              class="bg-wala-quote rounded-xl p-4 border border-wala-divider"
            >
              <div class="flex items-center justify-between tabular-nums">
                <div class="flex items-center gap-2">
                  <Package class="w-5 h-5 text-wala-out" />
                  <span class="font-semibold text-wala-ink">
                    Total de Compra
                  </span>
                </div>
                <span class="font-display text-xl font-extrabold text-wala-out">
                  S/ {{ getMaterialsTotal().toFixed(2) }}
                </span>
              </div>
            </div>
          </template>

          <!-- Estado vacío -->
          <div v-else class="text-center py-6">
            <div
              class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mx-auto mb-3"
            >
              <Package class="w-5 h-5 text-wala-ink-muted" />
            </div>
            <h3 class="font-semibold text-sm text-wala-ink-secondary mb-1">
              No hay materiales agregados
            </h3>
            <p class="text-xs text-wala-ink-muted">
              Busca y agrega materiales para registrar la compra
            </p>
          </div>
        </div>
      </div>

      <!-- Respaldo por Cotización / Alerta de Umbral sin Cotización -->
      <div
        v-if="linkedQuoteId"
        class="bg-wala-in-soft border border-wala-in/25 rounded-xl px-4 py-2.5 text-xs font-semibold text-wala-in flex items-center gap-2"
      >
        <Check class="w-4 h-4 shrink-0" />
        <span>Compra respaldada por cotización comparada</span>
      </div>
      <div
        v-else-if="
          purchaseQuoteThreshold > 0 &&
          getMaterialsTotal() >= purchaseQuoteThreshold
        "
        class="bg-wala-highlight/70 border border-wala-divider rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-wala-ink tabular-nums"
      >
        <span class="flex items-center gap-1.5">
          <WarningTriangle class="w-4 h-4 text-wala-primary shrink-0" />
          <span>Compra ≥ umbral de cotización (S/ {{ Number(purchaseQuoteThreshold).toFixed(2) }}) sin cotización vinculada.</span>
        </span>
        <router-link
          :to="`/business/${route.params.businessId || businessStore.business?.id}/suppliers`"
          class="font-bold text-wala-primary underline shrink-0 wala-focus"
        >
          Comparar cotizaciones →
        </router-link>
      </div>

      <!-- Verificación de recepción (Opcional) -->
      <div
        v-if="
          transactionStore.transactionToAdd.value.materialItems &&
          transactionStore.transactionToAdd.value.materialItems.length > 0
        "
        class="bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider border border-wala-divider rounded-xl p-4 space-y-2.5"
      >
        <p class="text-xs font-bold text-wala-ink-secondary uppercase tracking-wider">
          Verificación de recepción (Opcional)
        </p>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-wala-ink">
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="deliveryCheck.qtyMatch" type="checkbox" class="rounded accent-wala-primary wala-focus" />
            <span>Cantidad completa</span>
          </label>
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="deliveryCheck.qualityOk" type="checkbox" class="rounded accent-wala-primary wala-focus" />
            <span>Calidad conforme</span>
          </label>
          <label class="inline-flex items-center gap-2 cursor-pointer">
            <input v-model="deliveryCheck.priceMatch" type="checkbox" class="rounded accent-wala-primary wala-focus" />
            <span>Precio coincide con lo acordado</span>
          </label>
        </div>
      </div>

      <!-- Campo de notas para materials -->
      <div
        class="space-y-2"
        v-if="
          transactionStore.transactionToAdd.value.materialItems &&
          transactionStore.transactionToAdd.value.materialItems.length > 0
        "
      >
        <label class="text-sm font-semibold text-wala-ink"
          >Notas (opcional)</label
        >
        <textarea
          v-model="transactionStore.transactionToAdd.value.notes"
          data-preserve-case="true"
          placeholder="Agregar observaciones sobre esta compra de materiales..."
          rows="3"
          class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus transition-colors resize-none"
        ></textarea>
        <p class="text-xs text-wala-ink-muted">
          Puedes agregar detalles adicionales sobre esta compra
        </p>
      </div>
    </div>

    <!-- ========================================== -->
    <!-- FLUJO PARA OWNER_DRAW (Retiro personal)    -->
    <!-- ========================================== -->
    <div
      v-else-if="transactionStore.transactionToAdd.value.category === 'owner_draw'"
      class="space-y-6"
    >
      <div class="p-4 rounded-xl bg-wala-quote border border-wala-divider flex items-start gap-3">
        <div class="w-9 h-9 rounded-lg bg-wala-primary text-white flex items-center justify-center shrink-0 mt-0.5 font-display font-bold">
          S/
        </div>
        <div class="space-y-1">
          <h3 class="text-sm font-bold text-wala-ink">
            Retiro personal del dueño (No operativo)
          </h3>
          <p class="text-xs text-wala-ink-secondary leading-relaxed">
            Este retiro descuenta el dinero de tu Caja o Banco hoy, pero se registra separado de los gastos operativos para no distorsionar la ganancia real de tu negocio.
          </p>
        </div>
      </div>

      <!-- Motivo del retiro -->
      <div class="space-y-2.5">
        <label class="text-base font-semibold text-wala-ink block">
          ¿Para qué fue este retiro personal?
        </label>
        <input
          v-model="withdrawalReason"
          type="text"
          data-preserve-case="true"
          placeholder="Ej: Almuerzo familiar, colegio, gastos de casa"
          class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus transition-colors"
        />
        <div class="flex flex-wrap gap-2">
          <button
            v-for="chip in ['Gastos del hogar', 'Uso personal', 'Alimentación', 'Salud / Educación']"
            :key="chip"
            type="button"
            @click="withdrawalReason = chip"
            class="px-3 py-1 rounded-full text-xs font-medium bg-wala-surface text-wala-ink-secondary border border-wala-divider hover:bg-wala-muted hover:text-wala-ink transition-colors wala-focus"
          >
            {{ chip }}
          </button>
        </div>
      </div>

      <!-- Monto -->
      <div class="space-y-2.5">
        <label class="text-base font-semibold text-wala-ink block">
          Monto retirado (S/)
        </label>
        <div class="relative">
          <input
            v-model.number="amount"
            @keyup.enter="addExpenseHandler"
            type="number"
            step="0.01"
            min="0"
            placeholder="0.00"
            class="w-full pl-8 pr-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-center font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
          />
          <div class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 bg-wala-primary rounded-full"></div>
        </div>
        <div class="flex flex-col gap-1">
          <p
            v-if="
              transactionStore.transactionToAdd.value.account &&
              maxAmount !== Infinity &&
              maxAmount > 0
            "
            class="text-xs text-wala-system font-medium tabular-nums"
          >
            Saldo disponible en {{ selectedAccountLabel }}: S/
            {{ maxAmount.toFixed(2) }}
          </p>
          <p
            v-else-if="transactionStore.transactionToAdd.value.account"
            class="text-xs text-wala-primary font-medium flex items-center gap-1.5"
          >
            <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
            <span>No hay saldo suficiente en {{ selectedAccountLabel }}</span>
          </p>
        </div>
      </div>

      <!-- Notas -->
      <div class="space-y-2">
        <label class="text-sm font-semibold text-wala-ink block">Notas (opcional)</label>
        <textarea
          v-model="transactionStore.transactionToAdd.value.notes"
          data-preserve-case="true"
          placeholder="Detalle adicional si lo necesitas..."
          rows="2"
          class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus transition-colors resize-none"
        ></textarea>
      </div>
    </div>

    <!-- ========================================== -->
    <!-- FLUJO PARA LABOR/OVERHEAD (Gastos Simples) -->
    <!-- ========================================== -->
    <div v-else class="space-y-6">
      <!-- Selector de destinatario para Salarios del equipo (labor) -->
      <div
        v-if="transactionStore.transactionToAdd.value.category === 'labor'"
        class="space-y-3"
      >
        <div class="space-y-1">
          <h3 class="text-base font-semibold text-wala-ink">
            ¿A quién corresponde este salario?
          </h3>
          <p class="text-xs text-wala-ink-muted">
            Selecciona si es para el dueño, un familiar o alguien más del equipo
          </p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <!-- Salario del dueño -->
          <button
            type="button"
            @click="selectLaborRecipient('owner_salary')"
            :class="[
              'w-full p-4 rounded-xl transition-colors flex flex-row sm:flex-col items-center sm:items-start gap-3 text-left wala-focus',
              laborRecipient === 'owner_salary'
                ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/40 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <Wallet
              :class="[
                'w-6 h-6 shrink-0',
                laborRecipient === 'owner_salary' ? 'text-wala-system' : 'text-wala-system/80',
              ]"
            />
            <div class="flex-1 min-w-0">
              <span class="text-sm font-semibold block text-wala-ink">Salario del dueño</span>
              <span class="text-xs text-wala-ink-muted block mt-0.5">Tu sueldo fijo asignado</span>
            </div>
          </button>

          <!-- Salario de los familiares -->
          <button
            type="button"
            @click="selectLaborRecipient('family_salary')"
            :class="[
              'w-full p-4 rounded-xl transition-colors flex flex-row sm:flex-col items-center sm:items-start gap-3 text-left wala-focus',
              laborRecipient === 'family_salary'
                ? 'border-2 border-wala-in bg-wala-in-soft/60 text-wala-ink'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-in/40 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <Group
              :class="[
                'w-6 h-6 shrink-0',
                laborRecipient === 'family_salary' ? 'text-wala-in' : 'text-wala-in/80',
              ]"
            />
            <div class="flex-1 min-w-0">
              <span class="text-sm font-semibold block text-wala-ink">Salario de los familiares</span>
              <span class="text-xs text-wala-ink-muted block mt-0.5">Familiar que trabaja en el negocio</span>
            </div>
          </button>

          <!-- Otro miembro del equipo -->
          <button
            type="button"
            @click="selectLaborRecipient('other')"
            :class="[
              'w-full p-4 rounded-xl transition-colors flex flex-row sm:flex-col items-center sm:items-start gap-3 text-left wala-focus',
              laborRecipient === 'other'
                ? 'border-2 border-wala-ink bg-wala-quote text-wala-ink'
                : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-ink/30 hover:text-wala-ink border border-wala-divider',
            ]"
          >
            <User
              :class="[
                'w-6 h-6 shrink-0',
                laborRecipient === 'other' ? 'text-wala-ink' : 'text-wala-ink-secondary',
              ]"
            />
            <div class="flex-1 min-w-0">
              <span class="text-sm font-semibold block text-wala-ink">Otro miembro del equipo</span>
              <span class="text-xs text-wala-ink-muted block mt-0.5">Empleados, jornales u honorarios</span>
            </div>
          </button>
        </div>
      </div>

      <!-- Tarjeta neutra sutil cuando aún no se elige destinatario en labor -->
      <div
        v-if="
          transactionStore.transactionToAdd.value.category === 'labor' &&
          !laborRecipient
        "
        class="p-4 rounded-xl bg-wala-muted/50 border border-dashed border-wala-divider text-center text-sm text-wala-ink-muted"
      >
        Selecciona una opción arriba para continuar con los detalles del salario
      </div>

      <!-- Campos inferiores (si es overhead, o labor con destinatario elegido) -->
      <div
        v-if="
          transactionStore.transactionToAdd.value.category === 'overhead' ||
          (transactionStore.transactionToAdd.value.category === 'labor' &&
            laborRecipient)
        "
        class="space-y-6"
      >
        <!-- Flujo Salario del dueño -->
        <template
          v-if="
            transactionStore.transactionToAdd.value.category === 'labor' &&
            laborRecipient === 'owner_salary'
          "
        >
          <!-- Banner auxiliar para Salario del dueño -->
          <div
            class="p-4 rounded-xl bg-wala-system-soft/60 border border-wala-system/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div class="space-y-0.5">
              <p class="text-sm font-bold text-wala-ink">
                Pago de Salario del Dueño
              </p>
              <p
                v-if="ownerProfileConfig.ownerSalaryAmount > 0"
                class="text-xs text-wala-ink-secondary tabular-nums"
              >
                Sueldo fijado en tu perfil:
                <strong class="text-wala-ink"
                  >S/
                  {{
                    Number(ownerProfileConfig.ownerSalaryAmount).toFixed(2)
                  }}</strong
                >
                ({{ ownerSalaryFrequencyLabel }})
              </p>
              <p v-else class="text-xs text-wala-ink-secondary">
                Tip WALA: Puedes fijar tu sueldo en Datos del Negocio para
                pre-llenarlo automáticamente.
              </p>
            </div>
            <button
              v-if="ownerProfileConfig.ownerSalaryAmount > 0"
              type="button"
              @click="amount = Number(ownerProfileConfig.ownerSalaryAmount)"
              class="px-3 py-1.5 rounded-lg bg-wala-system hover:bg-wala-system-hover text-white text-xs font-semibold shrink-0 tabular-nums wala-focus"
            >
              Aplicar S/
              {{ Number(ownerProfileConfig.ownerSalaryAmount).toFixed(2) }}
            </button>
          </div>

          <!-- Input editable de descripción del gasto -->
          <div class="space-y-2">
            <label class="text-base font-semibold text-wala-ink block">
              Descripción del gasto
            </label>
            <input
              v-model="description"
              @input="transactionStore.setExpenseDescription(description)"
              type="text"
              data-preserve-case="true"
              placeholder="Salario del dueño"
              class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus transition-colors"
            />
          </div>
        </template>

        <!-- Flujo Salario de los familiares -->
        <div
          v-else-if="
            transactionStore.transactionToAdd.value.category === 'labor' &&
            laborRecipient === 'family_salary'
          "
          class="p-4 rounded-xl bg-wala-in-soft/50 border border-wala-in/25 space-y-3"
        >
          <div>
            <p class="text-sm font-bold text-wala-ink">
              Pago de Salario a Familiar
            </p>
            <p class="text-xs text-wala-ink-secondary">
              Indica el nombre o parentesco del familiar que apoya en el negocio
            </p>
          </div>
          <input
            v-model="familyMemberName"
            type="text"
            data-preserve-case="true"
            placeholder="Ej: Hermano (apoyo taller), Esposa (caja/ventas)"
            class="w-full px-3.5 py-2.5 bg-wala-surface border border-wala-divider rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus"
          />
        </div>

        <!-- Campo de búsqueda de gasto (other en labor u overhead) -->
        <div v-else class="space-y-3">
          <label class="text-base font-semibold text-wala-ink">
            Descripción del Gasto
          </label>

          <!-- Componente de búsqueda asíncrona -->
          <SearchExpenseAsync
            :category="transactionStore.transactionToAdd.value.category"
            :exclude-subcategories="
              transactionStore.transactionToAdd.value.category === 'labor'
                ? ['owner_salary', 'family_salary']
                : []
            "
            @update:expenseToAdd="handleExpenseSelected"
          />

          <!-- Mostrar gasto seleccionado -->
          <div
            v-if="description"
            class="p-3.5 bg-wala-quote border border-wala-divider rounded-xl"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 mb-0.5 flex-wrap">
                  <span class="text-sm font-semibold text-wala-ink truncate">
                    {{ description }}
                  </span>
                  <span
                    v-if="expenseType === 'new'"
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-system-soft text-wala-system"
                  >
                    Nuevo
                  </span>
                  <span
                    v-else-if="selectedExpenseMetadata"
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-in-soft text-wala-in"
                  >
                    Recurrente
                  </span>
                </div>
              </div>

              <!-- Botón para limpiar selección -->
              <button
                type="button"
                @click="clearExpenseSelection"
                class="shrink-0 p-1.5 text-wala-ink-muted hover:text-wala-out hover:bg-wala-surface rounded-lg transition-colors wala-focus"
                title="Cambiar gasto"
              >
                <Xmark class="w-4 h-4" />
              </button>
            </div>
          </div>

          <p class="text-xs text-wala-ink-muted">
            Busca gastos anteriores o registra uno nuevo
          </p>
        </div>

        <!-- Campo de costo -->
        <div class="space-y-2">
          <label class="text-base font-semibold text-wala-ink">Monto (S/)</label>
          <div class="relative">
            <input
              v-model.number="amount"
              @keyup.enter="addExpenseHandler"
              type="number"
              step="0.01"
              placeholder="0.00"
              class="w-full pl-8 pr-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-center font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
            />
            <div
              class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 bg-wala-out rounded-full"
            ></div>
          </div>
          <div class="flex flex-col gap-1">
            <p class="text-xs text-wala-ink-muted">Ingresa el monto total del gasto</p>
            <p
              v-if="
                transactionStore.transactionToAdd.value.account &&
                maxAmount !== Infinity &&
                maxAmount > 0
              "
              class="text-xs text-wala-system font-medium tabular-nums"
            >
              Saldo disponible en {{ selectedAccountLabel }}: S/
              {{ maxAmount.toFixed(2) }}
            </p>
            <p
              v-else-if="transactionStore.transactionToAdd.value.account"
              class="text-xs text-wala-primary font-medium flex items-center gap-1.5"
            >
              <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
              <span>No hay saldo suficiente en {{ selectedAccountLabel }}</span>
            </p>
          </div>
        </div>

        <!-- ========================================== -->
        <!-- CLASIFICACIÓN PAYLABOR                     -->
        <!-- ========================================== -->
        <Transition name="wala-slide">
          <div
            v-if="
              transactionStore.transactionToAdd.value.category === 'labor' &&
              (laborRecipient === 'owner_salary' ||
                laborRecipient === 'family_salary' ||
                (laborRecipient === 'other' &&
                  (expenseType === 'new' ||
                    (expenseType === 'old' && !selectedPayLabor))))
            "
            class="space-y-3"
          >
            <div class="space-y-1">
              <h3 class="text-base font-semibold text-wala-ink">
                Este pago corresponde principalmente a...
              </h3>
              <p class="text-xs text-wala-ink-muted">
                {{
                  laborRecipient === "owner_salary"
                    ? "Selecciona el rol principal que cumples en el negocio"
                    : laborRecipient === "family_salary"
                      ? "Selecciona el rol principal del familiar en el negocio"
                      : "Selecciona el rol principal del trabajador"
                }}
              </p>
            </div>

          <div class="grid grid-cols-1 gap-2.5">
            <!-- DIRECT_SERVICE -->
            <button
              v-if="visiblePayLaborRoles.DIRECT_SERVICE"
              type="button"
              @click="selectPayLaborRole('DIRECT_SERVICE')"
              :class="[
                'w-full p-3.5 rounded-xl transition-colors flex flex-row items-start gap-3 text-left wala-focus',
                selectedPayLabor === 'DIRECT_SERVICE'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                  : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/40 hover:text-wala-ink border border-wala-divider',
              ]"
            >
              <User
                :class="[
                  'w-5 h-5 shrink-0 mt-0.5',
                  selectedPayLabor === 'DIRECT_SERVICE' ? 'text-wala-system' : 'text-wala-ink-muted',
                ]"
              />
              <div class="flex-1 min-w-0">
                <span class="text-sm font-semibold block text-wala-ink"
                  >Atención directa / servicio profesional</span
                >
                <span class="text-xs text-wala-ink-muted block mt-0.5"
                  >El tiempo del trabajador se vende (psicólogo, estilista,
                  consultor)</span
                >
              </div>
            </button>

            <!-- PRODUCTION_SUPPORT -->
            <button
              v-if="visiblePayLaborRoles.PRODUCTION_SUPPORT"
              type="button"
              @click="selectPayLaborRole('PRODUCTION_SUPPORT')"
              :class="[
                'w-full p-3.5 rounded-xl transition-colors flex flex-row items-start gap-3 text-left wala-focus',
                selectedPayLabor === 'PRODUCTION_SUPPORT'
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50 text-wala-ink'
                  : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-primary/40 hover:text-wala-ink border border-wala-divider',
              ]"
            >
              <Settings
                :class="[
                  'w-5 h-5 shrink-0 mt-0.5',
                  selectedPayLabor === 'PRODUCTION_SUPPORT' ? 'text-wala-primary' : 'text-wala-ink-muted',
                ]"
              />
              <div class="flex-1 min-w-0">
                <span class="text-sm font-semibold block text-wala-ink"
                  >Producción general (cocina, taller, fábrica)</span
                >
                <span class="text-xs text-wala-ink-muted block mt-0.5"
                  >El trabajador habilita producción (cocinero, operador de
                  máquina)</span
                >
              </div>
            </button>

            <!-- ADMIN_SUPPORT -->
            <button
              v-if="visiblePayLaborRoles.ADMIN_SUPPORT"
              type="button"
              @click="selectPayLaborRole('ADMIN_SUPPORT')"
              :class="[
                'w-full p-3.5 rounded-xl transition-colors flex flex-row items-start gap-3 text-left wala-focus',
                selectedPayLabor === 'ADMIN_SUPPORT'
                  ? 'border-2 border-wala-ink bg-wala-quote text-wala-ink'
                  : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-ink/30 hover:text-wala-ink border border-wala-divider',
              ]"
            >
              <Page
                :class="[
                  'w-5 h-5 shrink-0 mt-0.5',
                  selectedPayLabor === 'ADMIN_SUPPORT' ? 'text-wala-ink' : 'text-wala-ink-muted',
                ]"
              />
              <div class="flex-1 min-w-0">
                <span class="text-sm font-semibold block text-wala-ink"
                  >Administración / apoyo</span
                >
                <span class="text-xs text-wala-ink-muted block mt-0.5"
                  >No produce ni atiende directamente (personal de caja, ventas,
                  limpieza)</span
                >
              </div>
            </button>
          </div>
        </div>
      </Transition>

      <!-- ========================================== -->
      <!-- CLASIFICACIÓN OVERHEAD (Solo overhead)     -->
      <!-- ========================================== -->
      <Transition name="wala-slide">
        <div
          v-if="
            transactionStore.transactionToAdd.value.category === 'overhead' &&
            expenseType === 'new' &&
            amount > 0
          "
          class="space-y-3"
        >
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-wala-ink">
              ¿Dónde impacta más este gasto?
            </h3>
            <p class="text-xs text-wala-ink-muted">
              Esto ayuda a clasificar correctamente tus costos
            </p>
          </div>

          <div class="grid grid-cols-1 gap-2.5">
            <!-- PRODUCE -->
            <button
              type="button"
              v-if="!isCommerceBusiness"
              @click="selectOverheadUsage('PRODUCE')"
              :class="[
                'w-full p-3.5 rounded-xl transition-colors flex flex-row items-start gap-3 text-left wala-focus',
                selectedOverheadUsage === 'PRODUCE'
                  ? 'border-2 border-wala-primary bg-wala-primary-soft/50 text-wala-ink'
                  : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-primary/40 hover:text-wala-ink border border-wala-divider',
              ]"
            >
              <Settings
                :class="[
                  'w-5 h-5 shrink-0 mt-0.5',
                  selectedOverheadUsage === 'PRODUCE' ? 'text-wala-primary' : 'text-wala-ink-muted',
                ]"
              />
              <div class="flex-1 min-w-0">
                <span class="text-sm font-semibold block text-wala-ink"
                  >En la producción o prestación de servicio</span
                >
                <span class="text-xs text-wala-ink-muted block mt-0.5"
                  >Cocina, taller, máquinas, energía productiva</span
                >
              </div>
            </button>

            <!-- ADMIN -->
            <button
              type="button"
              @click="selectOverheadUsage('ADMIN')"
              :class="[
                'w-full p-3.5 rounded-xl transition-colors flex flex-row items-start gap-3 text-left wala-focus',
                selectedOverheadUsage === 'ADMIN'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60 text-wala-ink'
                  : 'bg-wala-surface text-wala-ink-secondary hover:border-wala-system/40 hover:text-wala-ink border border-wala-divider',
              ]"
            >
              <Page
                :class="[
                  'w-5 h-5 shrink-0 mt-0.5',
                  selectedOverheadUsage === 'ADMIN' ? 'text-wala-system' : 'text-wala-ink-muted',
                ]"
              />
              <div class="flex-1 min-w-0">
                <span class="text-sm font-semibold block text-wala-ink"
                  >En la atención o gestión</span
                >
                <span class="text-xs text-wala-ink-muted block mt-0.5"
                  >Caja, agenda, ventas, oficina</span
                >
              </div>
            </button>
          </div>

          <!-- ========================================== -->
          <!-- SPLIT DE PRORRATEO (Solo overhead MIXED)   -->
          <!-- ========================================== -->
          <Transition name="wala-slide">
            <div
              v-if="selectedOverheadUsage === 'MIXED' && amount > 0"
              class="space-y-4 p-4 bg-wala-quote border border-wala-divider rounded-xl"
            >
              <div class="space-y-1">
                <h4 class="text-sm font-semibold text-wala-ink">
                  Prorratear el gasto
                </h4>
                <p class="text-xs text-wala-ink-secondary tabular-nums">
                  Ajusta cómo se distribuye S/
                  {{ amount?.toFixed(2) || "0.00" }} entre producción y gestión
                </p>
              </div>

              <!-- Slider visual -->
              <div class="space-y-3">
                <!-- Labels de porcentaje -->
                <div class="flex justify-between text-xs font-medium tabular-nums">
                  <span class="text-wala-primary"
                    >Producción {{ Math.round(producePercentage * 100) }}%</span
                  >
                  <span class="text-wala-system"
                    >Gestión {{ Math.round(adminPercentage * 100) }}%</span
                  >
                </div>

                <!-- Slider -->
                <div class="relative">
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    :value="Math.round(producePercentage * 100)"
                    @input="handleSliderChange($event.target.value)"
                    class="w-full h-2 bg-wala-divider rounded-lg appearance-none cursor-pointer slider-thumb wala-focus"
                  />
                </div>

                <!-- Inputs de montos -->
                <div class="grid grid-cols-2 gap-3">
                  <!-- Producción -->
                  <div class="space-y-1">
                    <label class="text-xs font-medium text-wala-primary"
                      >Producción (S/)</label
                    >
                    <input
                      :value="produceAmount.toFixed(2)"
                      @change="handleProduceAmountChange($event.target.value)"
                      type="number"
                      step="0.01"
                      min="0"
                      :max="amount"
                      class="w-full px-3 py-2 border border-wala-divider rounded-lg text-center text-sm font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus bg-wala-surface"
                    />
                  </div>
                  <!-- Gestión -->
                  <div class="space-y-1">
                    <label class="text-xs font-medium text-wala-system"
                      >Gestión (S/)</label
                    >
                    <input
                      :value="adminAmount.toFixed(2)"
                      @change="handleAdminAmountChange($event.target.value)"
                      type="number"
                      step="0.01"
                      min="0"
                      :max="amount"
                      class="w-full px-3 py-2 border border-wala-divider rounded-lg text-center text-sm font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus bg-wala-surface"
                    />
                  </div>
                </div>

                <!-- Barra visual de distribución -->
                <div class="flex h-2.5 rounded-full overflow-hidden">
                  <div
                    class="bg-wala-primary transition-all duration-300"
                    :style="{
                      width: `${Math.round(producePercentage * 100)}%`,
                    }"
                  ></div>
                  <div
                    class="bg-wala-system transition-all duration-300"
                    :style="{ width: `${Math.round(adminPercentage * 100)}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>

      <!-- Campo de notas -->
      <div class="space-y-2">
        <label class="text-sm font-semibold text-wala-ink"
          >Notas (opcional)</label
        >
        <textarea
          v-model="transactionStore.transactionToAdd.value.notes"
          data-preserve-case="true"
          placeholder="Agregar observaciones sobre este gasto..."
          rows="3"
          class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base sm:text-sm text-wala-ink placeholder-wala-ink-muted focus:border-wala-primary wala-focus transition-colors resize-none"
        ></textarea>
        <p class="text-xs text-wala-ink-muted">
          Puedes agregar detalles adicionales sobre este gasto
        </p>
      </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useExpensesStore } from "@/stores/expensesStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useTransactionFlowStore } from "@/stores/transaction/transactionFlowStore";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { useInventoryStore } from "@/stores/inventoryStore";
import { useToast } from "@/composables/useToast";
import { Package, Xmark, KeyframePlus, Wallet, Group, User, Check, WarningTriangle, Settings, Page } from "@iconoir/vue";
import { ref, computed, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import { getFirestore, doc, getDoc } from "firebase/firestore";
import appFirebase from "@/firebaseInit";
import SearchExpenseAsync from "./SearchExpenseAsync.vue";
import SearchProductForExpenseAsync from "./SearchProductForExpenseAsync.vue";
import {
  getPresentations,
  isFractionalUnit,
  toBaseQuantity,
  toBaseUnitCost,
  validateQuantity,
  normalizePresentationFactor,
} from "@/utils/presentationMath";
import {
  getAvailableUnitsForProductType,
  getPurchasePresetsForUnit,
  getUnitShortLabel,
} from "@/constants/presentations";
import { getBusinessCapabilities } from "@/utils/businessCapabilities";
import {
  getVisiblePayLaborRoles,
  classifyPayroll,
  classifyMaterials,
  classifyOperations,
  suggestSplit,
  Bucket,
} from "@/utils/expenseBucketClassifier";

// Computed
const isCommerceBusiness = computed(() => {
  return businessStore.business?.businessType === "RETAIL";
});

// ========================================
// ESTADO LOCAL
// ========================================

const route = useRoute();
const db = getFirestore(appFirebase);

// Para labor/overhead (gastos simples)
const description = ref("");
const amount = ref(null);
const selectedCategory = ref(null);
const expenseType = ref(null); // 'new' o 'old'
const selectedExpenseId = ref(null);
const selectedExpenseMetadata = ref(null);

// Presets Negocio y Dueño (Área 1)
const laborRecipient = ref(null); // 'owner_salary' | 'family_salary' | 'other' | null
const withdrawalReason = ref("");
const familyMemberName = ref("");
const ownerProfileConfig = ref({
  ownerSalaryAmount: null,
  ownerSalaryFrequency: "weekly",
  ownerSalaryTarget: null,
});

const ownerSalaryFrequencyLabel = computed(() => {
  const map = {
    weekly: "semanal",
    biweekly: "quincenal",
    monthly: "mensual",
  };
  return map[ownerProfileConfig.value.ownerSalaryFrequency] || "fijo";
});

watch(withdrawalReason, (val) => {
  if (transactionStore.transactionToAdd.value.category === "owner_draw") {
    const clean = (val || "").trim();
    const desc = clean ? `Retiro personal: ${clean}` : "Retiro personal del dueño";
    description.value = desc;
    transactionStore.setExpenseDescription(desc);
  }
});

watch(familyMemberName, (val) => {
  if (transactionStore.transactionToAdd.value.subcategory === "family_salary") {
    const clean = (val || "").trim();
    const desc = clean ? `Salario familiar: ${clean}` : "Salario de los familiares";
    description.value = desc;
    transactionStore.setExpenseDescription(desc);
  }
});

// Para clasificación PAYLABOR
const selectedPayLabor = ref(null); // 'DIRECT_SERVICE' | 'PRODUCTION_SUPPORT' | 'ADMIN_SUPPORT'

// Para clasificación OVERHEAD
const selectedOverheadUsage = ref(null); // 'PRODUCE' | 'ADMIN' | 'MIXED'
const producePercentage = ref(0);
const adminPercentage = ref(0);
const produceAmount = ref(0);
const adminAmount = ref(0);

// Referencias para inputs de materials
const quantityInputMaterial = ref(null);
const costInputMaterial = ref(null);

// ========================================
// STORES
// ========================================
const expensesStore = useExpensesStore();
const transactionStore = useTransactionStore();
const flow = useTransactionFlowStore();
const accountsBalanceStore = useAccountsBalanceStore();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const inventoryStore = useInventoryStore();
const { warning: toastWarning } = useToast();

const purchaseQuoteThreshold = ref(null);
const linkedQuoteId = ref(null);
const quoteThresholdToastShown = ref(false);
const deliveryCheck = ref({
  qtyMatch: false,
  qualityOk: false,
  priceMatch: false,
});

watch(
  deliveryCheck,
  (val) => {
    const anyChecked = val.qtyMatch || val.qualityOk || val.priceMatch;
    transactionStore.transactionToAdd.value.deliveryCheck = anyChecked
      ? { ...val }
      : null;
  },
  { deep: true }
);

// ========================================
// SALDOS ACTUALES DESDE ACCOUNTSBALANCESTORE
// ========================================

// Obtener saldos actuales directamente del store (que usa dailySummary)
const saldoActualCash = computed(() => accountsBalanceStore.saldoActualCash);
const saldoActualBank = computed(() => accountsBalanceStore.saldoActualBank);

// 🔄 Watch para detectar cambios en transacciones y recargar automáticamente
watch(
  () => accountsBalanceStore.transactions,
  async (newTransactions) => {
    if (newTransactions && newTransactions.length > 0) {
      console.log(
        "🔄 StepAddExpenseDetails - Detectados cambios en transacciones, recargando saldos...",
      );
      // Recargar dailySummary para obtener saldos actualizados
      await accountsBalanceStore.loadFromDailySummary();
    }
  },
  { deep: true },
);

// ========================================
// HANDLERS PARA LABOR/OVERHEAD
// ========================================

// Handler para cuando se selecciona un gasto
const handleExpenseSelected = (expenseData) => {
  description.value = expenseData.description;
  expenseType.value = expenseData.oldOrNewExpense;
  selectedExpenseId.value = expenseData.selectedExpenseId;

  console.log("🔍 DEBUG - Expense Selected:", {
    description: expenseData.description,
    oldOrNewExpense: expenseData.oldOrNewExpense,
    category: expenseData.category,
    expenseId: expenseData.selectedExpenseId,
  });

  if (expenseData.oldOrNewExpense === "old") {
    // Gasto existente
    selectedCategory.value = expenseData.category;
    selectedExpenseMetadata.value = expenseData.metadata;
  } else {
    // Gasto nuevo: resetear solo metadata, mantener categoría del paso anterior
    selectedExpenseMetadata.value = null;
    // La categoría se mantiene de StepExpenseType (no resetear)
  }

  // Actualizar stores
  transactionStore.setExpenseDescription(expenseData.description);
  transactionStore.transactionToAdd.value.expenseId =
    expenseData.selectedExpenseId;
  transactionStore.transactionToAdd.value.oldOrNewExpense =
    expenseData.oldOrNewExpense;

  if (expenseData.category) {
    transactionStore.setExpenseCategory(expenseData.category);
  }

  if (expenseData.subcategory) {
    transactionStore.setExpenseSubcategory(expenseData.subcategory);
  }

  if (expenseData.subsubcategory) {
    transactionStore.transactionToAdd.value.subsubcategory = expenseData.subsubcategory;
  }

  if (expenseData.paylabor) {
    selectedPayLabor.value = expenseData.paylabor;
    transactionStore.setPayLabor(expenseData.paylabor);
  } else if (
    transactionStore.transactionToAdd.value.category === "labor" &&
    expenseData.oldOrNewExpense === "new"
  ) {
    applySingleVisiblePayLaborIfApplicable();
  }

  if (expenseData.overheadUsage) {
    selectedOverheadUsage.value = expenseData.overheadUsage;
    transactionStore.setOverheadUsage(expenseData.overheadUsage);
  }

  if (expenseData.statementLine) {
    transactionStore.transactionToAdd.value.statementLine = expenseData.statementLine;
  }

  if (expenseData.bucket) {
    transactionStore.setBucket(expenseData.bucket);
  }

  if (expenseData.splits) {
    transactionStore.setSplits(expenseData.splits);
  }

  console.log("✅ DEBUG - After Selection:", {
    description: description.value,
    expenseType: expenseType.value,
    selectedCategory: selectedCategory.value,
    storeCategory: transactionStore.transactionToAdd.value.category,
    amount: amount.value,
  });
};

// Función para limpiar la selección
const clearExpenseSelection = () => {
  description.value = "";
  amount.value = null;
  // NO resetear selectedCategory - viene del paso anterior (StepExpenseType)
  expenseType.value = null;
  selectedExpenseId.value = null;
  selectedExpenseMetadata.value = null;

  // Reset clasificación
  selectedPayLabor.value = null;
  selectedOverheadUsage.value = null;
  producePercentage.value = 0;
  adminPercentage.value = 0;
  produceAmount.value = 0;
  adminAmount.value = 0;

  transactionStore.setExpenseDescription("");
  transactionStore.setExpenseAmount(0);
  // NO resetear category en el store - viene del paso anterior
  transactionStore.transactionToAdd.value.expenseId = null;
  transactionStore.transactionToAdd.value.oldOrNewExpense = null;
  transactionStore.setPayLabor(null);
  transactionStore.setOverheadUsage(null);
  transactionStore.setBucket(null);
  transactionStore.setSplits(null);
};

// ========================================
// HANDLERS PARA MATERIALS
// ========================================

/**
 * Computed: Determina si se puede agregar el material
 */
const capabilities = computed(() =>
  getBusinessCapabilities(businessStore.business?.businessType)
);

const isCooperativaAgricola = computed(() => {
  const industry = businessStore.business?.industry || userStore.currentBusiness?.industry;
  return industry === "cooperativa_agricola";
});

const canSelectRawMaterial = computed(
  () => capabilities.value.enableRawMaterials || isCooperativaAgricola.value
);

const newMaterialUnitOptions = computed(() =>
  getAvailableUnitsForProductType("MERCH")
);

const purchaseMode = ref("unit"); // 'unit' | 'package' (para material nuevo)
const isCreatingPackageOnTheFly = ref(false); // para material existente
const selectedPresetId = ref("preset_pack");
const customPackageName = ref("");
const customPackageFactor = ref(null);
const customPackageId = ref(`pres_${Date.now().toString(36)}`);
const activePresetPlaceholder = ref(16);

const isCustomPackageActive = computed(() => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  if (!mat.description) return false;
  if (mat.oldOrNewProduct === "new") {
    return purchaseMode.value === "package";
  }
  return isCreatingPackageOnTheFly.value;
});

const baseMaterialUnit = computed(
  () => transactionStore.itemToAddInExpenseMaterial.value.unit || "uni"
);

const baseUnitShortLabel = computed(() =>
  getUnitShortLabel(baseMaterialUnit.value)
);

const currentPackagePresets = computed(() =>
  getPurchasePresetsForUnit(baseMaterialUnit.value)
);

const availablePresentations = computed(() => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  if (!mat || !mat.description) return [];
  const pres = getPresentations({
    unit: mat.unit || "uni",
    price: 0,
    hasPresentations: Boolean(mat.hasPresentations),
    presentations: mat.presentations || [],
  });
  return pres.filter((p) => !p.usage || p.usage.includes("buy"));
});

const currentMaterialPresentation = computed(() => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  if (isCustomPackageActive.value) {
    return {
      id: customPackageId.value,
      name: customPackageName.value.trim() || "Empaque",
      factor: normalizePresentationFactor(customPackageFactor.value || 1),
    };
  }
  const pId = mat.presentationId;
  return (
    availablePresentations.value.find((p) => p.id === pId) ||
    availablePresentations.value[0] || {
      id: "pres_base",
      name: baseMaterialUnit.value.toUpperCase(),
      factor: 1,
    }
  );
});

const activeConversionFactor = computed(() => {
  if (isCustomPackageActive.value) {
    const raw = Number(customPackageFactor.value);
    return raw > 0 ? normalizePresentationFactor(raw) : 1;
  }
  return normalizePresentationFactor(currentMaterialPresentation.value?.factor || 1);
});

const activePresentationLabel = computed(() => {
  return currentMaterialPresentation.value?.name || baseMaterialUnit.value;
});

const isFractionalMaterialPres = computed(() => {
  return (
    activeConversionFactor.value === 1 &&
    isFractionalUnit(baseMaterialUnit.value)
  );
});

const equivalentMaterialBaseQty = computed(() => {
  const qty = Number(transactionStore.itemToAddInExpenseMaterial.value.quantity || 0);
  return toBaseQuantity(qty, activeConversionFactor.value);
});

const equivalentMaterialUnitCost = computed(() => {
  const costVal = Number(transactionStore.itemToAddInExpenseMaterial.value.cost || 0);
  return toBaseUnitCost(costVal, activeConversionFactor.value);
});

const quantityValidation = computed(() => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  if (!mat.quantity || mat.quantity <= 0) return { valid: true };
  return validateQuantity({
    qty: mat.quantity,
    presentation: currentMaterialPresentation.value,
    unit: baseMaterialUnit.value,
  });
});

const quantityValidationError = computed(() => {
  return quantityValidation.value.valid ? "" : quantityValidation.value.error;
});

const canAddMaterial = computed(() => {
  const material = transactionStore.itemToAddInExpenseMaterial.value;

  if (
    !material.description ||
    !material.quantity ||
    material.quantity <= 0 ||
    !material.cost ||
    material.cost <= 0 ||
    !material.unit
  ) {
    return false;
  }

  if (material.hasVariants && !material.variantId) {
    return false;
  }

  if (isCustomPackageActive.value) {
    const factorNum = Number(customPackageFactor.value);
    if (!customPackageName.value.trim() || !factorNum || factorNum <= 0 || factorNum === 1) {
      return false;
    }
  }

  if (!quantityValidation.value.valid) {
    return false;
  }

  return true;
});

const selectNewMaterialType = (type) => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  mat.productType = type;
  mat.presentationUsage = type === "RAW_MATERIAL" ? ["buy"] : ["buy", "sell"];
};

const applyPackagePreset = (preset) => {
  if (!preset) return;
  selectedPresetId.value = preset.id;
  customPackageName.value = preset.name || "";
  customPackageFactor.value = preset.factor ?? null;
  activePresetPlaceholder.value = preset.placeholderFactor || preset.factor || 16;

  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  const baseCost = Number(mat.baseCost || 0);
  if (mat.oldOrNewProduct === "old" && baseCost > 0 && preset.factor) {
    mat.cost = Math.round((baseCost * preset.factor + Number.EPSILON) * 100) / 100;
  }
};

const resetPackageState = () => {
  purchaseMode.value = "unit";
  isCreatingPackageOnTheFly.value = false;
  selectedPresetId.value = "preset_pack";
  customPackageName.value = "";
  customPackageFactor.value = null;
  customPackageId.value = `pres_${Date.now().toString(36)}`;
};

const setPurchaseMode = (mode) => {
  purchaseMode.value = mode;
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  if (mode === "unit") {
    mat.presentationId = "pres_base";
    mat.presentationName = baseMaterialUnit.value.toUpperCase();
    mat.conversionFactor = 1;
    mat.isNewPresentationOnTheFly = false;
  } else {
    customPackageId.value = `pres_${Date.now().toString(36)}`;
    const presets = currentPackagePresets.value;
    applyPackagePreset(presets[0]);
  }
};

const activateNewPackageOnTheFly = () => {
  isCreatingPackageOnTheFly.value = true;
  customPackageId.value = `pres_${Date.now().toString(36)}`;
  const presets = currentPackagePresets.value;
  applyPackagePreset(presets[0]);
};

const selectMaterialPresentation = (pres) => {
  isCreatingPackageOnTheFly.value = false;
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  mat.presentationId = pres.id;
  mat.presentationName = pres.name;
  mat.conversionFactor = normalizePresentationFactor(pres.factor || 1);
  mat.isNewPresentationOnTheFly = false;

  const baseCost = Number(mat.baseCost || 0);
  if (baseCost > 0) {
    mat.cost = Math.round((baseCost * mat.conversionFactor + Number.EPSILON) * 100) / 100;
  }
};

watch(
  () => [
    isCustomPackageActive.value,
    customPackageName.value,
    customPackageFactor.value,
    baseMaterialUnit.value,
  ],
  () => {
    const mat = transactionStore.itemToAddInExpenseMaterial.value;
    if (!mat.description) return;

    if (isCustomPackageActive.value) {
      mat.presentationId = customPackageId.value;
      mat.presentationName = customPackageName.value.trim();
      mat.conversionFactor = normalizePresentationFactor(customPackageFactor.value || 1);
      mat.isNewPresentationOnTheFly = mat.oldOrNewProduct === "old";
    } else if (mat.oldOrNewProduct === "new") {
      mat.presentationId = "pres_base";
      mat.presentationName = baseMaterialUnit.value.toUpperCase();
      mat.conversionFactor = 1;
      mat.isNewPresentationOnTheFly = false;
    }
  }
);

watch(
  () => transactionStore.itemToAddInExpenseMaterial.value.unit,
  (newUnit, oldUnit) => {
    if (
      oldUnit &&
      newUnit !== oldUnit &&
      transactionStore.itemToAddInExpenseMaterial.value.oldOrNewProduct === "new" &&
      purchaseMode.value === "package"
    ) {
      const presets = getPurchasePresetsForUnit(newUnit || "uni");
      applyPackagePreset(presets[0]);
    }
  }
);

watch(
  () => transactionStore.itemToAddInExpenseMaterial.value.selectedProductUuid,
  (newUuid) => {
    if (!newUuid) return;
    isCreatingPackageOnTheFly.value = false;
    const presList = availablePresentations.value;
    const initial = presList.find((p) => p.isBase) || presList[0];
    if (initial) {
      const mat = transactionStore.itemToAddInExpenseMaterial.value;
      mat.presentationId = initial.id;
      mat.presentationName = initial.name;
      mat.conversionFactor = normalizePresentationFactor(initial.factor || 1);
      mat.isNewPresentationOnTheFly = false;
    }
  }
);

const handleAddMaterial = () => {
  const mat = transactionStore.itemToAddInExpenseMaterial.value;
  const pres = currentMaterialPresentation.value;
  if (pres) {
    mat.presentationId = pres.id;
    mat.presentationName = pres.name;
    mat.conversionFactor = activeConversionFactor.value;
    mat.baseQuantity = equivalentMaterialBaseQty.value;
    mat.baseUnitCost = equivalentMaterialUnitCost.value;
    mat.isNewPresentationOnTheFly = mat.oldOrNewProduct === "old" && isCreatingPackageOnTheFly.value;
    if (mat.oldOrNewProduct === "new") {
      mat.presentationUsage = mat.productType === "RAW_MATERIAL" ? ["buy"] : ["buy", "sell"];
    }
  }

  const activeBusinessId = route.params.businessId || businessStore.business?.id;
  const prodId = mat.selectedProductUuid || mat.uuid;
  const existingProd = prodId
    ? (inventoryStore.allItemsInInventory.value || []).find((p) => p.uuid === prodId)
    : null;
  const prevCost = Number(existingProd?.cost || 0);
  const newUnitCost = pres
    ? Number(equivalentMaterialUnitCost.value || 0)
    : Number(mat.cost || 0);

  if (activeBusinessId && existingProd && prevCost > 0 && newUnitCost >= prevCost * 1.05) {
    const pct = Math.round(((newUnitCost - prevCost) / prevCost) * 100);
    toastWarning(
      `Este insumo subió ${pct}% vs. su costo anterior. Revisar precios de venta`,
      {
        duration: 4500,
        actionLink: {
          text: "Revisar precios de venta",
          route: `/business/${activeBusinessId}/inventory/product/${existingProd.uuid}/edit-economic-info`,
        },
      }
    );
  }

  transactionStore.addMaterialItemToExpense();
  resetPackageState();

  if (
    activeBusinessId &&
    purchaseQuoteThreshold.value > 0 &&
    getMaterialsTotal() >= purchaseQuoteThreshold.value &&
    !linkedQuoteId.value &&
    !quoteThresholdToastShown.value
  ) {
    quoteThresholdToastShown.value = true;
    toastWarning(
      `Compra supera tu umbral de S/ ${Number(purchaseQuoteThreshold.value).toFixed(2)}. Comparar cotizaciones`,
      {
        duration: 4500,
        actionLink: {
          text: "Comparar cotizaciones",
          route: `/business/${activeBusinessId}/suppliers`,
        },
      }
    );
  }
};

/**
 * Maneja el reset del material seleccionado
 */
const handleResetMaterial = () => {
  transactionStore.resetItemToAddInExpenseMaterial();
  resetPackageState();
};

/**
 * Enfoca el input de costo cuando se presiona Enter en cantidad
 */
const focusCostInput = () => {
  if (costInputMaterial.value) {
    costInputMaterial.value.focus();
  }
};

/**
 * Maneja el Enter en el input de costo
 */
const handleAddMaterialOnEnter = () => {
  if (canAddMaterial.value) {
    handleAddMaterial();
  }
};

/**
 * Calcula el total de materiales agregados
 */
const getMaterialsTotal = () => {
  if (!transactionStore.transactionToAdd.value.materialItems) {
    return 0;
  }

  return transactionStore.transactionToAdd.value.materialItems.reduce(
    (sum, material) => {
      return sum + (material.cost || 0) * (material.quantity || 0);
    },
    0,
  );
};

/**
 * Calcula el total del material actual (no agregado aún)
 */
const getCurrentItemTotal = () => {
  const material = transactionStore.itemToAddInExpenseMaterial.value;

  if (!material.cost || !material.quantity) {
    return 0;
  }

  return (material.cost || 0) * (material.quantity || 0);
};

/**
 * Computed: Verifica si el total excedería el saldo disponible
 */
const wouldExceedBalance = computed(() => {
  const selectedAccount = transactionStore.transactionToAdd.value.account;
  if (!selectedAccount) return false;

  const currentTotal = getMaterialsTotal();
  const newItemTotal = getCurrentItemTotal();
  return currentTotal + newItemTotal > maxAmount.value;
});

// ========================================
// CÁLCULO DE SALDO DISPONIBLE
// ========================================

// Tipo de negocio actual
const currentBusinessType = computed(
  () => businessStore.business?.businessType || null,
);

// Roles visibles de paylabor según tipo de negocio
const visiblePayLaborRoles = computed(() => {
  return getVisiblePayLaborRoles(currentBusinessType.value);
});

// ========================================
// HANDLERS PARA PAYLABOR
// ========================================

const selectPayLaborRole = (role) => {
  selectedPayLabor.value = role;
  transactionStore.setPayLabor(role);

  // Calcular bucket automáticamente
  const bucket = classifyPayroll(currentBusinessType.value, role);
  transactionStore.setBucket(bucket);
  transactionStore.setSplits(null);
};

const applySingleVisiblePayLaborIfApplicable = () => {
  const roles = visiblePayLaborRoles.value || {};
  const visibleKeys = Object.keys(roles).filter((key) => Boolean(roles[key]));
  if (visibleKeys.length === 1 && visibleKeys[0] === "ADMIN_SUPPORT") {
    selectPayLaborRole("ADMIN_SUPPORT");
  }
};

const selectLaborRecipient = (recipient) => {
  const previousRecipient = laborRecipient.value;
  const prevSubcategory = transactionStore.transactionToAdd.value.subcategory;
  const prevPreset = transactionStore.transactionToAdd.value.expensePreset;

  laborRecipient.value = recipient;

  // Limpiar selección previa de gasto
  selectedExpenseId.value = null;
  selectedExpenseMetadata.value = null;
  transactionStore.transactionToAdd.value.expenseId = null;

  if (recipient === "owner_salary") {
    transactionStore.setExpenseSubcategory("owner_salary");
    transactionStore.transactionToAdd.value.expensePreset = "owner_salary";
    transactionStore.transactionToAdd.value.statementLine = null;
    expenseType.value = "new";
    transactionStore.transactionToAdd.value.oldOrNewExpense = "new";

    const currentDesc = (description.value || "").trim();
    const isOtherTypeDesc =
      previousRecipient === "family_salary" ||
      previousRecipient === "other" ||
      (!previousRecipient &&
        prevSubcategory !== "owner_salary" &&
        prevPreset !== "owner_salary") ||
      !currentDesc ||
      currentDesc === "Salario de los familiares" ||
      currentDesc === "Salario a familiares" ||
      currentDesc.startsWith("Salario familiar:") ||
      currentDesc.startsWith("Retiro personal");

    if (isOtherTypeDesc) {
      description.value = "Salario del dueño";
    }
    transactionStore.setExpenseDescription(description.value);

    if (
      (!amount.value || amount.value <= 0) &&
      ownerProfileConfig.value.ownerSalaryAmount > 0
    ) {
      amount.value = Number(ownerProfileConfig.value.ownerSalaryAmount);
    }

    applySingleVisiblePayLaborIfApplicable();
  } else if (recipient === "family_salary") {
    transactionStore.setExpenseSubcategory("family_salary");
    transactionStore.transactionToAdd.value.expensePreset = "family_salary";
    transactionStore.transactionToAdd.value.statementLine = null;
    expenseType.value = "new";
    transactionStore.transactionToAdd.value.oldOrNewExpense = "new";

    description.value = familyMemberName.value.trim()
      ? `Salario familiar: ${familyMemberName.value.trim()}`
      : "Salario de los familiares";
    transactionStore.setExpenseDescription(description.value);

    applySingleVisiblePayLaborIfApplicable();
  } else if (recipient === "other") {
    const currentDesc = (description.value || "").trim();
    const cameFromSalaryPreset =
      previousRecipient === "owner_salary" ||
      previousRecipient === "family_salary" ||
      prevSubcategory === "owner_salary" ||
      prevSubcategory === "family_salary" ||
      prevPreset === "owner_salary" ||
      prevPreset === "family_salary" ||
      currentDesc === "Salario del dueño" ||
      currentDesc === "Salario de los familiares" ||
      currentDesc === "Salario a familiares" ||
      currentDesc.startsWith("Salario familiar:");

    transactionStore.setExpenseSubcategory(null);
    transactionStore.transactionToAdd.value.expensePreset = null;
    transactionStore.transactionToAdd.value.statementLine = null;

    if (cameFromSalaryPreset) {
      description.value = "";
      expenseType.value = null;
      transactionStore.setExpenseDescription("");
      transactionStore.transactionToAdd.value.oldOrNewExpense = null;
    }
  }
};

// ========================================
// HANDLERS PARA OVERHEAD USAGE
// ========================================

const selectOverheadUsage = (usage) => {
  selectedOverheadUsage.value = usage;
  transactionStore.setOverheadUsage(usage);

  if (usage === "MIXED" && amount.value > 0) {
    // Calcular split sugerido
    const suggested = suggestSplit(
      currentBusinessType.value,
      description.value,
    );
    producePercentage.value = suggested.produce;
    adminPercentage.value = suggested.admin;
    produceAmount.value =
      Math.round(amount.value * suggested.produce * 100) / 100;
    adminAmount.value =
      Math.round((amount.value - produceAmount.value) * 100) / 100;
    updateSplitsInStore();
    transactionStore.setBucket(null);
  } else if (usage === "PRODUCE") {
    transactionStore.setBucket(Bucket.MANUFACTURING_OH);
    transactionStore.setSplits(null);
    producePercentage.value = 0;
    adminPercentage.value = 0;
    produceAmount.value = 0;
    adminAmount.value = 0;
  } else if (usage === "ADMIN") {
    transactionStore.setBucket(Bucket.OVERHEAD);
    transactionStore.setSplits(null);
    producePercentage.value = 0;
    adminPercentage.value = 0;
    produceAmount.value = 0;
    adminAmount.value = 0;
  }
};

// Handler para el slider de prorrateo
const handleSliderChange = (value) => {
  const pct = parseInt(value) / 100;
  producePercentage.value = pct;
  adminPercentage.value = 1 - pct;
  produceAmount.value = Math.round(amount.value * pct * 100) / 100;
  adminAmount.value =
    Math.round((amount.value - produceAmount.value) * 100) / 100;
  updateSplitsInStore();
};

// Handler para input de monto producción
const handleProduceAmountChange = (value) => {
  const val = parseFloat(value) || 0;
  const clamped = Math.min(Math.max(val, 0), amount.value);
  produceAmount.value = Math.round(clamped * 100) / 100;
  adminAmount.value =
    Math.round((amount.value - produceAmount.value) * 100) / 100;
  if (amount.value > 0) {
    producePercentage.value = produceAmount.value / amount.value;
    adminPercentage.value = 1 - producePercentage.value;
  }
  updateSplitsInStore();
};

// Handler para input de monto gestión
const handleAdminAmountChange = (value) => {
  const val = parseFloat(value) || 0;
  const clamped = Math.min(Math.max(val, 0), amount.value);
  adminAmount.value = Math.round(clamped * 100) / 100;
  produceAmount.value =
    Math.round((amount.value - adminAmount.value) * 100) / 100;
  if (amount.value > 0) {
    adminPercentage.value = adminAmount.value / amount.value;
    producePercentage.value = 1 - adminPercentage.value;
  }
  updateSplitsInStore();
};

// Actualizar splits en el store
const updateSplitsInStore = () => {
  transactionStore.setSplits([
    {
      bucket: Bucket.MANUFACTURING_OH,
      amount: produceAmount.value,
      percentage: producePercentage.value,
    },
    {
      bucket: Bucket.OVERHEAD,
      amount: adminAmount.value,
      percentage: adminPercentage.value,
    },
  ]);
};

// Recalcular split cuando cambia el amount y está en MIXED
watch(amount, (newAmount) => {
  if (selectedOverheadUsage.value === "MIXED" && newAmount > 0) {
    produceAmount.value =
      Math.round(newAmount * producePercentage.value * 100) / 100;
    adminAmount.value =
      Math.round((newAmount - produceAmount.value) * 100) / 100;
    updateSplitsInStore();
  }
});

// Auto-clasificar materials al entrar al step
watch(
  () => transactionStore.transactionToAdd.value.category,
  (newCat, oldCat) => {
    if (newCat === "materials") {
      const bucket = classifyMaterials(currentBusinessType.value);
      transactionStore.setBucket(bucket);
    }
    // Solo resetear clasificación cuando cambia realmente la categoría (no en montaje inicial)
    if (oldCat !== undefined && newCat !== oldCat) {
      selectedPayLabor.value = null;
      selectedOverheadUsage.value = null;
      producePercentage.value = 0;
      adminPercentage.value = 0;
      produceAmount.value = 0;
      adminAmount.value = 0;
      transactionStore.setPayLabor(null);
      transactionStore.setOverheadUsage(null);
      transactionStore.setSplits(null);
      if (newCat !== "labor") {
        laborRecipient.value = null;
      }
    }
  },
  { immediate: true },
);

// Cargar transacciones del día, perfil del negocio y saldos al montar el componente
onMounted(async () => {
  console.log("🔄 StepAddExpenseDetails - Montando componente...");

  // Sincronizar categoría del store (del paso anterior) con la variable local
  if (transactionStore.transactionToAdd.value.category) {
    selectedCategory.value = transactionStore.transactionToAdd.value.category;
  }

  // Auto-clasificar materials también en onMounted
  if (transactionStore.transactionToAdd.value.category === "materials") {
    const bucket = classifyMaterials(currentBusinessType.value);
    transactionStore.setBucket(bucket);
  }

  // Cargar perfil financiero del negocio (sueldo configurado del dueño)
  const activeBusinessId = route.params.businessId || businessStore.business?.id;
  if (activeBusinessId) {
    try {
      const profileSnap = await getDoc(
        doc(db, "businesses", activeBusinessId, "settings", "businessProfile")
      );
      if (profileSnap.exists()) {
        const pData = profileSnap.data();
        ownerProfileConfig.value = {
          ownerSalaryAmount: pData.ownerSalaryAmount ? Number(pData.ownerSalaryAmount) : null,
          ownerSalaryFrequency: pData.ownerSalaryFrequency || "weekly",
          ownerSalaryTarget: pData.ownerSalaryTarget ? Number(pData.ownerSalaryTarget) : null,
        };
        if (pData.purchaseQuoteThreshold) {
          purchaseQuoteThreshold.value = Number(pData.purchaseQuoteThreshold);
        }
      }
    } catch (err) {
      console.warn("⚠️ No se pudo cargar businessProfile para pre-llenado:", err);
    }
  }

  // Asegurar catálogo de inventario cargado para alertas de incremento de costo (>=5%)
  if (
    selectedCategory.value === "materials" &&
    (!inventoryStore.allItemsInInventory.value || inventoryStore.allItemsInInventory.value.length === 0)
  ) {
    inventoryStore.getItemsInInventory().catch(() => {});
  }

  // Restaurar estado previo desde el store si existe (ej: regreso desde Paso 3 o deep-link)
  const txToAdd = transactionStore.transactionToAdd.value;
  if (txToAdd.amount && Number(txToAdd.amount) > 0) {
    amount.value = Number(txToAdd.amount);
  }
  if (txToAdd.description) {
    description.value = txToAdd.description;
  }
  if (txToAdd.paylabor) {
    selectedPayLabor.value = txToAdd.paylabor;
  }

  // Pre-llenado desde Promociones, Cotizaciones o Pagos Fijos (query params)
  if (route.query.quoteId) {
    linkedQuoteId.value = String(route.query.quoteId);
    transactionStore.transactionToAdd.value.quoteId = linkedQuoteId.value;
  }
  if (route.query.recurringId && route.query.recurringPeriod) {
    transactionStore.transactionToAdd.value.recurringId = String(route.query.recurringId);
    transactionStore.transactionToAdd.value.recurringPeriod = String(route.query.recurringPeriod);
  }
  if (route.query.prefillName && selectedCategory.value !== "materials") {
    expenseType.value = "new";
    transactionStore.transactionToAdd.value.oldOrNewExpense = "new";
    description.value = String(route.query.prefillName);
    transactionStore.setExpenseDescription(description.value);
  }
  if (
    route.query.prefillAmount &&
    selectedCategory.value !== "materials" &&
    Number(route.query.prefillAmount) > 0
  ) {
    amount.value = Number(route.query.prefillAmount);
  }

  // Inicializar presets de Área 1 (Negocio y Dueño)
  const currentCat = transactionStore.transactionToAdd.value.category;
  const currentSubcat = transactionStore.transactionToAdd.value.subcategory;
  const currentPreset = transactionStore.transactionToAdd.value.expensePreset;

  if (currentCat === "owner_draw") {
    expenseType.value = "new";
    transactionStore.transactionToAdd.value.oldOrNewExpense = "new";
    transactionStore.transactionToAdd.value.statementLine = "owner_draw";
    transactionStore.setExpenseSubcategory("personal_withdrawal");
    if (!withdrawalReason.value) {
      description.value = transactionStore.transactionToAdd.value.description || "Retiro personal del dueño";
      transactionStore.setExpenseDescription(description.value);
    }
  } else if (currentCat === "labor") {
    if (currentSubcat === "owner_salary" || currentPreset === "owner_salary") {
      selectLaborRecipient("owner_salary");
    } else if (currentSubcat === "family_salary" || currentPreset === "family_salary") {
      if (description.value && description.value.startsWith("Salario familiar: ")) {
        familyMemberName.value = description.value
          .slice("Salario familiar: ".length)
          .trim();
      }
      selectLaborRecipient("family_salary");
    } else if (transactionStore.transactionToAdd.value.description) {
      laborRecipient.value = "other";
      description.value = transactionStore.transactionToAdd.value.description;
      if (txToAdd.amount && Number(txToAdd.amount) > 0) {
        amount.value = Number(txToAdd.amount);
      }
      if (txToAdd.oldOrNewExpense) {
        expenseType.value = txToAdd.oldOrNewExpense;
      }
      if (txToAdd.expenseId) {
        selectedExpenseId.value = txToAdd.expenseId;
      }
      if (txToAdd.paylabor) {
        selectedPayLabor.value = txToAdd.paylabor;
      }
    } else {
      laborRecipient.value = null;
    }
  }

  // Cargar transacciones del día en transactionStore
  await transactionStore.getTransactionsToday();

  // Cargar transacciones en accountsBalanceStore y obtener saldos actuales
  const transactions = transactionStore.transactionsInStore.value || [];
  accountsBalanceStore.setTransactions(transactions);

  // Intentar cargar desde dailySummary para obtener saldos pre-calculados
  await accountsBalanceStore.loadFromDailySummary();

  console.log("✅ Saldos cargados:", {
    cash: saldoActualCash.value,
    bank: saldoActualBank.value,
  });

  console.log("🔍 DEBUG - Estado inicial del componente:", {
    category: transactionStore.transactionToAdd.value.category,
    selectedCategoryLocal: selectedCategory.value,
    expenseType: expenseType.value,
    amount: amount.value,
    description: description.value,
    businessType: currentBusinessType.value,
  });
});

// Calcular el monto máximo disponible basado en la cuenta seleccionada
const maxAmount = computed(() => {
  const selectedAccount = transactionStore.transactionToAdd.value.account;

  if (selectedAccount === "cash") {
    return Math.max(0, saldoActualCash.value);
  } else if (selectedAccount === "bank") {
    return Math.max(0, saldoActualBank.value);
  }

  return Infinity; // Devuelve infinito si no se ha elegido cuenta aún
});

// Etiqueta de la cuenta seleccionada
const selectedAccountLabel = computed(() => {
  const selectedAccount = transactionStore.transactionToAdd.value.account;
  const labels = {
    cash: "efectivo",
    bank: "digital/banco",
  };
  return labels[selectedAccount] || "cuenta";
});

// ========================================
// VALIDACIONES Y WATCHERS
// ========================================

// Observar cambios y actualizar los stores correspondientes
watch(selectedCategory, (newCategory) => {
  console.log("🔍 DEBUG - Category changed:", {
    newCategory,
    expenseType: expenseType.value,
    amount: amount.value,
  });
  transactionStore.setExpenseCategory(newCategory);
});

// Computed para verificar si todos los campos están completos (labor/overhead)
const isFormValid = computed(() => {
  // Si es materials, validar que haya items agregados
  if (transactionStore.transactionToAdd.value.category === "materials") {
    const hasMaterials =
      transactionStore.transactionToAdd.value.materialItems &&
      transactionStore.transactionToAdd.value.materialItems.length > 0;

    const totalIsValid =
      getMaterialsTotal() > 0;

    return hasMaterials && totalIsValid;
  }

  // Validación base: descripción, monto, categoría
  const baseValid =
    description.value &&
    description.value.trim() !== "" &&
    amount.value &&
    amount.value > 0 &&

    selectedCategory.value;

  if (!baseValid) return false;

  const category = transactionStore.transactionToAdd.value.category;
  const isNew = expenseType.value === "new";

  // Si es labor → debe tener destinatario elegido y paylabor para owner_salary, family_salary y other + new
  if (category === "labor") {
    if (!laborRecipient.value) return false;
    if (
      laborRecipient.value === "owner_salary" ||
      laborRecipient.value === "family_salary" ||
      (laborRecipient.value === "other" && isNew)
    ) {
      if (!selectedPayLabor.value) return false;
    }
  }

  // Si es overhead + new → debe tener overheadUsage
  if (category === "overhead" && isNew && amount.value > 0) {
    if (!selectedOverheadUsage.value) return false;

    // Si es MIXED → splits deben sumar correctamente
    if (selectedOverheadUsage.value === "MIXED") {
      const totalSplit = produceAmount.value + adminAmount.value;
      if (Math.abs(totalSplit - amount.value) > 0.02) return false;
    }
  }

  return true;
});

// Watch para actualizar el amount en transactionToAdd cuando cambia el total de materials
watch(
  () => getMaterialsTotal(),
  (newTotal) => {
    if (transactionStore.transactionToAdd.value.category === "materials") {
      transactionStore.setExpenseAmount(newTotal);
    }
  },
);

// Validar que el monto no exceda el máximo disponible (labor/overhead)
watch(amount, (newAmount) => {
  console.log("🔍 DEBUG - Amount changed:", {
    newAmount,
    category: transactionStore.transactionToAdd.value.category,
    expenseType: expenseType.value,
  });

  if (newAmount && newAmount > maxAmount.value) {
    // Limitar automáticamente al máximo disponible
    // Permite devengado sin recortar al saldo de caja
  }
  transactionStore.setExpenseAmount(amount.value);
  expensesStore.modifyExpenseToAddCost(amount.value);
});

// Handler para procesar el gasto (ya no es necesario pues se maneja desde NavigationBtnBARB)
const addExpenseHandler = async () => {
  if (!isFormValid.value) {
    return;
  }

  // Configurar la cuenta en el expensesStore
  expensesStore.modifyExpenseToAddAccount(
    transactionStore.transactionToAdd.value.account,
  );

  flow.nextStep();
};
</script>

<style scoped>
/* Prevent zoom on iOS inputs */
@media screen and (max-width: 480px) {
  input[type="number"],
  input[type="text"],
  select {
    font-size: 16px;
  }
}

/* Slider thumb styling */
.slider-thumb::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid #e35336;
  cursor: pointer;
}

.slider-thumb::-moz-range-thumb {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #ffffff;
  border: 2px solid #e35336;
  cursor: pointer;
}
</style>
