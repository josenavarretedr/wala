<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header
      class="flex flex-col sm:flex-row sm:items-end justify-between gap-3"
    >
      <div>
        <router-link
          :to="`/business/${route.params.businessId}/dashboard`"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Inicio</span>
        </router-link>
        <h1
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]"
        >
          {{ partnersCount > 0 ? "Proveedores y Socios" : "Proveedores" }}
        </h1>
        <p class="text-sm text-wala-ink-secondary mt-1">
          <span class="font-mono tabular-nums">{{ suppliers.length }}</span>
          {{
            suppliers.length === 1 ? "registro activo" : "registros activos"
          }}
          · Administra historial, acopios y cuentas por pagar.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          @click="openQuoteModal"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <StatsReport class="w-4 h-4 text-wala-system" />
          <span>Comparar Cotizaciones</span>
        </button>

        <button
          type="button"
          @click="showAddModal = true"
          class="bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm rounded-xl min-h-[44px] px-4 inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <Plus class="w-4 h-4" />
          <span>Nuevo Proveedor</span>
        </button>
      </div>
    </header>

    <!-- Banda KPI Unificada, Adaptativa y Clicable -->
    <section
      aria-label="Resumen de proveedores"
      class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
    >
      <div
        :class="[
          'grid divide-wala-divider',
          partnersCount > 0
            ? 'grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0'
            : 'grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x',
        ]"
      >
        <!-- KPI 1: Proveedores -->
        <button
          type="button"
          @click="toggleKpiFilter('supplier')"
          :class="[
            'relative p-4 sm:p-5 text-left transition-colors min-h-[44px] wala-focus',
            activeFilter === 'supplier'
              ? 'bg-wala-paper'
              : 'hover:bg-wala-paper/60',
          ]"
        >
          <span
            v-if="activeFilter === 'supplier'"
            class="absolute top-3 right-3 text-wala-ink-muted"
            aria-hidden="true"
          >
            <Xmark class="w-4 h-4" />
          </span>
          <div class="flex items-center gap-1.5">
            <span
              v-if="activeFilter === 'supplier'"
              class="w-2 h-2 rounded-full bg-wala-ink shrink-0"
            ></span>
            <span
              class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
            >
              PROVEEDORES
            </span>
          </div>
          <p
            class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums mt-1"
          >
            {{ regularSuppliersCount }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">Proveedores directos</p>
        </button>

        <!-- KPI 2 (Condicional): Socios de Acopio -->
        <button
          v-if="partnersCount > 0"
          type="button"
          @click="toggleKpiFilter('partner')"
          :class="[
            'relative p-4 sm:p-5 text-left transition-colors min-h-[44px] wala-focus',
            activeFilter === 'partner'
              ? 'bg-wala-paper'
              : 'hover:bg-wala-paper/60',
          ]"
        >
          <span
            v-if="activeFilter === 'partner'"
            class="absolute top-3 right-3 text-wala-ink-muted"
            aria-hidden="true"
          >
            <Xmark class="w-4 h-4" />
          </span>
          <div class="flex items-center gap-1.5">
            <span
              v-if="activeFilter === 'partner'"
              class="w-2 h-2 rounded-full bg-wala-system shrink-0"
            ></span>
            <span
              class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
            >
              SOCIOS DE ACOPIO
            </span>
          </div>
          <p
            class="font-display text-2xl sm:text-3xl font-extrabold text-wala-system tabular-nums mt-1"
          >
            {{ partnersCount }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">Socios registrados</p>
        </button>

        <!-- KPI 3: Con Deuda Pendiente -->
        <button
          type="button"
          @click="toggleKpiFilter('debt')"
          :class="[
            'relative p-4 sm:p-5 text-left transition-colors min-h-[44px] wala-focus',
            activeFilter === 'debt'
              ? 'bg-wala-paper'
              : 'hover:bg-wala-paper/60',
          ]"
        >
          <span
            v-if="activeFilter === 'debt'"
            class="absolute top-3 right-3 text-wala-ink-muted"
            aria-hidden="true"
          >
            <Xmark class="w-4 h-4" />
          </span>
          <div class="flex items-center gap-1.5">
            <span
              v-if="activeFilter === 'debt'"
              class="w-2 h-2 rounded-full bg-wala-out shrink-0"
            ></span>
            <span
              class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
            >
              CON DEUDA PENDIENTE
            </span>
          </div>
          <p
            :class="[
              'font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1',
              withDebtCount > 0 ? 'text-wala-out' : 'text-wala-in',
            ]"
          >
            {{ withDebtCount }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">Por liquidar</p>
        </button>

        <!-- KPI 4: Total por Pagar -->
        <button
          type="button"
          @click="toggleKpiFilter('debt')"
          :class="[
            'relative p-4 sm:p-5 text-left transition-colors min-h-[44px] wala-focus',
            activeFilter === 'debt'
              ? 'bg-wala-paper'
              : 'hover:bg-wala-paper/60',
          ]"
        >
          <span
            v-if="activeFilter === 'debt'"
            class="absolute top-3 right-3 text-wala-ink-muted"
            aria-hidden="true"
          >
            <Xmark class="w-4 h-4" />
          </span>
          <div class="flex items-center gap-1.5">
            <span
              v-if="activeFilter === 'debt'"
              class="w-2 h-2 rounded-full bg-wala-out shrink-0"
            ></span>
            <span
              class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
            >
              TOTAL POR PAGAR
            </span>
          </div>
          <p
            :class="[
              'font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1',
              totalPayable > 0 ? 'text-wala-out' : 'text-wala-in',
            ]"
          >
            S/ {{ totalPayable.toFixed(2) }}
          </p>
          <p class="text-xs text-wala-ink-muted mt-0.5">Saldo acumulado</p>
        </button>
      </div>
    </section>

    <!-- Últimas Cotizaciones Comparadas -->
    <section
      v-if="purchaseQuotes.length > 0"
      class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-2"
      >
        <div>
          <h2 class="font-display text-base font-bold text-wala-ink">
            Últimas Cotizaciones Comparadas
          </h2>
          <p class="text-xs text-wala-ink-muted">
            Compara al menos 2 proveedores y registra tu compra al mejor precio.
          </p>
        </div>
        <span
          class="self-start sm:self-auto px-2.5 py-0.5 rounded-full bg-wala-in-soft text-wala-in text-xs font-semibold tabular-nums"
        >
          Ahorro est.: S/ {{ totalQuoteSavings.toFixed(2) }}
        </span>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div
          v-for="q in purchaseQuotes.slice(0, 4)"
          :key="q.uuid"
          class="bg-wala-paper border border-wala-divider rounded-xl p-3.5 flex items-center justify-between gap-3"
        >
          <div class="min-w-0">
            <p class="text-sm font-semibold text-wala-ink truncate">
              {{ q.itemDescription }}
            </p>
            <p
              class="text-xs text-wala-system font-semibold mt-0.5 tabular-nums"
            >
              Mejor: {{ q.bestSupplierName }} · S/
              {{ Number(q.bestPrice || 0).toFixed(2) }}/{{ q.unit }}
            </p>
            <p class="text-xs text-wala-in font-medium mt-0.5 tabular-nums">
              Ahorro est.: S/
              {{ Number(q.estimatedTotalSavings || 0).toFixed(2) }} ({{
                q.quantity
              }}
              {{ q.unit }})
            </p>
          </div>
          <button
            type="button"
            @click="goBuyFromQuote(q)"
            class="bg-wala-system hover:bg-wala-system-hover text-white text-xs font-semibold rounded-lg px-3 min-h-[44px] inline-flex items-center justify-center shrink-0 transition-colors wala-focus"
          >
            Comprar →
          </button>
        </div>
      </div>
    </section>

    <!-- Barra de Filtros + Buscador -->
    <div
      class="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
    >
      <!-- Pills de filtro -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
        <button
          type="button"
          @click="activeFilter = 'all'"
          :class="filterPillClass(activeFilter === 'all')"
        >
          <span>Todos</span>
          <span class="font-mono tabular-nums opacity-80"
            >({{ suppliers.length }})</span
          >
        </button>

        <template v-if="partnersCount > 0">
          <button
            type="button"
            @click="activeFilter = 'supplier'"
            :class="filterPillClass(activeFilter === 'supplier')"
          >
            <span>Proveedores</span>
            <span class="font-mono tabular-nums opacity-80"
              >({{ regularSuppliersCount }})</span
            >
          </button>

          <button
            type="button"
            @click="activeFilter = 'partner'"
            :class="filterPillClass(activeFilter === 'partner')"
          >
            <span>Socios</span>
            <span class="font-mono tabular-nums opacity-80"
              >({{ partnersCount }})</span
            >
          </button>
        </template>

        <button
          type="button"
          @click="activeFilter = 'debt'"
          :class="filterPillClass(activeFilter === 'debt')"
        >
          <span>Con deuda</span>
          <span
            v-if="withDebtCount > 0"
            :class="[
              'px-2 py-0.5 rounded-full text-xs font-semibold font-mono tabular-nums',
              activeFilter === 'debt'
                ? 'bg-white/20 text-white'
                : 'bg-wala-out-soft text-wala-out',
            ]"
          >
            {{ withDebtCount }}
          </span>
          <span v-else class="font-mono tabular-nums opacity-80">(0)</span>
        </button>

        <button
          type="button"
          @click="activeFilter = 'settled'"
          :class="filterPillClass(activeFilter === 'settled')"
        >
          <span>Al día</span>
          <span class="font-mono tabular-nums opacity-80"
            >({{ settledCount }})</span
          >
        </button>
      </div>

      <!-- Buscador -->
      <div class="relative w-full lg:w-80 shrink-0">
        <div
          class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-wala-ink-muted"
        >
          <Search class="w-4 h-4" />
        </div>
        <input
          v-model="searchQuery"
          type="text"
          data-preserve-case="true"
          placeholder="Buscar por nombre, RUC/DNI o teléfono..."
          class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-10 pr-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none transition-colors wala-focus"
        />
      </div>
    </div>

    <!-- Estado de Carga -->
    <div
      v-if="loading"
      class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <AppSkeleton v-for="n in 6" :key="n" variant="card" />
    </div>

    <!-- Lista de Proveedores -->
    <div
      v-else-if="displayedSuppliers.length > 0"
      class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    >
      <CardSupplier
        v-for="supplier in displayedSuppliers"
        :key="supplier.supplierId"
        :supplier="supplier"
        @click="viewDetails(supplier.supplierId)"
      />
    </div>

    <!-- Estado Vacío -->
    <div
      v-else
      class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-12 text-center max-w-md mx-auto"
    >
      <!-- Doodle editorial minimalista -->
      <svg
        class="w-16 h-16 mx-auto text-wala-ink-muted mb-4"
        style="mix-blend-mode: multiply"
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 24h40v28a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V24Z" />
        <path d="M8 24l6-12h36l6 12" />
        <path d="M24 38h16" />
        <path d="M26 56V44h12v12" />
      </svg>

      <h3 class="font-display font-bold text-wala-ink text-lg">
        {{
          hasActiveFilters
            ? "No se encontraron resultados"
            : "No hay proveedores registrados"
        }}
      </h3>
      <p class="text-sm text-wala-ink-secondary mt-1.5">
        {{
          hasActiveFilters
            ? "Intenta ajustar la búsqueda o cambiar el filtro activo."
            : "Los proveedores te permiten catalogar insumos y gestionar cuentas por pagar."
        }}
      </p>

      <div class="mt-5 flex justify-center">
        <button
          v-if="hasActiveFilters"
          type="button"
          @click="clearFilters"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <Xmark class="w-4 h-4" />
          <span>Limpiar filtros</span>
        </button>

        <button
          v-else
          type="button"
          @click="showAddModal = true"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors wala-focus"
        >
          <Plus class="w-4 h-4" />
          <span>Agregar Proveedor</span>
        </button>
      </div>
    </div>

    <!-- Modal Agregar Proveedor -->
    <div
      v-if="showAddModal"
      class="fixed inset-0 bg-wala-ink/40 flex items-center justify-center z-50 p-4"
      @click.self="closeAddModal"
    >
      <div
        class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-6 space-y-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="font-display text-lg font-bold text-wala-ink">
              Registrar Proveedor
            </h2>
            <p class="text-xs text-wala-ink-muted mt-0.5">
              Agrega un proveedor directo para asociar compras y saldos.
            </p>
          </div>
          <button
            type="button"
            @click="closeAddModal"
            class="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors wala-focus"
            aria-label="Cerrar modal"
          >
            <Xmark class="w-5 h-5" />
          </button>
        </div>

        <div class="space-y-3.5">
          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1">
              Nombre / Razón Social *
            </label>
            <input
              v-model="newSupplierData.name"
              type="text"
              data-preserve-case="true"
              placeholder="Ej: Distribuidora Central S.A."
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1">
              RUC o DNI
            </label>
            <input
              v-model="newSupplierData.rucOrDni"
              type="text"
              data-preserve-case="true"
              placeholder="Ej: 20601234567 / 45678901"
              maxlength="11"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink font-mono tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
            />
          </div>

          <div>
            <label class="block text-sm font-medium text-wala-ink mb-1">
              Teléfono de contacto
            </label>
            <input
              v-model="newSupplierData.phone"
              type="tel"
              placeholder="Ej: 987654321"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink font-mono tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
            />
          </div>
        </div>

        <div class="flex gap-3 pt-2 border-t border-wala-divider">
          <button
            type="button"
            @click="closeAddModal"
            class="flex-1 min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink font-semibold text-sm transition-colors wala-focus"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="saveSupplier"
            :disabled="!newSupplierData.name.trim() || isSaving"
            class="flex-1 min-h-[44px] px-4 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
          >
            {{ isSaving ? "Guardando..." : "Registrar" }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Comparador de Cotizaciones -->
    <Teleport to="body">
      <div
        v-if="showQuoteModal"
        class="fixed inset-0 bg-wala-ink/40 flex items-center justify-center z-50 p-4"
        @click.self="showQuoteModal = false"
      >
        <div
          class="bg-wala-surface border border-wala-divider rounded-2xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="font-display text-lg font-bold text-wala-ink">
                Comparar Cotizaciones de Compra
              </h2>
              <p class="text-xs text-wala-ink-muted mt-0.5">
                Compara 2 o 3 proveedores antes de cerrar una compra importante.
              </p>
            </div>
            <button
              type="button"
              @click="showQuoteModal = false"
              class="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors wala-focus"
              aria-label="Cerrar modal"
            >
              <Xmark class="w-5 h-5" />
            </button>
          </div>

          <div class="space-y-3.5">
            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Insumo o producto a cotizar *
              </label>
              <input
                v-model="quoteForm.itemDescription"
                type="text"
                data-preserve-case="true"
                placeholder="Ej: Harina especial saco x 50kg"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium text-wala-ink mb-1">
                  Cantidad estimada
                </label>
                <input
                  v-model.number="quoteForm.quantity"
                  type="number"
                  min="1"
                  step="1"
                  class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-wala-ink mb-1">
                  Unidad
                </label>
                <input
                  v-model="quoteForm.unit"
                  type="text"
                  data-preserve-case="true"
                  placeholder="uni / kg / saco"
                  class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
            </div>

            <div class="space-y-2.5 pt-2 border-t border-wala-divider">
              <p
                class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
              >
                Cotizaciones por Proveedor (Mín. 2)
              </p>
              <div class="grid grid-cols-5 gap-2 items-center">
                <input
                  v-model="quoteForm.supplierAName"
                  type="text"
                  data-preserve-case="true"
                  placeholder="Proveedor 1 *"
                  class="col-span-3 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
                <input
                  v-model.number="quoteForm.supplierAPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Precio S/"
                  class="col-span-2 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
              <div class="grid grid-cols-5 gap-2 items-center">
                <input
                  v-model="quoteForm.supplierBName"
                  type="text"
                  data-preserve-case="true"
                  placeholder="Proveedor 2 *"
                  class="col-span-3 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
                <input
                  v-model.number="quoteForm.supplierBPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Precio S/"
                  class="col-span-2 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
              <div class="grid grid-cols-5 gap-2 items-center">
                <input
                  v-model="quoteForm.supplierCName"
                  type="text"
                  data-preserve-case="true"
                  placeholder="Proveedor 3 (opcional)"
                  class="col-span-3 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
                <input
                  v-model.number="quoteForm.supplierCPrice"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Precio S/"
                  class="col-span-2 rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
            </div>
          </div>

          <div
            class="flex justify-end gap-2.5 pt-3 border-t border-wala-divider"
          >
            <button
              type="button"
              @click="showQuoteModal = false"
              class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="!quoteForm.itemDescription.trim() || savingQuote"
              @click="saveQuote"
              class="min-h-[44px] px-4 rounded-xl bg-wala-system hover:bg-wala-system-hover text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
            >
              {{ savingQuote ? "Guardando..." : "Guardar comparativa" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useSuppliers } from "@/composables/useSuppliers";
import { useSupplierManagement } from "@/composables/useSupplierManagement";
import { useRouter, useRoute } from "vue-router";
import { useToast } from "@/composables/useToast";
import { NavArrowLeft, StatsReport, Plus, Search, Xmark } from "@iconoir/vue";
import CardSupplier from "@/components/Suppliers/CardSupplier.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

const router = useRouter();
const route = useRoute();
const { success, error } = useToast();

const {
  suppliers,
  loading,
  searchQuery,
  filteredSuppliers,
  fetchAllSuppliers,
  createSupplier,
} = useSuppliers();

const { purchaseQuotes, fetchPurchaseQuotes, createPurchaseQuote } =
  useSupplierManagement();

const activeFilter = ref("all"); // 'all' | 'supplier' | 'partner' | 'debt' | 'settled'
const showAddModal = ref(false);
const isSaving = ref(false);
const showQuoteModal = ref(false);
const savingQuote = ref(false);

const newSupplierData = ref({
  name: "",
  rucOrDni: "",
  phone: "",
});

const quoteForm = ref({
  itemDescription: "",
  quantity: 1,
  unit: "uni",
  supplierAName: "",
  supplierAPrice: null,
  supplierBName: "",
  supplierBPrice: null,
  supplierCName: "",
  supplierCPrice: null,
});

const regularSuppliersCount = computed(
  () => suppliers.value.filter((s) => !s.isPartner).length,
);

const partnersCount = computed(
  () => suppliers.value.filter((s) => s.isPartner === true).length,
);

const withDebtCount = computed(
  () => suppliers.value.filter((s) => (s.pendingBalance || 0) > 0).length,
);

const settledCount = computed(
  () => suppliers.value.filter((s) => (s.pendingBalance || 0) <= 0).length,
);

const totalPayable = computed(() =>
  suppliers.value.reduce((sum, s) => sum + (s.pendingBalance || 0), 0),
);

const displayedSuppliers = computed(() => {
  const base = filteredSuppliers.value;
  if (activeFilter.value === "supplier") {
    return base.filter((s) => !s.isPartner);
  }
  if (activeFilter.value === "partner") {
    return base.filter((s) => s.isPartner === true);
  }
  if (activeFilter.value === "debt") {
    return base.filter((s) => (s.pendingBalance || 0) > 0);
  }
  if (activeFilter.value === "settled") {
    return base.filter((s) => (s.pendingBalance || 0) <= 0);
  }
  return base;
});

const hasActiveFilters = computed(
  () => Boolean(searchQuery.value.trim()) || activeFilter.value !== "all",
);

const totalQuoteSavings = computed(() =>
  purchaseQuotes.value.reduce(
    (sum, q) => sum + Number(q.estimatedTotalSavings || 0),
    0,
  ),
);

function toggleKpiFilter(filterKey) {
  activeFilter.value = activeFilter.value === filterKey ? "all" : filterKey;
}

function clearFilters() {
  searchQuery.value = "";
  activeFilter.value = "all";
}

function filterPillClass(isActive) {
  return [
    "rounded-full px-3.5 min-h-[44px] text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors wala-focus",
    isActive
      ? "bg-wala-ink text-white font-semibold"
      : "bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium",
  ];
}

onMounted(async () => {
  await Promise.all([fetchAllSuppliers(), fetchPurchaseQuotes()]);
});

function openQuoteModal() {
  quoteForm.value = {
    itemDescription: "",
    quantity: 1,
    unit: "uni",
    supplierAName: "",
    supplierAPrice: null,
    supplierBName: "",
    supplierBPrice: null,
    supplierCName: "",
    supplierCPrice: null,
  };
  showQuoteModal.value = true;
}

async function saveQuote() {
  try {
    savingQuote.value = true;
    const saved = await createPurchaseQuote(quoteForm.value);
    success(
      `Mejor opción: ${saved.bestSupplierName} (ahorro est. S/ ${saved.estimatedTotalSavings.toFixed(2)})`,
    );
    showQuoteModal.value = false;
  } catch (err) {
    error(err.message || "Error al guardar cotización");
  } finally {
    savingQuote.value = false;
  }
}

function goBuyFromQuote(quote) {
  router.push({
    path: `/business/${route.params.businessId}/basicAccountingRecordsBook`,
    query: {
      type: "expense",
      category: "materials",
      quoteId: quote.uuid,
      prefillName: quote.itemDescription,
      prefillAmount: String(quote.bestPrice || ""),
    },
  });
}

function closeAddModal() {
  showAddModal.value = false;
  newSupplierData.value = { name: "", rucOrDni: "", phone: "" };
}

async function saveSupplier() {
  if (!newSupplierData.value.name.trim()) return;

  isSaving.value = true;
  try {
    await createSupplier({
      name: newSupplierData.value.name,
      rucOrDni: newSupplierData.value.rucOrDni,
      phone: newSupplierData.value.phone,
    });
    success("Proveedor creado con éxito");
    closeAddModal();
  } catch (err) {
    error("Error al crear proveedor: " + err.message);
  } finally {
    isSaving.value = false;
  }
}

function viewDetails(supplierId) {
  router.push({
    name: "SupplierDetails",
    params: {
      businessId: route.params.businessId,
      supplierId: supplierId,
    },
  });
}
</script>
