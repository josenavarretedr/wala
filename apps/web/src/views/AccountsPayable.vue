<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <router-link
          :to="{ name: 'BusinessDashboard', params: { businessId: route.params.businessId } }"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Inicio</span>
        </router-link>
        <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
          Cuentas por Pagar
        </h1>
        <p class="text-xs sm:text-sm text-wala-ink-muted mt-1">
          Control de deudas con proveedores y liquidaciones pendientes
        </p>
      </div>

      <router-link
        :to="{ name: 'SuppliersDashboard', params: { businessId: route.params.businessId } }"
        class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors self-start sm:self-auto wala-focus"
      >
        <span>Proveedores</span>
        <NavArrowRight class="w-4 h-4 text-wala-ink-muted" />
      </router-link>
    </header>

    <!-- Estado de Carga -->
    <div v-if="isLoading" class="space-y-5">
      <AppSkeleton variant="card" />
      <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5">
        <AppSkeleton variant="rows" :rows="4" />
      </div>
    </div>

    <template v-else>
      <!-- Banda KPI Unificada e Interactiva (4 celdas clicables) -->
      <section
        aria-label="Resumen de cuentas por pagar"
        class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
      >
        <div class="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-wala-divider">
          <!-- KPI 1: Total por Pagar (Reset a Todos) -->
          <button
            type="button"
            @click="resetStatusFilter"
            class="relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus"
          >
            <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              TOTAL POR PAGAR
            </span>
            <div>
              <p
                :class="[
                  'font-display text-2xl sm:text-3xl font-extrabold tabular-nums',
                  totalPayable > 0 ? 'text-wala-out' : 'text-wala-in'
                ]"
              >
                S/ {{ formatAmount(totalPayable) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ pendingTransactions.length }}
                {{ pendingTransactions.length === 1 ? "cuenta abierta" : "cuentas abiertas" }}
              </p>
            </div>
          </button>

          <!-- KPI 2: Proveedores / Socios -->
          <button
            type="button"
            @click="focusSuppliersView"
            class="relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus"
          >
            <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              PROVEEDORES / SOCIOS
            </span>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
                {{ payablesBySupplier.length }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1">
                Con saldo pendiente
              </p>
            </div>
          </button>

          <!-- KPI 3: Pendientes sin abono -->
          <button
            type="button"
            @click="toggleStatusFilter('pending')"
            :class="[
              'relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
              statusFilter === 'pending' ? 'bg-wala-paper' : ''
            ]"
          >
            <span
              v-if="statusFilter === 'pending'"
              class="absolute top-3 right-3 text-wala-ink-muted"
              aria-hidden="true"
            >
              <Xmark class="w-4 h-4" />
            </span>
            <div class="flex items-center gap-1.5">
              <span
                v-if="statusFilter === 'pending'"
                class="w-2 h-2 rounded-full bg-wala-out shrink-0"
              ></span>
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                PENDIENTES SIN ABONO
              </span>
            </div>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(pendingOnlyTotal) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ pendingOnlyCount }} sin abonos
              </p>
            </div>
          </button>

          <!-- KPI 4: Con abono parcial -->
          <button
            type="button"
            @click="toggleStatusFilter('partial')"
            :class="[
              'relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
              statusFilter === 'partial' ? 'bg-wala-paper' : ''
            ]"
          >
            <span
              v-if="statusFilter === 'partial'"
              class="absolute top-3 right-3 text-wala-ink-muted"
              aria-hidden="true"
            >
              <Xmark class="w-4 h-4" />
            </span>
            <div class="flex items-center gap-1.5">
              <span
                v-if="statusFilter === 'partial'"
                class="w-2 h-2 rounded-full bg-wala-system shrink-0"
              ></span>
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                CON ABONO PARCIAL
              </span>
            </div>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-system tabular-nums">
                S/ {{ formatAmount(partialOnlyTotal) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ partialOnlyCount }} en proceso
              </p>
            </div>
          </button>
        </div>
      </section>

      <!-- Barra de Herramientas de Tesorería -->
      <section
        aria-label="Filtros y controles de vista"
        class="flex flex-col xl:flex-row xl:items-center justify-between gap-3"
      >
        <!-- Izquierda: Pills de estado -->
        <!-- TODO(vencimientos): Agregar pills 'Vencidas' y 'Por vencer (7d)' cuando el modelo de transactions incluya dueDate -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0">
          <button
            type="button"
            @click="statusFilter = 'all'"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
              statusFilter === 'all'
                ? 'bg-wala-ink text-white font-semibold'
                : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
            ]"
          >
            <span>Todos</span>
            <span class="font-mono tabular-nums">({{ pendingTransactions.length }})</span>
          </button>

          <button
            type="button"
            @click="toggleStatusFilter('pending')"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
              statusFilter === 'pending'
                ? 'bg-wala-ink text-white font-semibold'
                : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
            ]"
          >
            <span>Pendientes</span>
            <span
              :class="[
                'px-1.5 py-0.5 rounded-full font-mono text-xs tabular-nums',
                statusFilter === 'pending'
                  ? 'bg-white/20 text-white'
                  : pendingOnlyCount > 0
                    ? 'bg-wala-out-soft text-wala-out'
                    : 'bg-wala-muted text-wala-ink-muted'
              ]"
            >
              {{ pendingOnlyCount }}
            </span>
          </button>

          <button
            type="button"
            @click="toggleStatusFilter('partial')"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
              statusFilter === 'partial'
                ? 'bg-wala-ink text-white font-semibold'
                : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
            ]"
          >
            <span>Abono Parcial</span>
            <span
              :class="[
                'px-1.5 py-0.5 rounded-full font-mono text-xs tabular-nums',
                statusFilter === 'partial'
                  ? 'bg-white/20 text-white'
                  : partialOnlyCount > 0
                    ? 'bg-wala-highlight text-wala-ink'
                    : 'bg-wala-muted text-wala-ink-muted'
              ]"
            >
              {{ partialOnlyCount }}
            </span>
          </button>

          <button
            v-if="acopioCount > 0"
            type="button"
            @click="toggleStatusFilter('acopio')"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
              statusFilter === 'acopio'
                ? 'bg-wala-ink text-white font-semibold'
                : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
            ]"
          >
            <span>De Acopio</span>
            <span
              :class="[
                'px-1.5 py-0.5 rounded-full font-mono text-xs tabular-nums',
                statusFilter === 'acopio'
                  ? 'bg-white/20 text-white'
                  : 'bg-wala-system-soft text-wala-system'
              ]"
            >
              {{ acopioCount }}
            </span>
          </button>
        </div>

        <!-- Derecha: Buscador + Ordenamiento + Toggle de Vista -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <!-- Buscador -->
          <div class="relative flex-1 sm:w-64">
            <Search
              class="w-4 h-4 text-wala-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              v-model="searchQuery"
              type="text"
              data-preserve-case="true"
              placeholder="Buscar proveedor o concepto..."
              class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-9 pr-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
            />
          </div>

          <!-- Selector de ordenamiento -->
          <!-- TODO(vencimientos): Agregar opción 'due_date_asc': 'Próximas a vencer' cuando exista dueDate en la transacción -->
          <select
            v-model="sortBy"
            aria-label="Ordenar cuentas por pagar"
            class="rounded-xl border border-wala-divider bg-wala-surface px-3 min-h-[44px] text-xs sm:text-sm font-medium text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
          >
            <option value="debt_desc">Mayor deuda primero</option>
            <option value="debt_asc">Menor deuda primero</option>
            <option value="date_asc">Más antiguas primero</option>
            <option value="date_desc">Más recientes primero</option>
          </select>

          <!-- Toggle de Vista -->
          <div
            role="group"
            aria-label="Modo de visualización"
            class="inline-flex bg-wala-surface border border-wala-divider rounded-xl p-1 shrink-0 self-start sm:self-auto"
          >
            <button
              type="button"
              @click="viewMode = 'by_supplier'"
              :class="[
                'inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[36px] text-xs transition-colors wala-focus',
                viewMode === 'by_supplier'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-muted hover:text-wala-ink font-medium'
              ]"
            >
              <Group class="w-4 h-4 shrink-0" />
              <span>Por Proveedor</span>
            </button>

            <button
              type="button"
              @click="viewMode = 'table'"
              :class="[
                'inline-flex items-center gap-1.5 rounded-lg px-3 min-h-[36px] text-xs transition-colors wala-focus',
                viewMode === 'table'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-muted hover:text-wala-ink font-medium'
              ]"
            >
              <List class="w-4 h-4 shrink-0" />
              <span>Tabla General</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Estado Vacío -->
      <div
        v-if="sortedTransactions.length === 0"
        class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-10 text-center max-w-md mx-auto"
      >
        <!-- Doodle minimalista de comprobante al día -->
        <svg
          class="w-16 h-16 mx-auto text-wala-ink-muted mb-4"
          style="mix-blend-mode: multiply;"
          viewBox="0 0 64 64"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M16 10h32v44l-6-4-6 4-4-4-4 4-6-4-6 4V10Z" />
          <path d="M24 24l5 5 11-11" />
          <path d="M22 38h20" />
          <path d="M22 45h12" />
        </svg>

        <h3 class="font-display font-bold text-wala-ink text-lg">
          {{ hasActiveFilters ? "No se encontraron cuentas" : "Todo al día · Sin cuentas por pagar" }}
        </h3>
        <p class="text-sm text-wala-ink-secondary mt-1.5">
          {{
            hasActiveFilters
              ? "Intenta ajustar la búsqueda o cambiar el filtro activo."
              : "No tienes deudas pendientes con tus proveedores."
          }}
        </p>

        <div v-if="hasActiveFilters" class="mt-5 flex justify-center">
          <button
            type="button"
            @click="clearAllFilters"
            class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
          >
            Limpiar filtros
          </button>
        </div>
      </div>

      <!-- VISTA A: Por Proveedor (Grupos limpios y colapsables) -->
      <div v-else-if="viewMode === 'by_supplier'" class="space-y-4">
        <section
          v-for="group in groupedFilteredSuppliers"
          :key="group.supplierId"
          class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
        >
          <!-- Cabecera del Proveedor -->
          <div class="bg-wala-paper border-b border-wala-divider px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <button
                type="button"
                @click="toggleSupplierCollapse(group.supplierId)"
                class="min-h-[44px] flex items-center gap-2.5 text-left min-w-0 rounded-lg px-1 -ml-1 hover:bg-wala-muted/60 transition-colors wala-focus"
                :aria-expanded="!isSupplierCollapsed(group.supplierId)"
              >
                <NavArrowDown
                  :class="[
                    'w-4 h-4 text-wala-ink-muted shrink-0 transition-transform duration-150',
                    isSupplierCollapsed(group.supplierId) ? '-rotate-90' : ''
                  ]"
                />
                <h2 class="font-display text-base sm:text-lg font-bold text-wala-ink truncate">
                  {{ group.supplierName }}
                </h2>
              </button>

              <span class="text-xs text-wala-ink-muted bg-wala-surface border border-wala-divider rounded-full px-2.5 py-0.5 shrink-0 font-mono tabular-nums">
                {{ group.transactions.length }}
                {{ group.transactions.length === 1 ? "cuenta" : "cuentas" }}
              </span>

              <router-link
                v-if="group.supplierId && group.supplierId !== 'anonymous-supplier'"
                :to="{
                  name: 'SupplierDetails',
                  params: {
                    businessId: route.params.businessId,
                    supplierId: group.supplierId
                  }
                }"
                class="hidden sm:inline-flex items-center min-h-[44px] px-2 text-xs font-semibold text-wala-system hover:underline shrink-0 rounded-lg wala-focus"
              >
                Ver ficha
              </router-link>
            </div>

            <div class="text-right shrink-0">
              <p class="font-display text-lg sm:text-xl font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(group.totalPending) }}
              </p>
              <p
                v-if="group.totalPaid > 0"
                class="text-xs text-wala-ink-muted hidden sm:block tabular-nums"
              >
                Pagado: S/ {{ formatAmount(group.totalPaid) }}
              </p>
            </div>
          </div>

          <!-- Contenido del Grupo Expandido -->
          <div v-show="!isSupplierCollapsed(group.supplierId)">
            <!-- Sub-cabecera Desktop -->
            <div class="hidden md:grid md:grid-cols-12 md:gap-4 bg-wala-paper/50 border-b border-wala-divider px-5 py-2 text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
              <div class="md:col-span-4">Concepto y fecha</div>
              <div class="md:col-span-2 text-right">Total</div>
              <div class="md:col-span-2 text-right">Pagado</div>
              <div class="md:col-span-2 text-right">Pendiente</div>
              <div class="md:col-span-2 text-right">Acción</div>
            </div>

            <!-- Filas de Transacción -->
            <div class="divide-y divide-wala-divider">
              <div
                v-for="transaction in group.transactions"
                :key="transaction.uuid"
                class="hover:bg-wala-paper/50 transition-colors"
              >
                <!-- Desktop: 1 fila horizontal tabular -->
                <div class="hidden md:grid md:grid-cols-12 md:items-center md:gap-4 px-5 py-3.5">
                  <div class="md:col-span-4 min-w-0">
                    <p class="text-sm font-medium text-wala-ink line-clamp-1">
                      {{ transaction.description || "Gasto sin descripción" }}
                    </p>
                    <div class="text-xs text-wala-ink-muted flex items-center gap-2 flex-wrap mt-1">
                      <span class="font-mono">
                        {{ formatDate(transaction.createdAt || transaction.date) }}
                      </span>
                      <span
                        :class="[
                          'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                          transaction.paymentStatus === 'pending'
                            ? 'bg-wala-out-soft text-wala-out'
                            : 'bg-wala-highlight text-wala-ink'
                        ]"
                      >
                        {{ transaction.paymentStatus === "pending" ? "Pendiente" : "Abono Parcial" }}
                      </span>
                      <span
                        v-if="transaction.acopioId"
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-system-soft text-wala-system"
                      >
                        Acopio
                      </span>
                    </div>
                  </div>

                  <div class="md:col-span-2 text-right font-mono text-sm text-wala-ink-secondary tabular-nums">
                    S/ {{ formatAmount(transaction.amount) }}
                  </div>

                  <div class="md:col-span-2 text-right font-mono text-sm text-wala-in tabular-nums">
                    S/ {{ formatAmount(transaction.totalPaid) }}
                  </div>

                  <div class="md:col-span-2 text-right font-display text-base font-extrabold text-wala-out tabular-nums">
                    S/ {{ formatAmount(transaction.balance) }}
                  </div>

                  <div class="md:col-span-2 text-right">
                    <button
                      type="button"
                      @click="openPaymentModal(transaction)"
                      class="bg-wala-system hover:bg-wala-system-hover text-white rounded-lg px-3 min-h-[44px] text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1.5 transition-colors wala-focus"
                    >
                      <Plus class="w-3.5 h-3.5" />
                      <span>Abonar</span>
                    </button>
                  </div>
                </div>

                <!-- Móvil: diseño vertical compacto sin sub-caja gris -->
                <div class="md:hidden p-4 space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 flex-wrap min-w-0">
                      <span
                        :class="[
                          'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0',
                          transaction.paymentStatus === 'pending'
                            ? 'bg-wala-out-soft text-wala-out'
                            : 'bg-wala-highlight text-wala-ink'
                        ]"
                      >
                        {{ transaction.paymentStatus === "pending" ? "Pendiente" : "Abono Parcial" }}
                      </span>
                      <span
                        v-if="transaction.acopioId"
                        class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-system-soft text-wala-system shrink-0"
                      >
                        Acopio
                      </span>
                      <span class="font-mono text-xs text-wala-ink-muted">
                        {{ formatDate(transaction.createdAt || transaction.date) }}
                      </span>
                    </div>

                    <button
                      type="button"
                      @click="openPaymentModal(transaction)"
                      class="bg-wala-system hover:bg-wala-system-hover text-white rounded-lg px-3 min-h-[44px] text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1 shrink-0 transition-colors wala-focus"
                    >
                      <Plus class="w-3.5 h-3.5" />
                      <span>Abonar</span>
                    </button>
                  </div>

                  <p class="text-sm font-medium text-wala-ink line-clamp-2">
                    {{ transaction.description || "Gasto sin descripción" }}
                  </p>

                  <div class="grid grid-cols-3 divide-x divide-wala-divider border-t border-wala-divider pt-2.5">
                    <div class="pr-2">
                      <p class="text-xs text-wala-ink-muted">Total</p>
                      <p class="font-mono text-sm font-semibold text-wala-ink-secondary tabular-nums mt-0.5">
                        S/ {{ formatAmount(transaction.amount) }}
                      </p>
                    </div>
                    <div class="px-2">
                      <p class="text-xs text-wala-ink-muted">Pagado</p>
                      <p class="font-mono text-sm font-semibold text-wala-in tabular-nums mt-0.5">
                        S/ {{ formatAmount(transaction.totalPaid) }}
                      </p>
                    </div>
                    <div class="pl-2 text-right">
                      <p class="text-xs text-wala-ink-muted">Pendiente</p>
                      <p class="font-display text-sm font-extrabold text-wala-out tabular-nums mt-0.5">
                        S/ {{ formatAmount(transaction.balance) }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <!-- VISTA B: Tabla General (Lista plana para tesorería) -->
      <section
        v-else
        aria-label="Tabla general de cuentas por pagar"
        class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
      >
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse">
            <!-- TODO(vencimientos): Columna Vencimiento -->
            <thead class="bg-wala-paper border-b border-wala-divider text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
              <tr>
                <th class="px-4 py-3 whitespace-nowrap">Proveedor</th>
                <th class="px-4 py-3 whitespace-nowrap">Concepto / Fecha</th>
                <th class="px-4 py-3 whitespace-nowrap">Estado</th>
                <th class="px-4 py-3 text-right whitespace-nowrap">Total</th>
                <th class="px-4 py-3 text-right whitespace-nowrap">Pagado</th>
                <th class="px-4 py-3 text-right whitespace-nowrap">Pendiente</th>
                <th class="px-4 py-3 text-right whitespace-nowrap">Acción</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-wala-divider text-sm">
              <tr
                v-for="transaction in sortedTransactions"
                :key="transaction.uuid"
                class="hover:bg-wala-paper/50 transition-colors"
              >
                <td class="px-4 py-3.5 align-middle">
                  <div class="font-semibold text-wala-ink">
                    {{ transaction.supplierName || "Proveedor Anónimo" }}
                  </div>
                  <router-link
                    v-if="transaction.supplierId && transaction.supplierId !== 'anonymous-supplier'"
                    :to="{
                      name: 'SupplierDetails',
                      params: {
                        businessId: route.params.businessId,
                        supplierId: transaction.supplierId
                      }
                    }"
                    class="text-xs font-medium text-wala-system hover:underline wala-focus rounded"
                  >
                    Ver ficha
                  </router-link>
                </td>

                <td class="px-4 py-3.5 align-middle max-w-xs">
                  <p class="text-sm text-wala-ink line-clamp-1">
                    {{ transaction.description || "Gasto sin descripción" }}
                  </p>
                  <div class="flex items-center gap-2 mt-0.5">
                    <span class="font-mono text-xs text-wala-ink-muted">
                      {{ formatDate(transaction.createdAt || transaction.date) }}
                    </span>
                    <span
                      v-if="transaction.acopioId"
                      class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-wala-system-soft text-wala-system"
                    >
                      Acopio
                    </span>
                  </div>
                </td>

                <td class="px-4 py-3.5 align-middle whitespace-nowrap">
                  <span
                    :class="[
                      'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
                      transaction.paymentStatus === 'pending'
                        ? 'bg-wala-out-soft text-wala-out'
                        : 'bg-wala-highlight text-wala-ink'
                    ]"
                  >
                    {{ transaction.paymentStatus === "pending" ? "Pendiente" : "Abono Parcial" }}
                  </span>
                </td>

                <td class="px-4 py-3.5 align-middle text-right font-mono text-wala-ink-secondary tabular-nums whitespace-nowrap">
                  S/ {{ formatAmount(transaction.amount) }}
                </td>

                <td class="px-4 py-3.5 align-middle text-right font-mono text-wala-in tabular-nums whitespace-nowrap">
                  S/ {{ formatAmount(transaction.totalPaid) }}
                </td>

                <td class="px-4 py-3.5 align-middle text-right font-display font-bold text-wala-out tabular-nums whitespace-nowrap">
                  S/ {{ formatAmount(transaction.balance) }}
                </td>

                <td class="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                  <button
                    type="button"
                    @click="openPaymentModal(transaction)"
                    class="bg-wala-system hover:bg-wala-system-hover text-white rounded-lg px-3 min-h-[44px] sm:min-h-[36px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <Plus class="w-3.5 h-3.5" />
                    <span>Registrar Abono</span>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <!-- Modal Registro de Pago (Abono) -->
    <PaymentRegistrationModal
      v-if="showPaymentModal"
      :show="showPaymentModal"
      :transaction="selectedTransaction"
      @close="closePaymentModal"
      @payment-registered="onPaymentRegistered"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  Group,
  List,
  NavArrowDown,
  NavArrowLeft,
  NavArrowRight,
  Plus,
  Search,
  Xmark,
} from "@iconoir/vue";
import { useAccountsPayable } from "@/composables/useAccountsPayable";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import PaymentRegistrationModal from "@/components/AccountsPayable/PaymentRegistrationModal.vue";

const route = useRoute();
const router = useRouter();
const transactionStore = useTransactionStore();
const { pendingTransactions, totalPayable, payablesBySupplier } = useAccountsPayable();

const isLoading = ref(false);
const showPaymentModal = ref(false);
const selectedTransaction = ref(null);

// Controles de filtro, búsqueda, orden y vista
const statusFilter = ref("all"); // 'all' | 'pending' | 'partial' | 'acopio'
const searchQuery = ref("");
const sortBy = ref("debt_desc"); // 'debt_desc' | 'debt_asc' | 'date_asc' | 'date_desc'
const viewMode = ref("by_supplier"); // 'by_supplier' | 'table'
const collapsedSuppliers = ref({});

// Métricas derivadas para KPIs y pills
const pendingOnlyTransactions = computed(() =>
  pendingTransactions.value.filter((t) => t.paymentStatus === "pending")
);
const partialOnlyTransactions = computed(() =>
  pendingTransactions.value.filter((t) => t.paymentStatus === "partial")
);
const acopioTransactions = computed(() =>
  pendingTransactions.value.filter((t) => Boolean(t.acopioId))
);

const pendingOnlyCount = computed(() => pendingOnlyTransactions.value.length);
const pendingOnlyTotal = computed(() =>
  pendingOnlyTransactions.value.reduce((sum, t) => sum + (t.balance || 0), 0)
);
const partialOnlyCount = computed(() => partialOnlyTransactions.value.length);
const partialOnlyTotal = computed(() =>
  partialOnlyTransactions.value.reduce((sum, t) => sum + (t.balance || 0), 0)
);
const acopioCount = computed(() => acopioTransactions.value.length);

const hasActiveFilters = computed(
  () => statusFilter.value !== "all" || searchQuery.value.trim().length > 0
);

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function getTimestampMillis(timestamp) {
  if (!timestamp) return 0;
  if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
  if (typeof timestamp.toDate === "function") return timestamp.toDate().getTime();
  const parsed = new Date(timestamp).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

// Filtrado por estado y búsqueda en cliente
// TODO(vencimientos): Agregar filtrado para 'overdue' y 'due_soon' cuando el modelo de transactions incluya dueDate
const filteredTransactions = computed(() => {
  const query = normalizeText(searchQuery.value);

  return pendingTransactions.value.filter((t) => {
    if (statusFilter.value === "pending" && t.paymentStatus !== "pending") {
      return false;
    }
    if (statusFilter.value === "partial" && t.paymentStatus !== "partial") {
      return false;
    }
    if (statusFilter.value === "acopio" && !t.acopioId) {
      return false;
    }

    if (query) {
      const supplier = normalizeText(t.supplierName || "Proveedor Anónimo");
      const description = normalizeText(t.description);
      if (!supplier.includes(query) && !description.includes(query)) {
        return false;
      }
    }

    return true;
  });
});

// Ordenamiento en cliente
// TODO(vencimientos): Agregar orden 'due_date_asc' cuando exista dueDate en la transacción
const sortedTransactions = computed(() => {
  const list = [...filteredTransactions.value];

  list.sort((a, b) => {
    if (sortBy.value === "debt_asc") {
      return (a.balance || 0) - (b.balance || 0);
    }
    if (sortBy.value === "date_asc") {
      return (
        getTimestampMillis(a.createdAt || a.date) -
        getTimestampMillis(b.createdAt || b.date)
      );
    }
    if (sortBy.value === "date_desc") {
      return (
        getTimestampMillis(b.createdAt || b.date) -
        getTimestampMillis(a.createdAt || a.date)
      );
    }
    // Default: 'debt_desc'
    return (b.balance || 0) - (a.balance || 0);
  });

  return list;
});

// Agrupación por proveedor respetando filtros y ordenamiento
const groupedFilteredSuppliers = computed(() => {
  const grouped = {};

  sortedTransactions.value.forEach((transaction) => {
    const supplierId = transaction.supplierId || "anonymous-supplier";
    if (!grouped[supplierId]) {
      grouped[supplierId] = {
        supplierId,
        supplierName: transaction.supplierName || "Proveedor Anónimo",
        transactions: [],
        totalPending: 0,
        totalPaid: 0,
        oldestTimestamp: getTimestampMillis(transaction.createdAt || transaction.date),
        newestTimestamp: getTimestampMillis(transaction.createdAt || transaction.date),
      };
    }

    const ts = getTimestampMillis(transaction.createdAt || transaction.date);
    grouped[supplierId].transactions.push(transaction);
    grouped[supplierId].totalPending += transaction.balance || 0;
    grouped[supplierId].totalPaid += transaction.totalPaid || 0;
    if (ts < grouped[supplierId].oldestTimestamp) {
      grouped[supplierId].oldestTimestamp = ts;
    }
    if (ts > grouped[supplierId].newestTimestamp) {
      grouped[supplierId].newestTimestamp = ts;
    }
  });

  const groups = Object.values(grouped);

  groups.sort((a, b) => {
    if (sortBy.value === "debt_asc") {
      return a.totalPending - b.totalPending;
    }
    if (sortBy.value === "date_asc") {
      return a.oldestTimestamp - b.oldestTimestamp;
    }
    if (sortBy.value === "date_desc") {
      return b.newestTimestamp - a.newestTimestamp;
    }
    return b.totalPending - a.totalPending;
  });

  return groups;
});

function toggleStatusFilter(filter) {
  statusFilter.value = statusFilter.value === filter ? "all" : filter;
}

function resetStatusFilter() {
  statusFilter.value = "all";
}

function focusSuppliersView() {
  statusFilter.value = "all";
  viewMode.value = "by_supplier";
}

function clearAllFilters() {
  statusFilter.value = "all";
  searchQuery.value = "";
}

function toggleSupplierCollapse(supplierId) {
  collapsedSuppliers.value[supplierId] = !collapsedSuppliers.value[supplierId];
}

function isSupplierCollapsed(supplierId) {
  return Boolean(collapsedSuppliers.value[supplierId]);
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function checkAndOpenTargetTransaction() {
  const targetId = route.query.transactionId;
  if (!targetId || showPaymentModal.value) return;

  const found =
    pendingTransactions.value.find(
      (t) => t.uuid === targetId || t.id === targetId
    ) ||
    transactionStore.transactionsInStore.find(
      (t) => t.uuid === targetId || t.id === targetId
    );

  if (found) {
    console.log(
      "[AccountsPayable] Transacción encontrada por query param, abriendo modal de pago:",
      targetId
    );
    openPaymentModal(found);
  }
}

onMounted(async () => {
  isLoading.value = true;
  try {
    await transactionStore.fetchPendingPayables();
    checkAndOpenTargetTransaction();
  } catch (err) {
    console.error("Error al cargar transacciones:", err);
  } finally {
    isLoading.value = false;
  }
});

watch(
  pendingTransactions,
  () => {
    checkAndOpenTargetTransaction();
  },
  { deep: true }
);

function openPaymentModal(transaction) {
  selectedTransaction.value = transaction;
  showPaymentModal.value = true;
}

function closePaymentModal() {
  showPaymentModal.value = false;
  selectedTransaction.value = null;
  if (route.query.transactionId) {
    router.replace({
      name: "AccountsPayable",
      params: { businessId: route.params.businessId },
      query: {},
    });
  }
}

function onPaymentRegistered() {
  closePaymentModal();
}

function formatDate(timestamp) {
  if (!timestamp) return "";
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
</script>
