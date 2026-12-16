<template>
  <div class="space-y-6 wala-slide">
    <!-- Título -->
    <div class="text-center space-y-1.5">
      <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink">
        Agregar Productos/Servicios
      </h1>
      <p class="text-sm text-wala-ink-secondary max-w-md mx-auto">
        Selecciona productos/servicios y define cantidades para tu transacción
      </p>
    </div>

    <!-- Buscador de productos/Servicios -->
    <div
      class="space-y-3"
      v-if="!transactionStore.itemToAddInTransaction.value.description"
    >
      <h2 class="text-base font-semibold text-wala-ink">
        Buscar
        <span v-if="transactionStore.transactionToAdd.value.items.length === 0"
          >producto/servicio</span
        >
        <span v-else>otros productos/servicios</span>
      </h2>
      <Suspense>
        <template #default>
          <SearchProductAsync />
        </template>
        <template #fallback>
          <div class="flex items-center justify-center py-6">
            <div class="text-center">
              <div
                class="wala-spin w-5 h-5 border-2 border-wala-system border-t-transparent rounded-full mx-auto mb-2"
              ></div>
              <p class="text-wala-ink-secondary text-sm">Cargando productos...</p>
            </div>
          </div>
        </template>
      </Suspense>
    </div>

    <!-- Producto seleccionado -->
    <div
      class="space-y-2.5"
      v-if="transactionStore.itemToAddInTransaction.value.description"
    >
      <label class="text-sm font-semibold text-wala-ink">Producto Seleccionado</label>
      <div class="relative">
        <Transition name="wala-fade">
          <div
            v-if="transactionStore.itemToAddInTransaction.value.oldOrNewProduct"
            class="absolute -top-2.5 right-2 px-2.5 py-0.5 rounded-full text-xs font-semibold z-10 border"
            :class="{
              'bg-wala-system-soft text-wala-system border-wala-system/25':
                transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'old',
              'bg-wala-in-soft text-wala-in border-wala-in/25':
                transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'new',
            }"
          >
            {{
              transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'old'
                ? 'Existente'
                : 'Nuevo'
            }}
          </div>
        </Transition>

        <input
          v-model="transactionStore.itemToAddInTransaction.value.description"
          type="text"
          disabled
          placeholder="Selecciona un producto arriba"
          class="w-full px-4 py-3 pr-10 bg-wala-muted/60 border border-wala-divider rounded-xl text-wala-ink placeholder-wala-ink-muted font-semibold"
        />

        <div
          v-if="transactionStore.itemToAddInTransaction.value.variantLabel"
          class="mt-2"
        >
          <span
            class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-wala-quote text-wala-ink border border-wala-divider"
          >
            {{ transactionStore.itemToAddInTransaction.value.variantLabel }}
          </span>
        </div>

        <Transition name="wala-fade">
          <button
            type="button"
            v-if="transactionStore.itemToAddInTransaction.value.description"
            @click="handleResetProduct"
            class="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-wala-ink-muted hover:text-wala-out rounded-lg transition-colors wala-focus"
          >
            <Xmark class="w-4 h-4" />
          </button>
        </Transition>
      </div>
    </div>

    <!-- Panel de configuración del ítem a agregar -->
    <Transition name="wala-slide">
      <div v-if="transactionStore.itemToAddInTransaction.value.description" class="space-y-4">

        <!-- SELECTOR VISUAL DE TIPO (solo para ítems NUEVOS) -->
        <div
          v-if="transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'new'"
          class="space-y-2.5 bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider p-3.5 rounded-xl border border-wala-divider"
        >
          <label class="block text-sm font-semibold text-wala-ink">
            ¿Qué estás registrando?
          </label>
          <div
            class="grid gap-2"
            :class="canCreateProductType ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'"
          >
            <button
              type="button"
              @click="selectNewIncomeItemType('MERCH')"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                (transactionStore.itemToAddInTransaction.value.type || 'MERCH') === 'MERCH'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-system/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">Mercadería</div>
              <div class="text-xs text-wala-ink-secondary mt-0.5">
                Compra y venta con stock
              </div>
            </button>

            <button
              v-if="canCreateProductType"
              type="button"
              @click="selectNewIncomeItemType('PRODUCT')"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                transactionStore.itemToAddInTransaction.value.type === 'PRODUCT'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-system/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">Producto Elaborado</div>
              <div class="text-xs text-wala-ink-secondary mt-0.5">
                Fabricación o receta propia
              </div>
            </button>

            <button
              type="button"
              @click="selectNewIncomeItemType('SERVICE')"
              class="min-h-[48px] p-3 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                transactionStore.itemToAddInTransaction.value.type === 'SERVICE'
                  ? 'border-2 border-wala-system bg-wala-system-soft/60'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-system/40',
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">Servicio</div>
              <div class="text-xs text-wala-ink-secondary mt-0.5">
                Sin inventario físico
              </div>
            </button>
          </div>

          <!-- Opción de control de stock solo para Producto Elaborado nuevo -->
          <label
            v-if="transactionStore.itemToAddInTransaction.value.type === 'PRODUCT'"
            class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-wala-quote/70 border border-wala-divider cursor-pointer"
          >
            <div>
              <span class="text-xs font-semibold text-wala-ink block">Controlar stock de producto terminado</span>
              <span class="text-[11px] text-wala-ink-muted">Actívalo si vendes unidades ya preparadas en almacén</span>
            </div>
            <input
              v-model="transactionStore.itemToAddInTransaction.value.trackStock"
              type="checkbox"
              class="w-4 h-4 accent-wala-system rounded wala-focus"
            />
          </label>
        </div>
        
        <!-- SELECTOR DE PRESENTACIONES (si tiene presentaciones) -->
        <div v-if="sellPresentations.length > 1" class="space-y-2 bg-wala-paper sm:bg-transparent sm:border-0 sm:p-0 sm:pt-4 sm:border-t sm:border-wala-divider p-3.5 rounded-xl border border-wala-divider">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-wala-ink">Presentación a vender:</span>
            <span class="text-wala-ink-muted">Selecciona el empaque</span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
            <button
              v-for="pres in sellPresentations"
              :key="pres.id"
              type="button"
              @click="selectPresentation(pres)"
              class="p-2.5 text-left rounded-xl transition-colors flex flex-col justify-between wala-focus"
              :class="[
                currentPresentation?.id === pres.id
                  ? 'border-2 border-wala-system bg-wala-system-soft/60'
                  : 'border border-wala-divider bg-wala-surface hover:border-wala-system/40 text-wala-ink-secondary'
              ]"
            >
              <div class="font-bold text-xs sm:text-sm text-wala-ink">{{ pres.name }}</div>
              <div class="flex items-center justify-between mt-1 text-xs text-wala-ink-muted tabular-nums">
                <span>x{{ pres.factor }} {{ baseUnit }}</span>
                <span class="font-bold text-wala-system">S/ {{ Number(pres.price || 0).toFixed(2) }}</span>
              </div>
            </button>
          </div>
        </div>

        <!-- MODO DE VENTA: Por cantidad vs Por monto (Granel) -->
        <div v-if="isGranelAllowed" class="flex items-center justify-between gap-2 p-2.5 bg-wala-quote border border-wala-divider rounded-xl">
          <span class="text-xs font-semibold text-wala-ink">Modo de venta a granel:</span>
          <div class="flex items-center gap-1 bg-wala-surface p-0.5 rounded-lg border border-wala-divider">
            <button
              type="button"
              @click="setSellMode('quantity')"
              class="px-2.5 py-1 text-xs font-medium rounded-md transition-colors wala-focus"
              :class="sellMode === 'quantity' ? 'bg-wala-system text-white font-semibold' : 'text-wala-ink-secondary hover:text-wala-ink'"
            >
              Por {{ baseUnit }}
            </button>
            <button
              type="button"
              @click="setSellMode('amount')"
              class="px-2.5 py-1 text-xs font-medium rounded-md transition-colors wala-focus"
              :class="sellMode === 'amount' ? 'bg-wala-system text-white font-semibold' : 'text-wala-ink-secondary hover:text-wala-ink'"
            >
              Por dinero (S/)
            </button>
          </div>
        </div>

        <!-- Inputs: Cantidad y Precio -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <!-- Campo 1: Cantidad o Monto según sellMode -->
          <div class="space-y-1.5">
            <label class="text-sm font-medium text-wala-ink">
              {{ sellMode === 'amount' ? 'Monto a vender (S/)' : 'Cantidad' }}
            </label>
            <div class="relative">
              <input
                v-if="sellMode === 'amount'"
                v-model.number="montoTarget"
                @input="onMontoTargetInput"
                type="number"
                step="0.10"
                min="0.10"
                placeholder="5.00"
                class="w-full px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-center font-bold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
              />
              <input
                v-else
                ref="quantityInput"
                v-model.number="transactionStore.itemToAddInTransaction.value.quantity"
                type="number"
                :step="quantityStep"
                :min="quantityStep"
                placeholder="0"
                @keydown.enter="focusPriceInput"
                class="w-full px-4 py-3 border rounded-xl text-center font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus transition-colors"
                :class="{
                  'border-wala-out bg-wala-out-soft/40': hasStockWarning && !proceedAnyway,
                  'border-wala-divider bg-wala-surface': !hasStockWarning || proceedAnyway,
                }"
              />
              <div
                class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
                :class="{
                  'bg-wala-out': hasStockWarning && !proceedAnyway,
                  'bg-wala-system': !hasStockWarning || proceedAnyway,
                }"
              ></div>
              <div class="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-wala-ink-muted">
                {{ sellMode === 'amount' ? 'S/' : (currentPresentation?.name || baseUnit) }}
              </div>
            </div>
            <p v-if="sellMode === 'amount' && transactionStore.itemToAddInTransaction.value.quantity > 0" class="text-xs text-wala-system font-medium tabular-nums">
              = {{ transactionStore.itemToAddInTransaction.value.quantity }} {{ baseUnit }} a S/ {{ Number(transactionStore.itemToAddInTransaction.value.price || 0).toFixed(2) }}/{{ baseUnit }}
            </p>
          </div>

          <!-- Campo 2: Unidad / Presentación -->
          <div class="space-y-1.5">
            <label class="text-sm font-medium text-wala-ink">
              {{ transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'new' ? 'Unidad' : 'Empaque / Unidad' }}
            </label>
            <select
              v-if="
                transactionStore.itemToAddInTransaction.value.oldOrNewProduct === 'new' &&
                transactionStore.itemToAddInTransaction.value.type !== 'SERVICE'
              "
              v-model="transactionStore.itemToAddInTransaction.value.unit"
              class="w-full min-h-[48px] px-4 py-3 border border-wala-divider bg-wala-surface rounded-xl text-base text-wala-ink font-semibold focus:border-wala-primary wala-focus transition-colors"
            >
              <option
                v-for="opt in newIncomeUnitOptions"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
            <div
              v-else
              class="w-full min-h-[48px] px-4 py-3 bg-wala-muted/60 border border-wala-divider rounded-xl text-wala-ink font-semibold text-center text-sm truncate flex items-center justify-center"
            >
              <template v-if="transactionStore.itemToAddInTransaction.value.type === 'SERVICE'">
                Servicio
              </template>
              <template v-else>
                {{ currentPresentation?.name || baseUnit }} (x{{ currentPresentation?.factor || 1 }})
              </template>
            </div>
          </div>

          <!-- Campo 3: Precio Neto Cobrado (Inalterable para productos existentes) -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label class="text-sm font-medium text-wala-ink flex items-center gap-1">
                Precio (S/)
              </label>
              <button
                v-if="transactionStore.itemToAddInTransaction.value.oldOrNewProduct !== 'new'"
                type="button"
                @click="showDiscountPanel = !showDiscountPanel"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-semibold transition-colors border wala-focus"
                :class="
                  showDiscountPanel || transactionStore.itemToAddInTransaction.value.discount
                    ? 'bg-wala-highlight text-wala-ink border-wala-divider'
                    : 'bg-wala-surface text-wala-ink-secondary border-wala-divider hover:text-wala-ink'
                "
              >
                <span>{{ showDiscountPanel ? 'Cerrar' : 'Dscto %' }}</span>
              </button>
            </div>
            <div class="relative">
              <input
                ref="priceInput"
                v-model.number="transactionStore.itemToAddInTransaction.value.price"
                type="number"
                step="0.01"
                placeholder="0.00"
                :readonly="isPriceLocked"
                @keydown.enter="handleAddProductOnEnter"
                class="w-full px-4 py-3 border rounded-xl text-center font-bold tabular-nums transition-colors wala-focus"
                :class="[
                  isPriceLocked
                    ? 'bg-wala-muted/60 border-wala-divider text-wala-ink cursor-default select-none'
                    : 'bg-wala-surface border-wala-divider text-wala-ink focus:border-wala-primary',
                ]"
              />
              <div
                class="absolute left-3 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
                :class="transactionStore.itemToAddInTransaction.value.discount ? 'bg-wala-primary' : 'bg-wala-in'"
              ></div>
              <span
                v-if="isPriceLocked"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-wala-ink-muted"
                title="Precio oficial de catálogo. Usa Dscto % para aplicar descuento."
              >
                <Lock class="w-3.5 h-3.5" />
              </span>
            </div>
            <div
              v-if="transactionStore.itemToAddInTransaction.value.discount && !showDiscountPanel"
              class="flex items-center justify-between text-xs text-wala-ink-secondary font-medium px-1 tabular-nums"
            >
              <span>
                Dscto aplicado (Lista: S/ {{ Number(currentListPrice).toFixed(2) }})
              </span>
              <button
                type="button"
                @click="clearDiscount"
                class="text-wala-out hover:underline wala-focus"
              >
                Quitar
              </button>
            </div>
          </div>
        </div>

        <!-- PANEL DE DESCUENTO Y REGATEO (Plegable) -->
        <Transition name="wala-slide">
          <div v-if="showDiscountPanel" class="p-3.5 bg-wala-quote border border-wala-divider rounded-xl space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-xs font-bold text-wala-ink uppercase tracking-wide">Descuento de Línea / Precio Negociado</span>
              <button type="button" @click="clearDiscount" class="text-xs text-wala-primary hover:underline tabular-nums wala-focus">
                Restablecer a lista (S/ {{ Number(currentListPrice).toFixed(2) }})
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-semibold text-wala-ink-secondary mb-1">Porcentaje (%)</label>
                <input
                  v-model.number="discountPctInput"
                  @input="onDiscountPctInput"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  placeholder="Ej: 5"
                  class="w-full px-3 py-2 text-sm border border-wala-divider rounded-xl bg-wala-surface text-center font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus"
                />
              </div>

              <div>
                <label class="block text-xs font-semibold text-wala-ink-secondary mb-1">Monto de Descuento (S/)</label>
                <input
                  v-model.number="discountAmtInput"
                  @input="onDiscountAmtInput"
                  type="number"
                  min="0"
                  step="0.10"
                  placeholder="Ej: 8.00"
                  class="w-full px-3 py-2 text-sm border border-wala-divider rounded-xl bg-wala-surface text-center font-semibold text-wala-ink tabular-nums focus:border-wala-primary wala-focus"
                />
              </div>

              <div>
                <label class="block text-xs font-semibold text-wala-ink-secondary mb-1">Precio Final Negociado (S/)</label>
                <input
                  v-model.number="directNegotiatedPrice"
                  @input="onDirectNegotiatedPriceInput"
                  type="number"
                  min="0"
                  step="0.10"
                  placeholder="Ej: 192.00"
                  class="w-full px-3 py-2 text-sm border border-wala-divider rounded-xl bg-wala-surface text-center font-bold text-wala-ink tabular-nums focus:border-wala-primary wala-focus"
                />
              </div>
            </div>
          </div>
        </Transition>

        <!-- PROTECCIÓN DE MARGEN: Componente MarginGuard -->
        <MarginGuard
          :evaluation="marginEvaluation"
          :action="pricingPolicy.belowFloorAction"
          :canBypass="canBypassMargin"
        />

        <!-- Indicador de stock disponible -->
        <div class="space-y-1.5 text-xs">
          <div
            v-if="
              transactionStore.itemToAddInTransaction.value.oldOrNewProduct !== 'new' &&
              transactionStore.itemToAddInTransaction.value.trackStock &&
              selectedAvailableStock > 0
            "
            class="text-wala-system font-medium flex items-center gap-1.5 flex-wrap tabular-nums"
          >
            <BoxIso class="w-4 h-4 shrink-0" />
            <span>Stock en almacén:</span>
            <strong class="text-wala-ink">{{ selectedAvailableStock }} {{ baseUnit }}</strong>
            <span v-if="currentPresentation?.factor > 1" class="text-wala-ink-secondary">
              (Equivale a ≈ {{ Math.floor(selectedAvailableStock / currentPresentation.factor) }} {{ currentPresentation.name }})
            </span>
          </div>

          <p
            v-else-if="
              transactionStore.itemToAddInTransaction.value.oldOrNewProduct !== 'new' &&
              transactionStore.itemToAddInTransaction.value.trackStock &&
              selectedAvailableStock <= 0
            "
            class="text-wala-primary font-medium flex items-center gap-1.5"
          >
            <WarningTriangle class="w-4 h-4 shrink-0" />
            <span>No hay stock disponible en almacén</span>
          </p>

          <p v-if="hasStockWarning && !proceedAnyway" class="text-wala-out font-medium flex items-center gap-1.5 tabular-nums">
            <WarningCircle class="w-4 h-4 shrink-0" />
            <span>La cantidad requerida ({{ currentBaseQtyRequired }} {{ baseUnit }}) excede el stock disponible ({{ selectedAvailableStock }} {{ baseUnit }})</span>
          </p>
        </div>

        <!-- Checkbox "Proceder de todos modos" -->
        <div
          v-if="hasStockWarning"
          class="mt-3 p-3.5 bg-wala-highlight/60 border border-wala-divider rounded-xl space-y-2"
        >
          <label class="flex items-start gap-3 cursor-pointer">
            <input
              v-model="proceedAnyway"
              type="checkbox"
              class="mt-0.5 w-4 h-4 accent-wala-primary rounded wala-focus cursor-pointer"
            />
            <div class="flex-1">
              <span class="text-sm font-semibold text-wala-ink">
                Vender igual con stock insuficiente
              </span>
              <p class="text-xs text-wala-ink-secondary mt-0.5">
                Se registrará la venta y se descontará el stock hasta agotar las existencias disponibles.
              </p>
            </div>
          </label>
        </div>
      </div>
    </Transition>

    <!-- Botón Agregar -->
    <button
      type="button"
      @click="handleAddProduct"
      :disabled="!canAddProduct"
      class="w-full py-3 bg-wala-primary hover:bg-wala-primary-hover text-white font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 wala-focus"
    >
      <template v-if="isValidatingComposition">
        <div class="wala-spin w-5 h-5 border-2 border-white border-t-transparent rounded-full"></div>
        Validando materiales...
      </template>
      <template v-else>
        <WarningCircle v-if="isBlockedByPolicy" class="w-4 h-4" />
        <Plus v-else class="w-4 h-4" />
        <span v-if="isBlockedByPolicy">Venta bloqueada por margen</span>
        <span v-else>Agregar a la venta</span>
      </template>
    </button>

    <!-- Lista de Items en la Transacción -->
    <div class="space-y-3 pt-2 border-t border-wala-divider">
      <h3 class="text-base font-semibold text-wala-ink">
        Items en la venta ({{ transactionStore.transactionToAdd.value.items.length }})
      </h3>

      <div class="space-y-3">
        <template v-if="transactionStore.transactionToAdd.value.items.length > 0">
          <div class="bg-wala-surface sm:bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider">
            <div
              v-for="item in transactionStore.transactionToAdd.value.items"
              :key="item.uuid"
              class="flex items-center justify-between p-3.5"
            >
              <div class="flex-1 min-w-0 pr-3">
                <div class="flex items-center gap-2">
                  <span class="font-semibold text-sm text-wala-ink truncate">
                    {{ item.description }}
                  </span>
                  <span
                    v-if="item.oldOrNewProduct === 'new'"
                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-wala-in-soft text-wala-in shrink-0"
                  >
                    Nuevo · {{ getIncomeItemTypeLabel(item.type) }}
                  </span>
                </div>
                <div class="text-xs text-wala-ink-secondary flex flex-wrap items-center gap-2 mt-0.5 tabular-nums">
                  <span>
                    {{ item.quantity }} {{ item.presentationName || item.unit || "uni" }}
                    × S/ {{ Number(item.price || 0).toFixed(2) }}
                  </span>
                  <span
                    v-if="item.conversionFactor && item.conversionFactor !== 1"
                    class="text-xs bg-wala-system-soft text-wala-system px-2 py-0.5 rounded-full font-semibold"
                  >
                    (= {{ item.baseQuantity }} {{ item.unit || 'uni' }})
                  </span>
                  <span
                    v-if="item.discount && item.discount.amountPerUnit > 0"
                    class="text-xs line-through text-wala-ink-muted"
                  >
                    S/ {{ Number(item.listPrice || item.price).toFixed(2) }}
                  </span>
                  <span
                    v-if="item.discount && item.discount.amountPerUnit > 0"
                    class="text-xs bg-wala-in-soft text-wala-in px-2 py-0.5 rounded-full font-semibold"
                  >
                    -{{ item.discount.discountPct }}%
                  </span>
                </div>
              </div>

              <div class="text-right tabular-nums shrink-0">
                <div class="text-base font-bold text-wala-ink">
                  S/ {{ (item.quantity * item.price).toFixed(2) }}
                </div>
              </div>

              <button
                type="button"
                @click="transactionStore.removeItemToTransaction(item.uuid)"
                class="p-1.5 text-wala-ink-muted hover:text-wala-out hover:bg-wala-out-soft rounded-lg transition-colors ml-2 wala-focus"
              >
                <Xmark class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Total de la venta -->
          <div class="bg-wala-quote rounded-xl p-4 border border-wala-divider">
            <div class="flex justify-between items-center tabular-nums">
              <div>
                <span class="font-semibold text-wala-ink">Total</span>
                <span
                  v-if="totalDiscountAccumulated > 0"
                  class="text-xs text-wala-in block font-medium"
                >
                  Ahorro total aplicado: S/ {{ totalDiscountAccumulated.toFixed(2) }}
                </span>
              </div>
              <span class="font-display text-xl font-extrabold text-wala-in">
                S/
                {{
                  transactionStore.transactionToAdd.value.items
                    .reduce((total, item) => total + (item.quantity * item.price), 0)
                    .toFixed(2)
                }}
              </span>
            </div>
          </div>
        </template>

        <div v-else class="text-center py-6">
          <div class="w-11 h-11 bg-wala-muted rounded-xl flex items-center justify-center mx-auto mb-3">
            <KeyframePlus class="w-5 h-5 text-wala-ink-muted" />
          </div>
          <h3 class="font-semibold text-sm text-wala-ink-secondary mb-1">No hay productos agregados</h3>
          <p class="text-xs text-wala-ink-muted">Empieza buscando un producto arriba.</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from "vue";
import { KeyframePlus, Xmark, Lock, BoxIso, WarningTriangle, WarningCircle, Plus } from "@iconoir/vue";
import SearchProductAsync from "@/components/basicAccountingRecordsBook/SearchProductAsync.vue";
import MarginGuard from "@/components/transactionFlow/MarginGuard.vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useCompositionStockValidation } from "@/composables/useCompositionStockValidation";
import {
  getPresentations,
  isFractionalUnit,
  quantityFromAmount,
  applyDiscount,
  evaluateMargin,
  resolveMinMargin,
  toBaseQuantity,
} from "@/utils/presentationMath";
import { getAvailableUnitsForProductType } from "@/constants/presentations";
import { getBusinessCapabilities } from "@/utils/businessCapabilities";

const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();
const { validateProductAndCompositionStock } = useCompositionStockValidation();

const quantityInput = ref(null);
const priceInput = ref(null);
const proceedAnyway = ref(false);

const sellMode = ref("quantity"); // 'quantity' | 'amount'
const montoTarget = ref(0);

const showDiscountPanel = ref(false);
const discountPctInput = ref(null);
const discountAmtInput = ref(null);
const directNegotiatedPrice = ref(null);

const compositionValidationResult = ref(null);
const isValidatingComposition = ref(false);

const capabilities = computed(() =>
  getBusinessCapabilities(businessStore.business?.businessType)
);

const canCreateProductType = computed(() => capabilities.value.enableProduction);

const newIncomeUnitOptions = computed(() =>
  getAvailableUnitsForProductType(
    transactionStore.itemToAddInTransaction.value.type || "MERCH"
  )
);

const getIncomeItemTypeLabel = (type) => {
  const map = {
    MERCH: "Mercadería",
    PRODUCT: "Producto",
    SERVICE: "Servicio",
  };
  return map[type] || "Mercadería";
};

const selectNewIncomeItemType = (newType) => {
  const item = transactionStore.itemToAddInTransaction.value;
  item.type = newType;

  if (newType === "SERVICE") {
    item.unit = "service";
    item.presentationId = "pres_base";
    item.presentationName = "SERVICIO";
    item.conversionFactor = 1;
    item.trackStock = false;
    sellMode.value = "quantity";
  } else {
    if (!item.unit || item.unit === "service") {
      item.unit = "uni";
    }
    item.presentationId = "pres_base";
    item.presentationName = item.unit.toUpperCase();
    item.conversionFactor = 1;
    item.trackStock = newType === "MERCH";
  }
};

watch(
  () => transactionStore.itemToAddInTransaction.value.unit,
  (newUnit) => {
    const item = transactionStore.itemToAddInTransaction.value;
    if (item.oldOrNewProduct === "new" && newUnit) {
      item.presentationName = newUnit.toUpperCase();
      if (!isFractionalUnit(newUnit) && sellMode.value === "amount") {
        sellMode.value = "quantity";
      }
    }
  }
);

const baseUnit = computed(() => {
  return transactionStore.itemToAddInTransaction.value.unit || "uni";
});

const sellPresentations = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  if (!item.hasPresentations || !Array.isArray(item.presentations)) {
    return [];
  }
  return item.presentations.filter((p) => p && p.isActive !== false && (!p.usage || p.usage.includes("sell")));
});

const currentPresentation = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  const pId = item.presentationId;
  const pres = sellPresentations.value;
  return pres.find((p) => p.id === pId) || pres[0] || {
    id: "pres_base",
    name: (item.unit || "UNIDAD").toUpperCase(),
    factor: 1,
    price: item.price || 0,
    allowSellByAmount: isFractionalUnit(item.unit),
  };
});

const isGranelAllowed = computed(() => {
  return Boolean(currentPresentation.value?.allowSellByAmount);
});

const quantityStep = computed(() => {
  if (currentPresentation.value?.factor === 1 && isFractionalUnit(baseUnit.value)) {
    return 0.01;
  }
  return 1;
});

const isPriceLocked = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  return item.oldOrNewProduct !== "new" && Number(currentListPrice.value) > 0;
});

const currentListPrice = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  return Number(item.listPrice ?? item.price ?? 0);
});

const selectedAvailableStock = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  if (item.variantId) {
    return parseFloat(item.variantStock) || 0;
  }
  return parseFloat(item.stock) || 0;
});

const currentBaseQtyRequired = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  const factor = Number(item.conversionFactor || 1);
  return toBaseQuantity(item.quantity, factor);
});

// Política de precios del negocio
const pricingPolicy = computed(() => {
  const businessConfig = businessStore.business?.settings?.config?.pricing;
  return {
    minMarginPct: businessConfig?.minMarginPct ?? 20,
    belowFloorAction: businessConfig?.belowFloorAction ?? "warn",
    allowBelowCost: businessConfig?.allowBelowCost ?? false,
  };
});

const canBypassMargin = computed(() => {
  return businessStore.isCurrentUserManager || businessStore.hasPermission("manage_pricing");
});

const marginEvaluation = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  if (!item.description || !item.price || !item.baseUnitCost) return null;

  const minMargin = resolveMinMargin(currentPresentation.value, pricingPolicy.value);
  return evaluateMargin({
    netPrice: item.price,
    baseCost: item.baseUnitCost,
    factor: item.conversionFactor || 1,
    minMarginPct: minMargin,
    allowBelowCost: pricingPolicy.value.allowBelowCost || canBypassMargin.value,
  });
});

const isBlockedByPolicy = computed(() => {
  if (!marginEvaluation.value) return false;
  if (marginEvaluation.value.isBlocked) return true;

  if (
    marginEvaluation.value.status === "below_floor" &&
    pricingPolicy.value.belowFloorAction === "require_manager" &&
    !canBypassMargin.value
  ) {
    return true;
  }

  if (
    marginEvaluation.value.status === "below_floor" &&
    pricingPolicy.value.belowFloorAction === "block"
  ) {
    return true;
  }

  return false;
});

const totalDiscountAccumulated = computed(() => {
  return (transactionStore.transactionToAdd.value.items || []).reduce((sum, it) => {
    return sum + (it.discount?.total || 0);
  }, 0);
});

// Selección de presentación
const selectPresentation = (pres) => {
  const item = transactionStore.itemToAddInTransaction.value;
  item.presentationId = pres.id;
  item.presentationName = pres.name;
  item.conversionFactor = Number(pres.factor || 1);
  const newPrice = Number(pres.price || item.price || 0);
  item.price = newPrice;
  item.listPrice = newPrice;

  // Limpiar descuentos previos
  clearDiscount();
};

const setSellMode = (mode) => {
  sellMode.value = mode;
  if (mode === "amount") {
    montoTarget.value = 5.0;
    onMontoTargetInput();
  }
};

const onMontoTargetInput = () => {
  const item = transactionStore.itemToAddInTransaction.value;
  const unitP = Number(item.listPrice || item.price || 1);
  const result = quantityFromAmount({ amount: montoTarget.value, unitPrice: unitP });
  item.quantity = result.quantity;
  item.price = result.adjustedPrice;
  item.soldByAmount = result.targetAmount;
};

// Manejo de descuentos
const onDiscountPctInput = () => {
  const item = transactionStore.itemToAddInTransaction.value;
  const listP = currentListPrice.value;
  const res = applyDiscount({ listPrice: listP, type: "percent", value: discountPctInput.value });
  item.price = res.netPrice;
  discountAmtInput.value = res.amountPerUnit;
  directNegotiatedPrice.value = res.netPrice;
  item.discount = {
    type: "percent",
    value: discountPctInput.value,
    amountPerUnit: res.amountPerUnit,
    discountPct: res.discountPct,
  };
};

const onDiscountAmtInput = () => {
  const item = transactionStore.itemToAddInTransaction.value;
  const listP = currentListPrice.value;
  const res = applyDiscount({ listPrice: listP, type: "amount", value: discountAmtInput.value });
  item.price = res.netPrice;
  discountPctInput.value = res.discountPct;
  directNegotiatedPrice.value = res.netPrice;
  item.discount = {
    type: "amount",
    value: discountAmtInput.value,
    amountPerUnit: res.amountPerUnit,
    discountPct: res.discountPct,
  };
};

const onDirectNegotiatedPriceInput = () => {
  const item = transactionStore.itemToAddInTransaction.value;
  const listP = currentListPrice.value;
  const targetP = Math.max(0, Number(directNegotiatedPrice.value) || 0);
  const diff = Math.max(0, listP - targetP);
  discountAmtInput.value = diff;
  onDiscountAmtInput();
};

const clearDiscount = () => {
  const item = transactionStore.itemToAddInTransaction.value;
  item.price = currentListPrice.value;
  discountPctInput.value = null;
  discountAmtInput.value = null;
  directNegotiatedPrice.value = null;
  item.discount = null;
};

// Validación de stock
const hasProductStockWarning = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  if (item.oldOrNewProduct === "new" || !item.trackStock || !item.quantity) return false;
  return currentBaseQtyRequired.value > selectedAvailableStock.value;
});

const hasCompositionStockWarning = computed(() => {
  return Boolean(compositionValidationResult.value?.hasCompositionStockIssue);
});

const hasStockWarning = computed(() => {
  return hasProductStockWarning.value || hasCompositionStockWarning.value;
});

const canAddProduct = computed(() => {
  const item = transactionStore.itemToAddInTransaction.value;
  if (!item.description || !item.quantity || Number(item.quantity) <= 0) return false;
  if (!item.price && !item.cost) return false;
  if (isBlockedByPolicy.value) return false;
  if (hasStockWarning.value && !proceedAnyway.value) return false;
  return true;
});

// Watch: Composición
watch(
  () => [
    transactionStore.itemToAddInTransaction.value.quantity,
    transactionStore.itemToAddInTransaction.value.conversionFactor,
    transactionStore.itemToAddInTransaction.value.selectedProductUuid,
  ],
  async ([quantity, factor, productId]) => {
    const item = transactionStore.itemToAddInTransaction.value;
    if (!item.composition || !quantity || !productId || item.oldOrNewProduct === "new") {
      compositionValidationResult.value = null;
      return;
    }
    isValidatingComposition.value = true;
    try {
      const baseQty = toBaseQuantity(quantity, factor || 1);
      const result = await validateProductAndCompositionStock(
        {
          uuid: productId,
          trackStock: item.trackStock,
          stock: selectedAvailableStock.value,
          composition: item.composition,
        },
        baseQty
      );
      compositionValidationResult.value = result;
    } catch (e) {
      console.error("Error validando composición:", e);
      compositionValidationResult.value = null;
    } finally {
      isValidatingComposition.value = false;
    }
  }
);

const handleAddProduct = () => {
  if (!canAddProduct.value) return;

  const item = transactionStore.itemToAddInTransaction.value;
  item.proceedAnyway = proceedAnyway.value;

  if (marginEvaluation.value) {
    item.marginCheck = {
      floorPrice: marginEvaluation.value.floorPrice,
      minMarginPct: resolveMinMargin(currentPresentation.value, pricingPolicy.value),
      status: marginEvaluation.value.status,
      authorizedBy: canBypassMargin.value ? (businessStore.currentUser?.uid || "gerente") : null,
    };
  }

  transactionStore.addItemToTransaction();
  transactionStore.resetItemToAddInTransaction();
  proceedAnyway.value = false;
  showDiscountPanel.value = false;
  clearDiscount();
};

const handleResetProduct = () => {
  transactionStore.resetItemToAddInTransaction();
  proceedAnyway.value = false;
  showDiscountPanel.value = false;
  clearDiscount();
};

const focusPriceInput = () => {
  priceInput.value?.focus();
};

const handleAddProductOnEnter = () => {
  if (canAddProduct.value) {
    handleAddProduct();
  }
};
</script>
