<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera editorial -->
    <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div class="flex flex-col items-start gap-0.5 min-w-0">
        <router-link
          :to="{
            name: 'BusinessDashboard',
            params: { businessId: route.params.businessId },
          }"
          class="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink wala-focus rounded-lg pr-2 transition-colors"
        >
          <NavArrowLeft class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Inicio</span>
        </router-link>
        <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
          Acopio
        </h1>
        <p class="text-xs sm:text-sm text-wala-ink-muted">
          Control de entregas, kilos y liquidaciones de socios
        </p>
      </div>

      <div class="flex items-center gap-2.5 w-full sm:w-auto">
        <button
          type="button"
          @click="handleAcopio"
          :disabled="filteredAcopios.length === 0"
          class="border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink-secondary hover:text-wala-ink font-semibold text-sm rounded-xl min-h-[48px] px-4 inline-flex items-center justify-center gap-2 transition-colors wala-focus disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          <Download class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Exportar</span>
        </button>

        <button
          type="button"
          @click="goToWizard"
          :disabled="isCheckingOpening"
          class="bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm rounded-xl min-h-[48px] px-5 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 transition-colors wala-focus disabled:opacity-60 disabled:cursor-not-allowed shrink-0"
        >
          <Plus class="w-4 h-4 shrink-0" stroke-width="2" />
          <span>Registrar Acopio</span>
        </button>
      </div>
    </header>

    <!-- Banda KPI Unificada e Interactiva -->
    <section
      aria-label="Resumen de acopios"
      class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
    >
      <div class="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-wala-divider">
        <!-- 1. ACOPIOS (Reset / Ver todos) -->
        <button
          type="button"
          :aria-pressed="statusFilter === 'all'"
          @click="statusFilter = 'all'"
          class="min-h-[44px] p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer wala-focus"
          :class="{ 'bg-wala-paper': statusFilter === 'all' }"
        >
          <div class="space-y-1 w-full min-w-0">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  v-if="statusFilter === 'all'"
                  class="w-2 h-2 rounded-full bg-wala-ink shrink-0"
                  aria-hidden="true"
                ></span>
                <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted truncate">
                  ACOPIOS
                </span>
              </div>
            </div>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
              {{ totalAcopiosCount }}
            </p>
          </div>
          <p class="text-xs text-wala-ink-muted">Ver todos</p>
        </button>

        <!-- 2. TOTAL ACOPIADO -->
        <button
          type="button"
          @click="statusFilter = 'all'"
          class="min-h-[44px] p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer wala-focus"
        >
          <div class="space-y-1 w-full min-w-0">
            <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted truncate">
              TOTAL ACOPIADO
            </span>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-system tabular-nums">
              {{ formatQuantity(totalQuantityKg) }}
              <span class="text-sm font-medium text-wala-ink-muted">kg / uni</span>
            </p>
          </div>
          <p class="text-xs text-wala-ink-muted tabular-nums">
            {{ activeSuppliersCount }} {{ activeSuppliersCount === 1 ? 'socio activo' : 'socios activos' }}
          </p>
        </button>

        <!-- 3. DEUDA PENDIENTE (Filtro principal unpaid) -->
        <button
          type="button"
          :aria-pressed="statusFilter === 'unpaid'"
          @click="toggleStatusFilter('unpaid')"
          class="min-h-[44px] p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer wala-focus"
          :class="{ 'bg-wala-paper': statusFilter === 'unpaid' }"
        >
          <div class="space-y-1 w-full min-w-0">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  v-if="statusFilter === 'unpaid'"
                  class="w-2 h-2 rounded-full bg-wala-out shrink-0"
                  aria-hidden="true"
                ></span>
                <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted truncate">
                  DEUDA PENDIENTE
                </span>
              </div>
              <Xmark
                v-if="statusFilter === 'unpaid'"
                class="w-3.5 h-3.5 text-wala-ink-muted shrink-0"
                stroke-width="1.8"
                aria-hidden="true"
              />
            </div>
            <p
              class="font-display text-2xl sm:text-3xl font-extrabold tabular-nums"
              :class="pendingDebtTotal > 0 ? 'text-wala-out' : 'text-wala-in'"
            >
              S/ {{ formatCurrency(pendingDebtTotal) }}
            </p>
          </div>
          <p class="text-xs text-wala-ink-muted tabular-nums">
            {{ unpaidCount }} sin liquidar
          </p>
        </button>

        <!-- 4. MONTO TOTAL (Filtro completed) -->
        <button
          type="button"
          :aria-pressed="statusFilter === 'completed'"
          @click="toggleStatusFilter('completed')"
          class="min-h-[44px] p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer wala-focus"
          :class="{ 'bg-wala-paper': statusFilter === 'completed' }"
        >
          <div class="space-y-1 w-full min-w-0">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 min-w-0">
                <span
                  v-if="statusFilter === 'completed'"
                  class="w-2 h-2 rounded-full bg-wala-in shrink-0"
                  aria-hidden="true"
                ></span>
                <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted truncate">
                  MONTO TOTAL
                </span>
              </div>
              <Xmark
                v-if="statusFilter === 'completed'"
                class="w-3.5 h-3.5 text-wala-ink-muted shrink-0"
                stroke-width="1.8"
                aria-hidden="true"
              />
            </div>
            <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
              S/ {{ formatCurrency(totalHistoricalAmount) }}
            </p>
          </div>
          <p class="text-xs text-wala-ink-muted tabular-nums">
            {{ completedCount }} {{ completedCount === 1 ? 'liquidado' : 'liquidados' }}
          </p>
        </button>
      </div>
    </section>

    <!-- Barra de Herramientas: Pills + Buscador + Toggle Tarjetas / Tabla -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <!-- Pills de filtro sincronizados con KPI -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
        <button
          type="button"
          @click="statusFilter = 'all'"
          class="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[38px] text-xs whitespace-nowrap transition-colors wala-focus shrink-0"
          :class="
            statusFilter === 'all'
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          "
        >
          <span>Todos</span>
          <span class="tabular-nums">({{ totalAcopiosCount }})</span>
        </button>

        <button
          type="button"
          @click="toggleStatusFilter('unpaid')"
          class="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[38px] text-xs whitespace-nowrap transition-colors wala-focus shrink-0"
          :class="
            statusFilter === 'unpaid'
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          "
        >
          <span>Deuda pendiente</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-xs font-semibold tabular-nums"
            :class="
              statusFilter === 'unpaid'
                ? 'bg-wala-surface/20 text-white'
                : unpaidCount > 0
                  ? 'bg-wala-out-soft text-wala-out'
                  : 'bg-wala-muted text-wala-ink-muted'
            "
          >
            {{ unpaidCount }}
          </span>
        </button>

        <button
          v-if="partialCount > 0"
          type="button"
          @click="toggleStatusFilter('partial')"
          class="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[38px] text-xs whitespace-nowrap transition-colors wala-focus shrink-0"
          :class="
            statusFilter === 'partial'
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          "
        >
          <span>Abono parcial</span>
          <span class="tabular-nums">({{ partialCount }})</span>
        </button>

        <button
          type="button"
          @click="toggleStatusFilter('completed')"
          class="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[38px] text-xs whitespace-nowrap transition-colors wala-focus shrink-0"
          :class="
            statusFilter === 'completed'
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          "
        >
          <span>Liquidados</span>
          <span class="tabular-nums">({{ completedCount }})</span>
        </button>

        <button
          type="button"
          @click="toggleStatusFilter('no_price')"
          class="inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[38px] text-xs whitespace-nowrap transition-colors wala-focus shrink-0"
          :class="
            statusFilter === 'no_price'
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
          "
        >
          <span>Por definir precio</span>
          <span
            class="px-1.5 py-0.5 rounded-full text-xs font-semibold tabular-nums"
            :class="
              statusFilter === 'no_price'
                ? 'bg-wala-surface/20 text-white'
                : noPriceCount > 0
                  ? 'bg-wala-highlight text-wala-ink'
                  : 'bg-wala-muted text-wala-ink-muted'
            "
          >
            {{ noPriceCount }}
          </span>
        </button>
      </div>

      <!-- Buscador + Toggle Tarjetas / Tabla -->
      <div class="flex items-center gap-2.5 w-full lg:w-auto">
        <div class="relative flex-1 lg:w-72">
          <Search
            class="w-4 h-4 text-wala-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            stroke-width="1.8"
          />
          <input
            v-model="searchQuery"
            type="text"
            data-preserve-case="true"
            placeholder="Buscar por producto o socio..."
            class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-9 pr-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus transition-colors"
          />
        </div>

        <div
          class="inline-flex bg-wala-surface border border-wala-divider rounded-xl p-1 shrink-0"
          role="group"
          aria-label="Modo de vista"
        >
          <button
            type="button"
            @click="viewMode = 'cards'"
            :aria-pressed="viewMode === 'cards'"
            aria-label="Vista en tarjetas"
            title="Vista en tarjetas"
            class="min-h-[36px] px-2.5 rounded-lg inline-flex items-center justify-center transition-colors wala-focus"
            :class="
              viewMode === 'cards'
                ? 'bg-wala-ink text-white'
                : 'text-wala-ink-muted hover:text-wala-ink'
            "
          >
            <ViewGrid class="w-4 h-4" stroke-width="1.8" />
          </button>
          <button
            type="button"
            @click="viewMode = 'table'"
            :aria-pressed="viewMode === 'table'"
            aria-label="Vista en tabla"
            title="Vista en tabla"
            class="min-h-[36px] px-2.5 rounded-lg inline-flex items-center justify-center transition-colors wala-focus"
            :class="
              viewMode === 'table'
                ? 'bg-wala-ink text-white'
                : 'text-wala-ink-muted hover:text-wala-ink'
            "
          >
            <List class="w-4 h-4" stroke-width="1.8" />
          </button>
        </div>
      </div>
    </div>

    <!-- Estado de carga -->
    <div v-if="acopioStore.loading">
      <div
        v-if="viewMode === 'cards'"
        class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
      >
        <AppSkeleton v-for="n in 6" :key="n" variant="card" />
      </div>
      <div
        v-else
        class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5"
      >
        <AppSkeleton variant="rows" :rows="5" />
      </div>
    </div>

    <!-- Vista Tarjetas -->
    <div
      v-else-if="filteredAcopios.length > 0 && viewMode === 'cards'"
      class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5"
    >
      <article
        v-for="acopio in filteredAcopios"
        :key="acopio.uuid"
        class="bg-wala-surface border border-wala-divider hover:border-wala-ink/30 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
      >
        <div class="space-y-2.5">
          <!-- Fila 1: Producto y Monto -->
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0 space-y-1">
              <h3 class="font-display text-base font-bold text-wala-ink leading-snug break-words">
                {{ acopio.productDescription }}
              </h3>
              <span class="inline-flex items-center bg-wala-system-soft text-wala-system rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums">
                {{ formatQuantity(acopio.quantity) }} {{ acopio.unit || 'uni' }}
              </span>
            </div>

            <div class="text-right shrink-0 space-y-0.5">
              <p class="font-display text-base font-extrabold text-wala-ink tabular-nums">
                {{ Number(acopio.agreedPrice || 0) === 0 ? '—' : `S/ ${formatCurrency(acopio.totalAmount)}` }}
              </p>
              <p class="font-mono text-xs text-wala-ink-muted tabular-nums">
                {{ formatDate(acopio.createdAt) }}
              </p>
            </div>
          </div>

          <!-- Fila 2: Socio y Precio pactado -->
          <div class="flex items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5 min-w-0 text-wala-ink-secondary font-medium">
              <User class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" stroke-width="1.8" />
              <router-link
                v-if="acopio.supplierId"
                :to="{
                  name: 'SupplierDetails',
                  params: {
                    businessId: route.params.businessId,
                    supplierId: acopio.supplierId,
                  },
                }"
                class="truncate hover:text-wala-system hover:underline wala-focus rounded transition-colors"
              >
                {{ acopio.supplierName }}
              </router-link>
              <span v-else class="truncate">{{ acopio.supplierName }}</span>
            </div>

            <span
              v-if="Number(acopio.agreedPrice || 0) > 0"
              class="font-mono text-wala-ink-muted tabular-nums shrink-0"
            >
              S/ {{ formatCurrency(acopio.agreedPrice) }} / {{ acopio.unit || 'uni' }}
            </span>
            <span
              v-else
              class="inline-flex items-center h-6 px-2 rounded-md bg-wala-highlight text-wala-ink font-semibold shrink-0"
            >
              Por definir
            </span>
          </div>
        </div>

        <!-- Fila 3: Pie (Estado + Acciones) -->
        <div class="border-t border-wala-divider pt-3 flex items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0"
            :class="statusBadgeClass(acopio.status)"
          >
            {{ statusLabel(acopio.status) }}
          </span>

          <div class="flex items-center gap-1.5 flex-wrap justify-end">
            <button
              v-if="acopio.status !== 'completed'"
              type="button"
              @click="openEditPriceModal(acopio)"
              class="px-2.5 min-h-[34px] rounded-lg border border-wala-divider text-wala-ink text-xs font-semibold transition-colors wala-focus"
              :class="
                Number(acopio.agreedPrice || 0) === 0
                  ? 'bg-wala-highlight hover:bg-wala-highlight/80'
                  : 'bg-wala-paper hover:bg-wala-muted'
              "
            >
              Ajustar precio
            </button>

            <button
              v-if="acopio.status !== 'completed'"
              type="button"
              @click="goToPayDebt(acopio)"
              class="px-3 min-h-[34px] rounded-lg bg-wala-system hover:bg-wala-system-hover text-white text-xs font-semibold transition-colors wala-focus"
            >
              Liquidar
            </button>

            <button
              v-if="acopio.status === 'completed' || acopio.status === 'partial'"
              type="button"
              @click="openDeleteModal(acopio)"
              title="Anular la liquidación y reabrir la cuenta por pagar"
              class="px-2.5 min-h-[34px] rounded-lg border border-wala-divider text-wala-ink-secondary hover:bg-wala-highlight hover:text-wala-ink text-xs font-semibold transition-colors wala-focus"
            >
              Anular
            </button>

            <button
              v-if="acopio.status === 'pending'"
              type="button"
              @click="openDeleteModal(acopio)"
              aria-label="Eliminar acopio"
              title="Eliminar este acopio y revertir registros"
              class="w-8 h-8 rounded-lg text-wala-ink-muted hover:text-wala-out hover:bg-wala-out-soft inline-flex items-center justify-center transition-colors wala-focus"
            >
              <Trash class="w-4 h-4" stroke-width="1.8" />
            </button>
          </div>
        </div>
      </article>
    </div>

    <!-- Vista Tabla -->
    <div
      v-else-if="filteredAcopios.length > 0 && viewMode === 'table'"
      class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
    >
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-wala-divider text-left">
          <thead class="bg-wala-paper border-b border-wala-divider text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
            <tr>
              <th class="px-5 py-3.5">Fecha</th>
              <th class="px-5 py-3.5">Producto</th>
              <th class="px-5 py-3.5">Cantidad</th>
              <th class="px-5 py-3.5">Precio pactado</th>
              <th class="px-5 py-3.5">Monto total</th>
              <th class="px-5 py-3.5">Socio</th>
              <th class="px-5 py-3.5">Estado</th>
              <th class="px-5 py-3.5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-wala-divider text-sm text-wala-ink">
            <tr
              v-for="acopio in filteredAcopios"
              :key="acopio.uuid"
              class="hover:bg-wala-paper/60 transition-colors"
            >
              <td class="px-5 py-3.5 whitespace-nowrap font-mono text-xs text-wala-ink-muted tabular-nums">
                {{ formatDate(acopio.createdAt) }}
              </td>
              <td class="px-5 py-3.5 font-display font-bold text-wala-ink">
                {{ acopio.productDescription }}
              </td>
              <td class="px-5 py-3.5 whitespace-nowrap tabular-nums">
                <span class="inline-flex items-center bg-wala-system-soft text-wala-system rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums">
                  {{ formatQuantity(acopio.quantity) }} {{ acopio.unit || 'uni' }}
                </span>
              </td>
              <td class="px-5 py-3.5 whitespace-nowrap tabular-nums">
                <span
                  v-if="Number(acopio.agreedPrice || 0) === 0"
                  class="inline-flex items-center h-6 px-2 rounded-md bg-wala-highlight text-wala-ink font-semibold text-xs"
                >
                  Por definir
                </span>
                <span v-else class="font-mono text-xs text-wala-ink-secondary">
                  S/ {{ formatCurrency(acopio.agreedPrice) }}
                </span>
              </td>
              <td class="px-5 py-3.5 whitespace-nowrap font-display font-bold text-wala-ink tabular-nums">
                {{ Number(acopio.agreedPrice || 0) === 0 ? '—' : `S/ ${formatCurrency(acopio.totalAmount)}` }}
              </td>
              <td class="px-5 py-3.5 text-wala-ink-secondary font-medium">
                <router-link
                  v-if="acopio.supplierId"
                  :to="{
                    name: 'SupplierDetails',
                    params: {
                      businessId: route.params.businessId,
                      supplierId: acopio.supplierId,
                    },
                  }"
                  class="hover:text-wala-system hover:underline wala-focus rounded transition-colors"
                >
                  {{ acopio.supplierName }}
                </router-link>
                <span v-else>{{ acopio.supplierName }}</span>
              </td>
              <td class="px-5 py-3.5 whitespace-nowrap">
                <span
                  class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold"
                  :class="statusBadgeClass(acopio.status)"
                >
                  {{ statusLabel(acopio.status) }}
                </span>
              </td>
              <td class="px-5 py-3.5 whitespace-nowrap text-right">
                <div class="inline-flex items-center justify-end gap-1.5">
                  <button
                    v-if="acopio.status !== 'completed'"
                    type="button"
                    @click="openEditPriceModal(acopio)"
                    class="px-2.5 min-h-[34px] rounded-lg border border-wala-divider text-wala-ink text-xs font-semibold transition-colors wala-focus"
                    :class="
                      Number(acopio.agreedPrice || 0) === 0
                        ? 'bg-wala-highlight hover:bg-wala-highlight/80'
                        : 'bg-wala-paper hover:bg-wala-muted'
                    "
                  >
                    Ajustar precio
                  </button>

                  <button
                    v-if="acopio.status !== 'completed'"
                    type="button"
                    @click="goToPayDebt(acopio)"
                    class="px-3 min-h-[34px] rounded-lg bg-wala-system hover:bg-wala-system-hover text-white text-xs font-semibold transition-colors wala-focus"
                  >
                    Liquidar
                  </button>

                  <button
                    v-if="acopio.status === 'completed' || acopio.status === 'partial'"
                    type="button"
                    @click="openDeleteModal(acopio)"
                    title="Anular la liquidación y reabrir la cuenta por pagar"
                    class="px-2.5 min-h-[34px] rounded-lg border border-wala-divider text-wala-ink-secondary hover:bg-wala-highlight hover:text-wala-ink text-xs font-semibold transition-colors wala-focus"
                  >
                    Anular
                  </button>

                  <button
                    v-if="acopio.status === 'pending'"
                    type="button"
                    @click="openDeleteModal(acopio)"
                    aria-label="Eliminar acopio"
                    title="Eliminar este acopio y revertir registros"
                    class="w-8 h-8 rounded-lg text-wala-ink-muted hover:text-wala-out hover:bg-wala-out-soft inline-flex items-center justify-center transition-colors wala-focus"
                  >
                    <Trash class="w-4 h-4" stroke-width="1.8" />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Estado vacío -->
    <div
      v-else
      class="bg-wala-surface border border-wala-divider rounded-xl p-10 text-center space-y-4"
    >
      <!-- Doodle minimalista editorial en mix-blend-multiply -->
      <svg
        class="w-16 h-16 mx-auto text-wala-ink mix-blend-multiply"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M18 14h28a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4Z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M22 10v8M32 10v8M42 10v8"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
        <path
          d="M22 28h20M22 36h14"
          stroke="#2F6F73"
          stroke-width="2"
          stroke-linecap="round"
        />
        <circle cx="42" cy="42" r="5" fill="#FBECC8" stroke="currentColor" stroke-width="1.8" />
      </svg>

      <div class="space-y-1">
        <h3 class="font-display text-lg font-bold text-wala-ink">
          No se encontraron acopios
        </h3>
        <p class="text-sm text-wala-ink-muted max-w-md mx-auto">
          {{
            hasActiveFilters
              ? 'No hay entregas que coincidan con el filtro o búsqueda actual.'
              : 'Registra tu primer acopio para llevar el control de kilos y liquidaciones de socios.'
          }}
        </p>
      </div>

      <div class="pt-1">
        <button
          v-if="hasActiveFilters"
          type="button"
          @click="clearFilters"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
        >
          Limpiar filtros
        </button>
        <button
          v-else
          type="button"
          @click="goToWizard"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <Plus class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Registrar primer acopio</span>
        </button>
      </div>
    </div>

    <!-- Modal Ajustar Precio Pactado -->
    <div
      v-if="showEditPriceModal && selectedAcopio"
      class="fixed inset-0 z-50 overflow-y-auto bg-wala-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-edit-price-title"
    >
      <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-6 space-y-4">
        <div class="space-y-1">
          <h3 id="modal-edit-price-title" class="font-display font-bold text-wala-ink text-lg">
            Ajustar Precio Pactado
          </h3>
          <p class="text-sm text-wala-ink-secondary">
            Modifica el precio acordado para el acopio de
            <strong class="text-wala-ink">{{ selectedAcopio.productDescription }}</strong>
            a cargo de
            <strong class="text-wala-ink">{{ selectedAcopio.supplierName }}</strong>.
          </p>
        </div>

        <div class="bg-wala-paper border border-wala-divider rounded-xl p-4 text-sm space-y-1.5">
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Cantidad:</span>
            <span class="font-semibold text-wala-ink tabular-nums">
              {{ formatQuantity(selectedAcopio.quantity) }} {{ selectedAcopio.unit || 'uni' }}
            </span>
          </div>
          <div class="flex justify-between text-wala-ink-secondary">
            <span>Precio actual:</span>
            <span class="font-semibold text-wala-ink tabular-nums">
              S/ {{ formatCurrency(selectedAcopio.agreedPrice) }}
            </span>
          </div>
        </div>

        <div class="space-y-2">
          <label
            for="edit-price-input"
            class="block text-xs font-display font-bold text-wala-ink-muted uppercase tracking-wider"
          >
            Nuevo Precio Pactado por Unidad
          </label>
          <div class="relative">
            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-wala-ink-muted text-sm font-medium pointer-events-none">
              S/
            </span>
            <input
              id="edit-price-input"
              v-model.number="newPriceInputValue"
              type="number"
              step="0.01"
              min="0"
              class="w-full pl-9 pr-4 min-h-[44px] border border-wala-divider bg-wala-paper rounded-xl focus:border-wala-primary wala-focus text-base font-bold text-wala-ink tabular-nums transition-colors"
              placeholder="0.00"
            />
          </div>
          <div class="flex justify-between text-xs text-wala-ink-muted pt-1">
            <span>Nuevo monto total:</span>
            <span class="font-display font-bold text-wala-system tabular-nums">
              S/ {{ formatCurrency(selectedAcopio.quantity * (newPriceInputValue || 0)) }}
            </span>
          </div>
        </div>

        <div class="flex gap-3 pt-2">
          <button
            type="button"
            @click="closeEditPriceModal"
            class="flex-1 min-h-[44px] px-4 border border-wala-divider bg-wala-surface hover:bg-wala-muted rounded-xl text-wala-ink font-semibold text-sm transition-colors wala-focus"
          >
            Cancelar
          </button>
          <button
            type="button"
            @click="saveNewPrice"
            :disabled="isSubmittingPrice || newPriceInputValue === null || newPriceInputValue < 0"
            class="flex-1 min-h-[44px] px-4 bg-wala-system hover:bg-wala-system-hover text-white font-semibold text-sm rounded-xl disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 wala-focus"
          >
            <span
              v-if="isSubmittingPrice"
              class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
            ></span>
            <span>Guardar Ajuste</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Modal Confirmar Anulación de Liquidación o Eliminación de Acopio -->
    <div
      v-if="showDeleteModal && selectedAcopioForDelete"
      class="fixed inset-0 z-50 overflow-y-auto bg-wala-ink/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-delete-title"
    >
      <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-6 space-y-4">
        <div class="flex items-start gap-3">
          <div
            class="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            :class="isRevertingLiquidation ? 'bg-wala-highlight text-wala-ink' : 'bg-wala-out-soft text-wala-out'"
          >
            <WarningTriangle v-if="isRevertingLiquidation" class="w-5 h-5" stroke-width="1.8" />
            <Trash v-else class="w-5 h-5" stroke-width="1.8" />
          </div>
          <div class="space-y-0.5">
            <h3 id="modal-delete-title" class="font-display font-bold text-wala-ink text-lg leading-snug">
              {{ isRevertingLiquidation ? '¿Anular liquidación de este acopio?' : '¿Eliminar este acopio?' }}
            </h3>
            <p class="text-xs text-wala-ink-muted">
              {{
                isRevertingLiquidation
                  ? 'Se revertirá la salida de dinero y se reabrirá la deuda con el socio'
                  : 'Se revertirán todos los registros vinculados'
              }}
            </p>
          </div>
        </div>

        <!-- Ficha de detalles -->
        <div class="bg-wala-paper border border-wala-divider rounded-xl p-4 text-sm space-y-2">
          <div class="flex justify-between gap-2 text-wala-ink-secondary">
            <span>Producto:</span>
            <span class="font-semibold text-wala-ink text-right">
              {{ selectedAcopioForDelete.productDescription }}
            </span>
          </div>

          <div v-if="isRevertingLiquidation" class="flex justify-between gap-2 text-wala-ink-secondary">
            <span>Stock en inventario:</span>
            <span class="font-semibold text-wala-system tabular-nums">
              {{ formatQuantity(selectedAcopioForDelete.quantity) }} {{ selectedAcopioForDelete.unit || 'uni' }} (Intacto)
            </span>
          </div>
          <div v-else class="flex justify-between gap-2 text-wala-ink-secondary">
            <span>Stock a descontar:</span>
            <span class="font-semibold text-wala-out tabular-nums">
              -{{ formatQuantity(selectedAcopioForDelete.quantity) }} {{ selectedAcopioForDelete.unit || 'uni' }}
            </span>
          </div>

          <div class="flex justify-between gap-2 text-wala-ink-secondary">
            <span>Socio / Productor:</span>
            <span class="font-semibold text-wala-ink text-right">
              {{ selectedAcopioForDelete.supplierName }}
            </span>
          </div>

          <div class="flex justify-between gap-2 text-wala-ink-secondary">
            <span>{{ isRevertingLiquidation ? 'Monto a reintegrar:' : 'Monto del acopio:' }}</span>
            <span class="font-display font-bold text-wala-ink tabular-nums">
              S/ {{ formatCurrency(selectedAcopioForDelete.totalAmount) }}
            </span>
          </div>
        </div>

        <!-- Explicación según acción -->
        <div
          v-if="isRevertingLiquidation"
          class="p-3.5 bg-wala-quote border border-wala-divider rounded-xl text-xs text-wala-ink-secondary space-y-2"
        >
          <p class="font-semibold text-wala-ink flex items-center gap-1.5">
            <InfoCircle class="w-4 h-4 text-wala-ink shrink-0" stroke-width="1.8" />
            <span>Al anular la liquidación:</span>
          </p>
          <ul class="list-disc list-inside space-y-1">
            <li>
              <strong class="text-wala-ink">El inventario no se modificará:</strong>
              Los <strong class="tabular-nums">{{ formatQuantity(selectedAcopioForDelete.quantity) }} {{ selectedAcopioForDelete.unit || 'uni' }}</strong> se mantienen en tu almacén.
            </li>
            <li>
              <strong class="text-wala-ink">Reversión del dinero:</strong>
              La salida de dinero se anulará y los fondos retornarán a tu Caja o Banco.
            </li>
            <li>
              <strong class="text-wala-ink">Reapertura de la deuda:</strong>
              El acopio volverá a figurar con <strong class="text-wala-ink">Deuda Pendiente</strong>.
            </li>
          </ul>
        </div>
        <div
          v-else
          class="p-3.5 bg-wala-quote border border-wala-divider rounded-xl text-xs text-wala-ink-secondary flex items-start gap-2"
        >
          <InfoCircle class="w-4 h-4 text-wala-ink shrink-0 mt-0.5" stroke-width="1.8" />
          <p>
            Se descontará la cantidad del inventario y se anulará la cuenta por pagar registrada a nombre del socio.
          </p>
        </div>

        <!-- Botones de Acción -->
        <div class="flex gap-3 pt-2">
          <button
            type="button"
            @click="closeDeleteModal"
            :disabled="isProcessingAction"
            class="flex-1 min-h-[44px] px-4 border border-wala-divider bg-wala-surface hover:bg-wala-muted rounded-xl text-wala-ink font-semibold text-sm transition-colors wala-focus disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            v-if="isRevertingLiquidation"
            type="button"
            @click="confirmAction"
            :disabled="isProcessingAction"
            class="flex-1 min-h-[44px] px-4 bg-wala-ink hover:bg-wala-ink/90 text-white font-semibold text-sm rounded-xl disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 wala-focus"
          >
            <span
              v-if="isProcessingAction"
              class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
            ></span>
            <span>{{ isProcessingAction ? 'Anulando...' : 'Sí, anular liquidación' }}</span>
          </button>
          <button
            v-else
            type="button"
            @click="confirmAction"
            :disabled="isProcessingAction"
            class="flex-1 min-h-[44px] px-4 bg-wala-out hover:bg-wala-out/90 text-white font-semibold text-sm rounded-xl disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 wala-focus"
          >
            <span
              v-if="isProcessingAction"
              class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"
            ></span>
            <span>{{ isProcessingAction ? 'Eliminando...' : 'Sí, eliminar' }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import {
  NavArrowLeft,
  Plus,
  Xmark,
  Search,
  ViewGrid,
  List,
  User,
  Trash,
  InfoCircle,
  WarningTriangle,
  Download,
} from '@iconoir/vue';
import { useAcopioStore } from '@/stores/acopioStore';
import { useInventoryStore } from '@/stores/inventoryStore';
import { useToast } from '@/composables/useToast';
import { useCashOpeningValidation } from '@/composables/useCashOpeningValidation';
import AppSkeleton from '@/components/ui/AppSkeleton.vue';

const router = useRouter();
const route = useRoute();
const acopioStore = useAcopioStore();
const inventoryStore = useInventoryStore();
const { success, error: showError } = useToast();
const { checkCashOpening, showOpeningRequiredToast } = useCashOpeningValidation();

// State
const searchQuery = ref('');
const statusFilter = ref('all');
const viewMode = ref(
  typeof window !== 'undefined' && window.innerWidth >= 768 ? 'table' : 'cards'
);

const showEditPriceModal = ref(false);
const selectedAcopio = ref(null);
const newPriceInputValue = ref(0);
const isSubmittingPrice = ref(false);

const showDeleteModal = ref(false);
const selectedAcopioForDelete = ref(null);
const isProcessingAction = ref(false);
const isCheckingOpening = ref(false);

const isRevertingLiquidation = computed(() => {
  return (
    selectedAcopioForDelete.value?.status === 'completed' ||
    selectedAcopioForDelete.value?.status === 'partial'
  );
});

onMounted(() => {
  acopioStore.fetchAcopios();
});

onUnmounted(() => {
  acopioStore.cleanup();
});

// Computed Metrics
const totalAcopiosCount = computed(() => acopioStore.acopios.length);

const totalQuantityKg = computed(() => {
  return acopioStore.acopios.reduce((sum, a) => sum + (Number(a.quantity) || 0), 0);
});

const activeSuppliersCount = computed(() => {
  const ids = new Set(
    acopioStore.acopios
      .map((a) => a.supplierId || a.supplierName)
      .filter(Boolean)
  );
  return ids.size;
});

// Conserva el cálculo actual: en Firestore acopios no almacena pendingAmount ni paidAmount
const pendingDebtTotal = computed(() => {
  return acopioStore.acopios
    .filter((a) => a.status !== 'completed')
    .reduce((sum, a) => sum + (a.totalAmount || 0), 0);
});

const totalHistoricalAmount = computed(() => {
  return acopioStore.acopios.reduce((sum, a) => sum + (a.totalAmount || 0), 0);
});

const unpaidCount = computed(
  () => acopioStore.acopios.filter((a) => a.status !== 'completed').length
);

const partialCount = computed(
  () => acopioStore.acopios.filter((a) => a.status === 'partial').length
);

const completedCount = computed(
  () => acopioStore.acopios.filter((a) => a.status === 'completed').length
);

const noPriceCount = computed(
  () => acopioStore.acopios.filter((a) => Number(a.agreedPrice || 0) === 0).length
);

const hasActiveFilters = computed(() => {
  return statusFilter.value !== 'all' || searchQuery.value.trim() !== '';
});

const filteredAcopios = computed(() => {
  let list = acopioStore.acopios;

  // Filtrado por búsqueda
  if (searchQuery.value.trim() !== '') {
    const q = searchQuery.value.toLowerCase().trim();
    list = list.filter(
      (a) =>
        (a.productDescription || '').toLowerCase().includes(q) ||
        (a.supplierName || '').toLowerCase().includes(q)
    );
  }

  // Filtrado por estado
  if (statusFilter.value === 'unpaid') {
    list = list.filter((a) => a.status !== 'completed');
  } else if (statusFilter.value === 'no_price') {
    list = list.filter((a) => Number(a.agreedPrice || 0) === 0);
  } else if (statusFilter.value !== 'all') {
    list = list.filter((a) => a.status === statusFilter.value);
  }

  return list;
});

const toggleStatusFilter = (target) => {
  statusFilter.value = statusFilter.value === target ? 'all' : target;
};

const clearFilters = () => {
  statusFilter.value = 'all';
  searchQuery.value = '';
};

// Formatters
const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatQuantity = (val) => {
  const num = Number(val) || 0;
  return num.toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

const formatDate = (timestamp) => {
  if (!timestamp) return '';
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  return date.toLocaleDateString('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const statusBadgeClass = (status) => {
  if (status === 'completed') return 'bg-wala-in-soft text-wala-in';
  if (status === 'partial') return 'bg-wala-highlight text-wala-ink';
  return 'bg-wala-out-soft text-wala-out';
};

const statusLabel = (status) => {
  if (status === 'completed') return 'Liquidado';
  if (status === 'partial') return 'Abono Parcial';
  return 'Deuda Pendiente';
};

// Navigation
const goToWizard = async () => {
  if (isCheckingOpening.value) return;
  isCheckingOpening.value = true;
  try {
    const businessId = route.params.businessId;
    const hasOpening = await checkCashOpening(businessId);
    if (!hasOpening) {
      showOpeningRequiredToast(businessId);
      return;
    }
    router.push({
      name: 'InventoryAcopioWizard',
      params: { businessId },
    });
  } catch (err) {
    console.error('Error al verificar apertura de caja:', err);
    showOpeningRequiredToast(route.params.businessId);
  } finally {
    isCheckingOpening.value = false;
  }
};

const goToPayDebt = (acopio) => {
  router.push({
    name: 'AccountsPayable',
    params: { businessId: route.params.businessId },
    query: acopio?.transactionId ? { transactionId: acopio.transactionId } : {},
  });
};

const handleAcopio = () => {
  if (!filteredAcopios.value.length) return;

  const headers = [
    'Fecha',
    'Producto',
    'Cantidad',
    'Unidad',
    'Precio Pactado (S/)',
    'Monto Total (S/)',
    'Socio',
    'Estado',
  ];

  const escapeCsv = (value) => {
    const str = String(value ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = filteredAcopios.value.map((a) => [
    formatDate(a.createdAt),
    a.productDescription || '',
    (Number(a.quantity) || 0).toFixed(2),
    a.unit || 'uni',
    (Number(a.agreedPrice) || 0).toFixed(2),
    (Number(a.totalAmount) || 0).toFixed(2),
    a.supplierName || '',
    statusLabel(a.status),
  ]);

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.setAttribute('download', `acopios-${today}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  success('Historial de acopios exportado');
};

// Edit Price Modal functions
const openEditPriceModal = (acopio) => {
  selectedAcopio.value = acopio;
  newPriceInputValue.value = acopio.agreedPrice || 0;
  showEditPriceModal.value = true;
};

const closeEditPriceModal = () => {
  selectedAcopio.value = null;
  newPriceInputValue.value = 0;
  showEditPriceModal.value = false;
};

const saveNewPrice = async () => {
  if (newPriceInputValue.value === null || newPriceInputValue.value < 0) return;
  isSubmittingPrice.value = true;

  try {
    await acopioStore.updateAcopioPrice(
      selectedAcopio.value.uuid,
      newPriceInputValue.value
    );
    success('Precio pactado ajustado con éxito');
    closeEditPriceModal();
  } catch (err) {
    showError('Error al ajustar el precio pactado');
  } finally {
    isSubmittingPrice.value = false;
  }
};

// Delete Acopio Modal functions
const openDeleteModal = (acopio) => {
  selectedAcopioForDelete.value = acopio;
  showDeleteModal.value = true;
};

const closeDeleteModal = () => {
  selectedAcopioForDelete.value = null;
  showDeleteModal.value = false;
};

const confirmAction = async () => {
  if (!selectedAcopioForDelete.value) return;
  isProcessingAction.value = true;

  try {
    const businessId = route.params.businessId;
    const acopioId =
      selectedAcopioForDelete.value.uuid || selectedAcopioForDelete.value.id;

    if (isRevertingLiquidation.value) {
      // 1. Validar apertura de caja obligatoria antes de anular liquidación
      const hasOpening = await checkCashOpening(businessId);
      if (!hasOpening) {
        showOpeningRequiredToast(businessId);
        return;
      }

      // 2. Anular liquidación (reintegra dinero a caja/banco y reabre deuda sin tocar stock)
      await acopioStore.revertLiquidation(acopioId);
      success(
        'Liquidación anulada exitosamente. El dinero fue reintegrado a caja/banco y la deuda quedó reabierta.'
      );
    } else {
      // 1. Eliminar acopio pendiente (descuenta stock y elimina registros)
      await acopioStore.deleteAcopio(acopioId);

      // 2. Refrescar inventario local para reflejar la reducción de stock
      try {
        await inventoryStore.getItemsInInventory();
      } catch (invErr) {
        console.warn(
          'Advertencia al refrescar inventario tras eliminar acopio:',
          invErr
        );
      }

      success('Acopio eliminado y registros revertidos exitosamente');
    }

    closeDeleteModal();
  } catch (err) {
    console.error('Error al procesar acción sobre acopio:', err);
    if (err.message && err.message.includes('aperturar la caja primero')) {
      showOpeningRequiredToast(route.params.businessId);
    } else {
      showError('Error: ' + (err.message || 'Error desconocido'));
    }
  } finally {
    isProcessingAction.value = false;
  }
};
</script>
