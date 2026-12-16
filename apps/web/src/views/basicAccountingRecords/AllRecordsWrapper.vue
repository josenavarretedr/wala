<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header
      class="flex flex-col lg:flex-row lg:items-end justify-between gap-4"
    >
      <div class="flex flex-col items-start gap-0.5 min-w-0">
        <router-link
          :to="{
            name: 'BusinessDashboard',
            params: { businessId: currentBusinessId },
          }"
          class="min-h-[44px] inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink wala-focus rounded-lg pr-2 transition-colors"
        >
          <NavArrowLeft class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Inicio</span>
        </router-link>

        <h1
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]"
        >
          Historial de Movimientos
        </h1>
        <p class="text-xs sm:text-sm text-wala-ink-muted mt-0.5 tabular-nums">
          {{ activeRangeLabel }} · {{ filteredTransactions.length }}
          {{ filteredTransactions.length === 1 ? "movimiento" : "movimientos" }}
        </p>
      </div>

      <!-- Controles de período y acciones -->
      <div class="flex flex-wrap items-center gap-2.5">
        <div
          role="group"
          aria-label="Período del historial"
          class="bg-wala-surface border border-wala-divider rounded-xl p-1 inline-flex flex-wrap gap-1 max-w-full"
        >
          <button
            v-for="option in periodOptions"
            :key="option.value"
            type="button"
            :aria-pressed="selectedPeriod === option.value"
            @click="selectPeriod(option.value)"
            :class="[
              'min-h-[36px] px-3 text-xs rounded-lg transition-colors wala-focus whitespace-nowrap',
              selectedPeriod === option.value
                ? 'bg-wala-ink text-white font-semibold'
                : 'text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted/60 font-medium',
            ]"
          >
            {{ option.label }}
          </button>
        </div>

        <button
          type="button"
          @click="handleExport"
          :disabled="isLoading || isExporting"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted disabled:opacity-50 disabled:cursor-not-allowed text-wala-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <Download class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>{{ isExporting ? "Exportando..." : "Exportar" }}</span>
        </button>

        <router-link
          :to="{
            name: 'BasicAccountingRecordsBook',
            params: { businessId: currentBusinessId },
          }"
          class="min-h-[44px] px-4 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <Plus class="w-4 h-4 shrink-0" stroke-width="1.8" />
          <span>Registrar</span>
        </router-link>
      </div>
    </header>

    <!-- Barra de rango personalizado -->
    <section
      v-if="selectedPeriod === 'custom'"
      aria-label="Rango personalizado"
      class="bg-wala-surface border border-wala-divider rounded-xl p-3.5 wala-slide space-y-3"
    >
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
          <div>
            <label
              for="history-custom-start"
              class="block text-xs font-medium text-wala-ink-secondary mb-1"
            >
              Desde
            </label>
            <input
              id="history-custom-start"
              v-model="customStartDate"
              type="date"
              :max="customEndDate || todayKey"
              class="w-full min-h-[44px] rounded-xl border border-wala-divider bg-wala-paper px-3 text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus"
            />
          </div>
          <div>
            <label
              for="history-custom-end"
              class="block text-xs font-medium text-wala-ink-secondary mb-1"
            >
              Hasta
            </label>
            <input
              id="history-custom-end"
              v-model="customEndDate"
              type="date"
              :min="customStartDate"
              :max="todayKey"
              class="w-full min-h-[44px] rounded-xl border border-wala-divider bg-wala-paper px-3 text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus"
            />
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            @click="applyCustomRange"
            class="min-h-[44px] px-4 rounded-xl bg-wala-ink hover:bg-wala-ink/90 text-white text-sm font-semibold transition-colors wala-focus"
          >
            Aplicar rango
          </button>
          <button
            type="button"
            @click="loadAllHistory"
            class="min-h-[44px] px-3.5 rounded-xl border border-wala-divider bg-wala-paper hover:bg-wala-muted text-xs font-semibold text-wala-ink-secondary transition-colors wala-focus"
          >
            Cargar todo
          </button>
        </div>
      </div>

      <p
        v-if="loadedAllHistory || customRangeDaysCount > 90"
        class="text-xs text-wala-ink-secondary bg-wala-highlight/70 border border-wala-divider rounded-lg px-3 py-2 flex items-center gap-2"
      >
        <WarningTriangle class="w-4 h-4 text-wala-primary shrink-0" stroke-width="1.8" />
        <span>
          {{
            loadedAllHistory
              ? "Mostrando todo el historial disponible con paginación visual controlada."
              : "Rango amplio seleccionado; los registros se muestran paginados para mantener la fluidez."
          }}
        </span>
      </p>
    </section>

    <!-- Banda KPI reactiva al filtro (1 sola tarjeta plana · 4 celdas) -->
    <section
      aria-label="Resumen del período filtrado"
      class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-wala-divider"
    >
      <!-- 1. ENTRADAS -->
      <button
        type="button"
        @click="toggleKpiFilter('entries')"
        :aria-pressed="typeFilter === 'entries'"
        :class="[
          'p-4 sm:p-5 text-left transition-colors wala-focus',
          typeFilter === 'entries'
            ? 'bg-wala-paper'
            : 'hover:bg-wala-paper/60',
        ]"
      >
        <div class="flex items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
          >
            <span
              v-if="typeFilter === 'entries'"
              class="w-2 h-2 rounded-full bg-wala-in shrink-0"
              aria-hidden="true"
            />
            ENTRADAS
          </span>
          <Xmark
            v-if="typeFilter === 'entries'"
            class="w-3.5 h-3.5 text-wala-ink-muted shrink-0"
            stroke-width="2"
          />
        </div>
        <div
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-in tabular-nums mt-1 truncate"
        >
          +S/ {{ formatAmount(kpiSummary.entriesTotal) }}
        </div>
        <div class="text-xs text-wala-ink-muted tabular-nums mt-0.5">
          {{ kpiSummary.entriesCount }}
          {{ kpiSummary.entriesCount === 1 ? "operación" : "operaciones" }}
        </div>
      </button>

      <!-- 2. SALIDAS -->
      <button
        type="button"
        @click="toggleKpiFilter('exits')"
        :aria-pressed="typeFilter === 'exits'"
        :class="[
          'p-4 sm:p-5 text-left transition-colors wala-focus',
          typeFilter === 'exits'
            ? 'bg-wala-paper'
            : 'hover:bg-wala-paper/60',
        ]"
      >
        <div class="flex items-center justify-between gap-2">
          <span
            class="inline-flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
          >
            <span
              v-if="typeFilter === 'exits'"
              class="w-2 h-2 rounded-full bg-wala-out shrink-0"
              aria-hidden="true"
            />
            SALIDAS
          </span>
          <Xmark
            v-if="typeFilter === 'exits'"
            class="w-3.5 h-3.5 text-wala-ink-muted shrink-0"
            stroke-width="2"
          />
        </div>
        <div
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-out tabular-nums mt-1 truncate"
        >
          -S/ {{ formatAmount(kpiSummary.exitsTotal) }}
        </div>
        <div class="text-xs text-wala-ink-muted tabular-nums mt-0.5">
          {{ kpiSummary.exitsCount }}
          {{ kpiSummary.exitsCount === 1 ? "operación" : "operaciones" }}
        </div>
      </button>

      <!-- 3. FLUJO NETO -->
      <div class="p-4 sm:p-5 text-left">
        <div
          class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
        >
          FLUJO NETO
        </div>
        <div
          :class="[
            'font-display text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 truncate',
            kpiSummary.netFlow >= 0 ? 'text-wala-in' : 'text-wala-out',
          ]"
        >
          {{ kpiSummary.netFlow >= 0 ? "+" : "-" }}S/
          {{ formatAmount(Math.abs(kpiSummary.netFlow)) }}
        </div>
        <div class="text-xs text-wala-ink-muted mt-0.5">Balance del filtro</div>
      </div>

      <!-- 4. REGISTROS -->
      <button
        type="button"
        @click="resetTypeFilter"
        :class="[
          'p-4 sm:p-5 text-left transition-colors wala-focus',
          typeFilter !== 'all'
            ? 'hover:bg-wala-paper/70'
            : 'hover:bg-wala-paper/40',
        ]"
      >
        <div class="flex items-center justify-between gap-2">
          <span
            class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted"
          >
            REGISTROS
          </span>
          <span
            v-if="typeFilter !== 'all'"
            class="text-xs font-medium text-wala-system"
          >
            Ver todos
          </span>
        </div>
        <div
          class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums mt-1"
        >
          {{ filteredTransactions.length }}
        </div>
        <div class="text-xs text-wala-ink-muted tabular-nums mt-0.5">
          en {{ groupedDaysCount }}
          {{ groupedDaysCount === 1 ? "día" : "días" }}
        </div>
      </button>
    </section>

    <!-- Barra de filtros, búsqueda y toggle de vista -->
    <section
      aria-label="Filtros y vista de movimientos"
      class="flex flex-col xl:flex-row xl:items-center justify-between gap-3"
    >
      <!-- Izquierda: Pills de tipo de registro -->
      <div class="flex items-center gap-2 overflow-x-auto pb-1 xl:pb-0">
        <button
          v-for="pill in typePills"
          :key="pill.value"
          type="button"
          :aria-pressed="typeFilter === pill.value"
          @click="typeFilter = pill.value"
          :class="[
            'rounded-full px-3.5 min-h-[44px] text-xs whitespace-nowrap shrink-0 transition-colors wala-focus tabular-nums',
            typeFilter === pill.value
              ? 'bg-wala-ink text-white font-semibold'
              : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium',
          ]"
        >
          {{ pill.label }}
        </button>
      </div>

      <!-- Derecha: Select cuenta + Buscador + Toggle vista -->
      <div
        class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
      >
        <select
          v-model="accountFilter"
          aria-label="Filtrar por cuenta o medio de pago"
          class="rounded-xl border border-wala-divider bg-wala-surface px-3 min-h-[44px] text-xs sm:text-sm font-medium text-wala-ink focus:border-wala-primary wala-focus"
        >
          <option value="all">Todas las cuentas</option>
          <option value="cash">Efectivo</option>
          <option value="bank">Yape / Plin</option>
          <option value="credit">Crédito / Pendiente</option>
        </select>

        <div class="relative flex-1 sm:w-64">
          <Search
            class="w-4 h-4 text-wala-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            stroke-width="1.8"
          />
          <input
            v-model="searchQuery"
            type="text"
            data-preserve-case="true"
            placeholder="Buscar cliente, ítem o nota..."
            aria-label="Buscar en movimientos"
            class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-9 pr-9 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Limpiar búsqueda"
            class="absolute right-0 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg wala-focus"
          >
            <Xmark class="w-4 h-4" stroke-width="1.8" />
          </button>
        </div>

        <div
          role="group"
          aria-label="Modo de visualización"
          class="inline-flex bg-wala-surface border border-wala-divider rounded-xl p-1 shrink-0 self-start sm:self-auto"
        >
          <button
            type="button"
            :aria-pressed="viewMode === 'daily'"
            @click="viewMode = 'daily'"
            :class="[
              'min-h-[36px] px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors wala-focus whitespace-nowrap',
              viewMode === 'daily'
                ? 'bg-wala-ink text-white font-semibold'
                : 'text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted/60 font-medium',
            ]"
          >
            <Calendar class="w-4 h-4 shrink-0" stroke-width="1.8" />
            <span>Por Día</span>
          </button>
          <button
            type="button"
            :aria-pressed="viewMode === 'table'"
            @click="viewMode = 'table'"
            :class="[
              'min-h-[36px] px-3 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors wala-focus whitespace-nowrap',
              viewMode === 'table'
                ? 'bg-wala-ink text-white font-semibold'
                : 'text-wala-ink-secondary hover:text-wala-ink hover:bg-wala-muted/60 font-medium',
            ]"
          >
            <List class="w-4 h-4 shrink-0" stroke-width="1.8" />
            <span>Tabla</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Estado de Carga -->
    <div
      v-if="isLoading"
      class="bg-wala-surface border border-wala-divider rounded-xl px-4 sm:px-5"
    >
      <AppSkeleton variant="rows" :rows="6" />
    </div>

    <!-- Vista A: Por Día (Libro Diario Agrupado) -->
    <template v-else-if="filteredTransactions.length > 0 && viewMode === 'daily'">
      <div class="space-y-4">
        <section
          v-for="day in paginatedDailyGroups"
          :key="day.dateKey"
          class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
        >
          <!-- Cabecera del día -->
          <button
            type="button"
            @click="toggleDayCollapse(day.dateKey)"
            :aria-expanded="!collapsedDays[day.dateKey]"
            class="w-full bg-wala-paper border-b border-wala-divider px-4 sm:px-5 py-3 min-h-[44px] flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer hover:bg-wala-quote/60 transition-colors wala-focus"
          >
            <div class="flex items-center gap-2 min-w-0 flex-wrap">
              <NavArrowDown
                :class="[
                  'w-4 h-4 text-wala-ink-secondary shrink-0 transition-transform duration-200',
                  collapsedDays[day.dateKey] ? '-rotate-90' : 'rotate-0',
                ]"
                stroke-width="1.8"
              />
              <span
                class="font-display text-sm sm:text-base font-bold text-wala-ink capitalize"
              >
                {{ day.formattedDate }}
              </span>
              <span
                v-if="day.relativeBadge"
                class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-wala-system-soft text-wala-system"
              >
                {{ day.relativeBadge }}
              </span>
              <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                {{ day.totalCount }} mov.
              </span>
            </div>

            <div class="flex items-center gap-2.5 flex-wrap">
              <template v-if="day.entriesTotal > 0 || day.exitsTotal > 0">
                <span
                  v-if="day.entriesTotal > 0"
                  class="font-mono text-xs font-semibold text-wala-in tabular-nums"
                >
                  +S/ {{ formatAmount(day.entriesTotal) }}
                </span>
                <span
                  v-if="day.exitsTotal > 0"
                  class="font-mono text-xs font-semibold text-wala-out tabular-nums"
                >
                  -S/ {{ formatAmount(day.exitsTotal) }}
                </span>
              </template>

              <span
                :class="[
                  'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
                  day.isClosed
                    ? 'bg-wala-muted text-wala-ink-secondary'
                    : 'bg-wala-surface border border-wala-divider text-wala-ink-muted',
                ]"
              >
                {{ day.isClosed ? "Cerrado" : "Sin cerrar" }}
              </span>
            </div>
          </button>

          <!-- Filas del día -->
          <div
            v-if="!collapsedDays[day.dateKey]"
            class="divide-y divide-wala-divider px-4 sm:px-5"
          >
            <component
              v-for="(record, index) in day.visibleRecords"
              :is="getRecordComponent(record.type)"
              :key="record.uuid || record.id || `${day.dateKey}-${index}`"
              :record="record"
              :flat="true"
            />
          </div>
        </section>
      </div>
    </template>

    <!-- Vista B: Tabla (Auditoría Rápida) -->
    <template v-else-if="filteredTransactions.length > 0 && viewMode === 'table'">
      <section
        aria-label="Tabla de movimientos"
        class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden overflow-x-auto"
      >
        <table class="w-full text-left border-collapse min-w-[720px]">
          <thead
            class="bg-wala-paper border-b border-wala-divider text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted"
          >
            <tr>
              <th scope="col" class="px-4 py-3">Fecha / Hora</th>
              <th scope="col" class="px-4 py-3">Tipo</th>
              <th scope="col" class="px-4 py-3">Detalle / Entidad</th>
              <th scope="col" class="px-4 py-3">Cuenta / Estado</th>
              <th scope="col" class="px-4 py-3 text-right">Monto</th>
              <th scope="col" class="px-4 py-3 text-center">Ver</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-wala-divider text-sm">
            <tr
              v-for="(record, index) in paginatedFlatRecords"
              :key="record.uuid || record.id || index"
              @click="goToRecordDetail(record)"
              class="hover:bg-wala-paper/70 transition-colors cursor-pointer"
            >
              <td
                class="px-4 py-3 font-mono text-xs text-wala-ink-muted whitespace-nowrap tabular-nums"
              >
                {{ formatTableDateTime(record.createdAt) }}
              </td>
              <td class="px-4 py-3 whitespace-nowrap">
                <span
                  :class="[
                    'inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold',
                    getTableTypeBadge(record).className,
                  ]"
                >
                  {{ getTableTypeBadge(record).label }}
                </span>
              </td>
              <td class="px-4 py-3 max-w-xs">
                <div class="font-medium text-wala-ink truncate">
                  {{ getTableDetailTitle(record) }}
                </div>
                <div
                  v-if="getTableDetailSubtitle(record)"
                  class="text-xs text-wala-ink-muted truncate"
                >
                  {{ getTableDetailSubtitle(record) }}
                </div>
              </td>
              <td class="px-4 py-3 whitespace-nowrap">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-medium text-wala-ink-secondary">
                    {{ getTableAccountLabel(record) }}
                  </span>
                  <span
                    v-if="getTableStatusBadge(record)"
                    :class="[
                      'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                      getTableStatusBadge(record).className,
                    ]"
                  >
                    {{ getTableStatusBadge(record).label }}
                  </span>
                </div>
              </td>
              <td
                :class="[
                  'px-4 py-3 text-right font-display font-bold tabular-nums whitespace-nowrap',
                  getTableAmountDisplay(record).className,
                ]"
              >
                {{ getTableAmountDisplay(record).text }}
              </td>
              <td class="px-4 py-3 text-center whitespace-nowrap" @click.stop>
                <router-link
                  :to="{
                    name: 'DetailsRecords',
                    params: { registerId: record.uuid },
                  }"
                  class="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-wala-ink-muted hover:text-wala-ink rounded-lg transition-colors wala-focus"
                  title="Ver detalles"
                  aria-label="Ver detalles del movimiento"
                >
                  <InfoCircle class="w-4 h-4" stroke-width="1.8" />
                </router-link>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <!-- Estado vacío -->
    <section
      v-else
      class="bg-wala-surface border border-wala-divider rounded-xl p-10 text-center space-y-3"
    >
      <div class="doodle-multiply flex justify-center" aria-hidden="true">
        <svg width="112" height="90" viewBox="0 0 220 180" fill="none">
          <rect width="220" height="180" fill="#FFFFFF" />
          <path
            d="M 48 24 Q 110 20 172 24 L 168 152 Q 110 156 44 152 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <path
            d="M 68 58 Q 110 54 150 58"
            stroke="#D6CFC4"
            stroke-width="5"
            stroke-linecap="round"
          />
          <path
            d="M 68 86 Q 110 84 142 86"
            stroke="#D6CFC4"
            stroke-width="5"
            stroke-linecap="round"
          />
          <path
            d="M 68 114 Q 98 112 126 114"
            stroke="#D6CFC4"
            stroke-width="5"
            stroke-linecap="round"
          />
        </svg>
      </div>
      <h2 class="font-display text-base sm:text-lg font-bold text-wala-ink">
        {{
          hasActiveFilters
            ? "No hay movimientos con estos filtros"
            : "No hay registros en este período"
        }}
      </h2>
      <p class="text-xs sm:text-sm text-wala-ink-muted max-w-sm mx-auto">
        {{
          hasActiveFilters
            ? "Prueba ajustando el tipo, la cuenta o el texto buscado."
            : "Cuando registres ventas, gastos, cobros o cierres aparecerán aquí."
        }}
      </p>
      <div v-if="hasActiveFilters" class="pt-1">
        <button
          type="button"
          @click="clearAllFilters"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-sm font-semibold text-wala-ink transition-colors wala-focus"
        >
          Limpiar filtros
        </button>
      </div>
    </section>

    <!-- Paginación visual en cliente -->
    <div
      v-if="!isLoading && hasMoreRecords"
      class="flex justify-center pt-1"
    >
      <button
        type="button"
        @click="loadMoreRecords"
        class="min-h-[44px] px-5 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-sm font-semibold text-wala-ink transition-colors wala-focus tabular-nums"
      >
        Cargar más registros (quedan {{ remainingRecordsCount }})
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  NavArrowLeft,
  NavArrowDown,
  Download,
  Plus,
  Search,
  Calendar,
  List,
  InfoCircle,
  Xmark,
  WarningTriangle,
} from "@iconoir/vue";
import { useTransaccion } from "@/composables/useTransaction";
import { useToast } from "@/composables/useToast";
import { ensureBusinessId } from "@/composables/useBusinessUtils";
import {
  calculatePaymentStatus,
  getInitialPaymentAmount,
} from "@/utils/paymentCalculator";
import { getTimestampMillis, toDateFromTimestamp } from "@/utils/dateHelpers";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import CardClosure from "@/components/HistorialRecords/CardClosure.vue";
import CardOpening from "@/components/HistorialRecords/CardOpening.vue";
import CardTransfer from "@/components/HistorialRecords/CardTransfer.vue";
import CardStandard from "@/components/HistorialRecords/CardStandard.vue";

const PAGE_SIZE = 40;

const route = useRoute();
const router = useRouter();
const { getTransactionsRange, getAllTransactions } = useTransaccion();
const {
  info: toastInfo,
  success: toastSuccess,
  warning: toastWarning,
  error: toastError,
} = useToast();

const currentBusinessId = computed(
  () => route.params.businessId || ensureBusinessId(),
);

// Estado local aislado del transactionStore
const rawTransactions = ref([]);
const isLoading = ref(false);
const isExporting = ref(false);
const selectedPeriod = ref("7days");
const loadedAllHistory = ref(false);
const appliedCustomBounds = ref({ start: "", end: "" });
const typeFilter = ref("all");
const accountFilter = ref("all");
const searchQuery = ref("");
const viewMode = ref("daily");
const visibleLimit = ref(PAGE_SIZE);
const collapsedDays = ref({});

// Helpers locales de fecha (evitan desplazamiento UTC)
function getLocalDateKey(dateInput) {
  const d =
    dateInput instanceof Date
      ? dateInput
      : toDateFromTimestamp(dateInput) || new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseLocalDateKey(dateKey) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const todayKey = getLocalDateKey(new Date());
const sevenDaysAgo = new Date();
sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
const customStartDate = ref(getLocalDateKey(sevenDaysAgo));
const customEndDate = ref(todayKey);

const periodOptions = [
  { value: "today", label: "Hoy" },
  { value: "7days", label: "7 días" },
  { value: "30days", label: "30 días" },
  { value: "90days", label: "90 días" },
  { value: "custom", label: "Personalizado" },
];

const customRangeDaysCount = computed(() => {
  if (!customStartDate.value || !customEndDate.value) return 0;
  const start = parseLocalDateKey(customStartDate.value);
  const end = parseLocalDateKey(customEndDate.value);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return Math.max(diff, 0);
});

const activeRangeLabel = computed(() => {
  if (loadedAllHistory.value) return "Todo el historial";
  switch (selectedPeriod.value) {
    case "today":
      return "Hoy";
    case "7days":
      return "Últimos 7 días";
    case "30days":
      return "Últimos 30 días";
    case "90days":
      return "Últimos 90 días";
    case "custom":
      return `${formatShortDateKey(customStartDate.value)} – ${formatShortDateKey(customEndDate.value)}`;
    default:
      return "Últimos 7 días";
  }
});

function formatShortDateKey(dateKey) {
  if (!dateKey) return "-";
  return parseLocalDateKey(dateKey).toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getDateRangeForPeriod(period) {
  const now = new Date();
  const end = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );

  if (period === "today") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { start, end };
  }
  if (period === "7days") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 6,
    );
    return { start, end };
  }
  if (period === "30days") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 29,
    );
    return { start, end };
  }
  if (period === "90days") {
    const start = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 89,
    );
    return { start, end };
  }

  const start = customStartDate.value
    ? parseLocalDateKey(customStartDate.value)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
  const customEnd = customEndDate.value
    ? parseLocalDateKey(customEndDate.value)
    : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  customEnd.setHours(23, 59, 59, 999);
  return { start, end: customEnd };
}

async function fetchTransactionsForPeriod(period = selectedPeriod.value) {
  isLoading.value = true;
  loadedAllHistory.value = false;
  visibleLimit.value = PAGE_SIZE;

  try {
    const { start, end } = getDateRangeForPeriod(period);
    if (period === "custom") {
      appliedCustomBounds.value = {
        start: getLocalDateKey(start),
        end: getLocalDateKey(end),
      };
    }
    const rows = await getTransactionsRange(start, end);
    rawTransactions.value = Array.isArray(rows) ? rows : [];
  } catch (err) {
    console.error("Error cargando historial por rango:", err);
    toastError("No se pudieron cargar los movimientos del período.");
    rawTransactions.value = [];
  } finally {
    isLoading.value = false;
  }
}

async function loadAllHistory() {
  isLoading.value = true;
  loadedAllHistory.value = true;
  visibleLimit.value = PAGE_SIZE;
  try {
    const rows = await getAllTransactions();
    rawTransactions.value = Array.isArray(rows) ? rows : [];
  } catch (err) {
    console.error("Error cargando todo el historial:", err);
    toastError("No se pudo cargar todo el historial.");
  } finally {
    isLoading.value = false;
  }
}

function selectPeriod(period) {
  selectedPeriod.value = period;
  if (period !== "custom") {
    fetchTransactionsForPeriod(period);
  }
}

function applyCustomRange() {
  if (!customStartDate.value || !customEndDate.value) {
    toastInfo("Selecciona ambas fechas para filtrar.");
    return;
  }
  if (customStartDate.value > customEndDate.value) {
    toastInfo("La fecha inicial no puede ser mayor a la fecha final.");
    return;
  }
  fetchTransactionsForPeriod("custom");
}

function escapeCsvCell(value, { numeric = false } = {}) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (numeric) return str;
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function getExportCategoryOrChannel(record) {
  if (record.type === "income" && record.salesChannel) {
    const channels = {
      LOCAL: "En Local",
      DELIVERY: "Delivery",
      TAKEAWAY: "Para Llevar",
    };
    return channels[record.salesChannel] || record.salesChannel;
  }
  if (record.type === "expense" && record.category) {
    if (record.subcategory === "owner_salary") return "Salario del dueño";
    if (record.subcategory === "family_salary") return "Salarios familiares";
    if (
      record.category === "owner_draw" ||
      record.subcategory === "personal_withdrawal"
    ) {
      return "Retiro personal";
    }
    const categories = {
      materials: "Materiales",
      labor: "Salarios del equipo",
      overhead: "Gastos indirectos",
      owner_draw: "Retiro personal",
    };
    return categories[record.category] || record.category;
  }
  return "";
}

function getExportItemsSummary(record) {
  if (Array.isArray(record.items) && record.items.length > 0) {
    return record.items
      .map((i) => `${i.quantity ?? 1}x ${i.description || i.name || "Ítem"}`)
      .join("; ");
  }
  if (Array.isArray(record.materialItems) && record.materialItems.length > 0) {
    return record.materialItems
      .map((i) => `${i.quantity ?? 1}x ${i.description || i.name || "Insumo"}`)
      .join("; ");
  }
  return getTableDetailSubtitle(record);
}

function getExportFilename() {
  if (loadedAllHistory.value) {
    return `wala-historial-completo-${todayKey}.csv`;
  }
  const { start, end } = getDateRangeForPeriod(selectedPeriod.value);
  const startKey = getLocalDateKey(start);
  const endKey = getLocalDateKey(end);
  if (startKey === endKey) {
    return `wala-historial-${startKey}.csv`;
  }
  return `wala-historial-${startKey}_a_${endKey}.csv`;
}

async function handleExport() {
  if (isLoading.value || isExporting.value) return;

  isExporting.value = true;
  try {
    // Si el usuario editó las fechas en "Personalizado" sin pulsar Aplicar, sincronizar antes de exportar
    if (selectedPeriod.value === "custom" && !loadedAllHistory.value) {
      if (!customStartDate.value || !customEndDate.value) {
        toastWarning("Selecciona ambas fechas para exportar.");
        return;
      }
      if (customStartDate.value > customEndDate.value) {
        toastWarning("La fecha inicial no puede ser mayor a la fecha final.");
        return;
      }
      if (
        appliedCustomBounds.value.start !== customStartDate.value ||
        appliedCustomBounds.value.end !== customEndDate.value
      ) {
        await fetchTransactionsForPeriod("custom");
      }
    }

    const records = filteredTransactions.value;
    if (!records.length) {
      toastWarning("No hay registros para exportar en el período seleccionado.");
      return;
    }

    const headers = [
      "Fecha",
      "Hora",
      "Tipo",
      "Detalle / Entidad",
      "Productos / Insumos",
      "Canal / Categoría",
      "Cuenta / Medio",
      "Estado",
      "Entrada (S/)",
      "Salida (S/)",
      "Monto Total (S/)",
      "Saldo Pendiente (S/)",
      "Notas",
      "ID",
    ];

    const rows = records.map((record) => {
      const d = toDateFromTimestamp(record.createdAt);
      const fecha = d ? getLocalDateKey(d) : "";
      const hora = d
        ? d.toLocaleTimeString("es-PE", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : "";
      const tipo = getTableTypeBadge(record).label;
      const detalle = getTableDetailTitle(record);
      const productos = getExportItemsSummary(record);
      const canalOCategoria = getExportCategoryOrChannel(record);
      const cuenta = getTableAccountLabel(record);
      const statusBadge = getTableStatusBadge(record);
      const estado =
        statusBadge?.label ||
        (record.type === "income" || record.type === "expense"
          ? "Completado"
          : "");

      const entryAmt =
        record.type === "income" || isClientCobro(record)
          ? getEntryMoney(record)
          : null;
      const exitAmt =
        record.type === "expense" ||
        isSupplierPago(record) ||
        record.type === "refund"
          ? getExitMoney(record)
          : null;

      let totalOp = "";
      if (record.type === "income" || record.type === "expense") {
        totalOp = Number(record.total || record.amount || 0).toFixed(2);
      } else if (record.type === "opening" || record.type === "closure") {
        totalOp = (
          Number(record.realCashBalance || 0) +
          Number(record.realBankBalance || 0)
        ).toFixed(2);
      } else {
        totalOp = Number(record.amount || 0).toFixed(2);
      }

      const saldoPendiente =
        (record.type === "income" || record.type === "expense") &&
        Number(record.balance || 0) > 0 &&
        record.status !== "refunded" &&
        record.paymentStatus !== "refunded"
          ? Number(record.balance).toFixed(2)
          : "";

      const notas = record.notes || record.reason || "";
      const id = record.uuid || record.id || "";

      return [
        escapeCsvCell(fecha),
        escapeCsvCell(hora),
        escapeCsvCell(tipo),
        escapeCsvCell(detalle),
        escapeCsvCell(productos),
        escapeCsvCell(canalOCategoria),
        escapeCsvCell(cuenta),
        escapeCsvCell(estado),
        escapeCsvCell(entryAmt !== null ? entryAmt.toFixed(2) : "", {
          numeric: true,
        }),
        escapeCsvCell(exitAmt !== null ? exitAmt.toFixed(2) : "", {
          numeric: true,
        }),
        escapeCsvCell(totalOp, { numeric: true }),
        escapeCsvCell(saldoPendiente, { numeric: true }),
        escapeCsvCell(notas),
        escapeCsvCell(id),
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", getExportFilename());
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    toastSuccess(
      `Historial exportado (${records.length} ${records.length === 1 ? "registro" : "registros"})`,
    );
  } catch (err) {
    console.error("Error exportando historial:", err);
    toastError("No se pudo exportar el historial.");
  } finally {
    isExporting.value = false;
  }
}

// Normalización base (excluye ajustes internos, calcula paymentStatus simétrico para income/expense)
const normalizedTransactions = computed(() => {
  return (rawTransactions.value || [])
    .filter((tx) => tx && tx.category !== "adjustment")
    .map((tx) => {
      if (tx.type === "income" || tx.type === "expense") {
        return {
          ...tx,
          ...calculatePaymentStatus(tx),
        };
      }
      return tx;
    });
});

// Días que tienen al menos un cierre registrado (sobre todo el rango cargado)
const closedDayKeys = computed(() => {
  const set = new Set();
  for (const tx of normalizedTransactions.value) {
    if (tx.type === "closure") {
      set.add(getLocalDateKey(tx.createdAt));
    }
  }
  return set;
});

function isCreditOrPending(tx) {
  if (tx.type !== "income" && tx.type !== "expense") return false;
  if (tx.status === "refunded" || tx.paymentStatus === "refunded") return false;
  if (tx.paymentStatus === "pending" || tx.paymentStatus === "partial") {
    return true;
  }
  if (typeof tx.balance === "number" && tx.balance > 0) return true;
  const initial = getInitialPaymentAmount(tx);
  return (
    initial === 0 &&
    (Boolean(tx.acopioId) ||
      (Array.isArray(tx.payments) && tx.payments.length > 0))
  );
}

function isFullCreditWithoutInitial(tx) {
  if (tx.type !== "income" && tx.type !== "expense") return false;
  return getInitialPaymentAmount(tx) === 0 && isCreditOrPending(tx);
}

function matchesAccountFilter(tx, filter) {
  if (filter === "all") return true;

  if (filter === "credit") {
    return isCreditOrPending(tx);
  }

  const isBankAccount = (acc) =>
    acc === "bank" || acc === "yape" || acc === "plin";

  if (filter === "cash") {
    if (tx.type === "opening" || tx.type === "closure") return false;
    if (tx.type === "transfer") {
      return tx.fromAccount === "cash" || tx.toAccount === "cash";
    }
    if (tx.type === "refund") {
      return tx.account === "cash" || Number(tx.cashOut || 0) > 0;
    }
    if (tx.type === "payment") {
      return tx.account === "cash";
    }
    if (isFullCreditWithoutInitial(tx)) return false;
    if (Array.isArray(tx.payments) && tx.payments.length > 0) {
      return tx.payments.some((p) => (p.account || p.method) === "cash");
    }
    return tx.account === "cash";
  }

  if (filter === "bank") {
    if (tx.type === "opening" || tx.type === "closure") return false;
    if (tx.type === "transfer") {
      return isBankAccount(tx.fromAccount) || isBankAccount(tx.toAccount);
    }
    if (tx.type === "refund") {
      return isBankAccount(tx.account) || Number(tx.bankOut || 0) > 0;
    }
    if (tx.type === "payment") {
      return isBankAccount(tx.account);
    }
    if (isFullCreditWithoutInitial(tx)) return false;
    if (Array.isArray(tx.payments) && tx.payments.length > 0) {
      return tx.payments.some((p) => isBankAccount(p.account || p.method));
    }
    return isBankAccount(tx.account);
  }

  return true;
}

function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesSearchQuery(tx, normalizedQuery) {
  if (!normalizedQuery) return true;

  const haystack = [
    tx.description,
    tx.clientName,
    tx.supplierName,
    tx.notes,
    tx.reason,
    tx.relatedTransactionNumber,
    ...(Array.isArray(tx.items)
      ? tx.items.map((item) => `${item.description || ""} ${item.name || ""}`)
      : []),
    ...(Array.isArray(tx.materialItems)
      ? tx.materialItems.map(
          (item) => `${item.description || ""} ${item.name || ""}`,
        )
      : []),
  ]
    .filter(Boolean)
    .map(normalizeSearchText)
    .join(" ");

  return haystack.includes(normalizedQuery);
}

// Registros tras filtro de cuenta + búsqueda (para conteo de pills por tipo)
const accountAndSearchFiltered = computed(() => {
  const q = normalizeSearchText(searchQuery.value);
  return normalizedTransactions.value.filter(
    (tx) =>
      matchesAccountFilter(tx, accountFilter.value) && matchesSearchQuery(tx, q),
  );
});

const typeCounts = computed(() => {
  const counts = {
    all: 0,
    income: 0,
    expense: 0,
    payment: 0,
    transfer: 0,
    caja: 0,
    refund: 0,
  };

  for (const tx of accountAndSearchFiltered.value) {
    counts.all += 1;
    if (tx.type === "income") counts.income += 1;
    else if (tx.type === "expense") counts.expense += 1;
    else if (tx.type === "payment") counts.payment += 1;
    else if (tx.type === "transfer") counts.transfer += 1;
    else if (tx.type === "opening" || tx.type === "closure") counts.caja += 1;
    else if (tx.type === "refund") counts.refund += 1;
  }

  return counts;
});

const typePills = computed(() => {
  const c = typeCounts.value;
  const pills = [
    { value: "all", label: `Todos (${c.all})` },
    { value: "income", label: `Ventas (${c.income})` },
    { value: "expense", label: `Salidas (${c.expense})` },
    { value: "payment", label: `Cobros y Pagos (${c.payment})` },
    { value: "transfer", label: `Transferencias (${c.transfer})` },
    { value: "caja", label: `Caja (Apert./Cierre) (${c.caja})` },
  ];
  if (c.refund > 0) {
    pills.push({ value: "refund", label: `Devoluciones (${c.refund})` });
  }
  return pills;
});

function isClientCobro(tx) {
  return tx.type === "payment" && Boolean(tx.clientId || tx.clientName);
}

function isSupplierPago(tx) {
  return (
    tx.type === "payment" &&
    !tx.clientId &&
    !tx.clientName &&
    Boolean(tx.supplierId || tx.supplierName)
  );
}

function matchesTypeFilter(tx, filter) {
  switch (filter) {
    case "all":
      return true;
    case "income":
      return tx.type === "income";
    case "expense":
      return tx.type === "expense";
    case "payment":
      return tx.type === "payment";
    case "transfer":
      return tx.type === "transfer";
    case "caja":
      return tx.type === "opening" || tx.type === "closure";
    case "refund":
      return tx.type === "refund";
    case "entries":
      return tx.type === "income" || isClientCobro(tx);
    case "exits":
      return (
        tx.type === "expense" || isSupplierPago(tx) || tx.type === "refund"
      );
    default:
      return true;
  }
}

// Ordenamiento cronológico agrupado por día local: closures -> middle -> openings
const dailyGroups = computed(() => {
  const filtered = accountAndSearchFiltered.value.filter((tx) =>
    matchesTypeFilter(tx, typeFilter.value),
  );

  const grouped = filtered.reduce((acc, tx) => {
    const key = getLocalDateKey(tx.createdAt);
    if (!acc[key]) acc[key] = [];
    acc[key].push(tx);
    return acc;
  }, {});

  const sortedDayKeys = Object.keys(grouped).sort(
    (a, b) => parseLocalDateKey(b).getTime() - parseLocalDateKey(a).getTime(),
  );

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  return sortedDayKeys.map((dateKey) => {
    const dayTransactions = grouped[dateKey];

    const closures = dayTransactions
      .filter((tx) => tx.type === "closure")
      .sort(
        (a, b) =>
          getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt),
      );

    const openings = dayTransactions
      .filter((tx) => tx.type === "opening")
      .sort(
        (a, b) =>
          getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt),
      );

    const middle = dayTransactions
      .filter((tx) => tx.type !== "closure" && tx.type !== "opening")
      .sort(
        (a, b) =>
          getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt),
      );

    const orderedRecords = [...closures, ...middle, ...openings];

    let entriesTotal = 0;
    let exitsTotal = 0;
    for (const tx of orderedRecords) {
      entriesTotal += getEntryMoney(tx);
      exitsTotal += getExitMoney(tx);
    }

    const parsedDate = parseLocalDateKey(dateKey);
    const formattedDate = parsedDate.toLocaleDateString("es-PE", {
      weekday: "long",
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    let relativeBadge = null;
    if (dateKey === todayKey) relativeBadge = "Hoy";
    else if (dateKey === yesterdayKey) relativeBadge = "Ayer";

    return {
      dateKey,
      formattedDate,
      relativeBadge,
      records: orderedRecords,
      totalCount: orderedRecords.length,
      entriesTotal,
      exitsTotal,
      isClosed: closedDayKeys.value.has(dateKey),
    };
  });
});

// Lista plana ordenada igual que los grupos diarios (para Tabla, KPIs y paginación)
const filteredTransactions = computed(() =>
  dailyGroups.value.flatMap((day) => day.records),
);

const groupedDaysCount = computed(() => dailyGroups.value.length);

// Cálculo de montos efectivos de entrada/salida (consistente con CardStandard)
function getEntryMoney(tx) {
  if (tx.type === "income") {
    if (
      tx.payments &&
      tx.payments.length > 0 &&
      (getInitialPaymentAmount(tx) < (tx.total || tx.amount || 0) ||
        tx.paymentStatus === "pending" ||
        tx.paymentStatus === "partial" ||
        tx.payments.length > 1)
    ) {
      return getInitialPaymentAmount(tx);
    }
    if (tx.isSubjectToDetraction) {
      return tx.netAmount ?? (tx.amount || 0) - (tx.detractionAmount || 0);
    }
    return getInitialPaymentAmount(tx);
  }
  if (isClientCobro(tx)) {
    return Number(tx.amount || 0);
  }
  return 0;
}

function getRefundOutAmount(tx) {
  if (!tx || tx.type !== "refund") return 0;
  const hasSplit =
    tx.cashOut !== undefined ||
    tx.bankOut !== undefined ||
    tx.detractionOut !== undefined;
  if (hasSplit) {
    return (
      Number(tx.cashOut || 0) +
      Number(tx.bankOut || 0) +
      Number(tx.detractionOut || 0)
    );
  }
  return Number(tx.amount || 0);
}

function getExitMoney(tx) {
  if (tx.type === "expense") {
    return getInitialPaymentAmount(tx);
  }
  if (isSupplierPago(tx)) {
    return Number(tx.amount || 0);
  }
  if (tx.type === "refund") {
    return getRefundOutAmount(tx);
  }
  return 0;
}

const kpiSummary = computed(() => {
  let entriesTotal = 0;
  let entriesCount = 0;
  let exitsTotal = 0;
  let exitsCount = 0;

  for (const tx of filteredTransactions.value) {
    if (tx.type === "income" || isClientCobro(tx)) {
      entriesTotal += getEntryMoney(tx);
      entriesCount += 1;
    } else if (
      tx.type === "expense" ||
      isSupplierPago(tx) ||
      tx.type === "refund"
    ) {
      exitsTotal += getExitMoney(tx);
      exitsCount += 1;
    }
  }

  return {
    entriesTotal,
    entriesCount,
    exitsTotal,
    exitsCount,
    netFlow: entriesTotal - exitsTotal,
  };
});

// Paginación visual en cliente
const paginatedFlatRecords = computed(() =>
  filteredTransactions.value.slice(0, visibleLimit.value),
);

const paginatedDailyGroups = computed(() => {
  const result = [];
  let remaining = visibleLimit.value;

  for (const day of dailyGroups.value) {
    if (remaining <= 0) break;
    const slice = day.records.slice(0, remaining);
    result.push({
      ...day,
      visibleRecords: slice,
    });
    remaining -= slice.length;
  }

  return result;
});

const remainingRecordsCount = computed(() =>
  Math.max(filteredTransactions.value.length - visibleLimit.value, 0),
);

const hasMoreRecords = computed(() => remainingRecordsCount.value > 0);

function loadMoreRecords() {
  visibleLimit.value += PAGE_SIZE;
}

const hasActiveFilters = computed(
  () =>
    typeFilter.value !== "all" ||
    accountFilter.value !== "all" ||
    searchQuery.value.trim() !== "",
);

function toggleKpiFilter(target) {
  typeFilter.value = typeFilter.value === target ? "all" : target;
}

function resetTypeFilter() {
  typeFilter.value = "all";
}

function clearAllFilters() {
  typeFilter.value = "all";
  accountFilter.value = "all";
  searchQuery.value = "";
}

function toggleDayCollapse(dateKey) {
  collapsedDays.value = {
    ...collapsedDays.value,
    [dateKey]: !collapsedDays.value[dateKey],
  };
}

function getRecordComponent(type) {
  switch (type) {
    case "closure":
      return CardClosure;
    case "opening":
      return CardOpening;
    case "transfer":
      return CardTransfer;
    default:
      return CardStandard;
  }
}

function formatAmount(amount) {
  if (typeof amount !== "number" || Number.isNaN(amount)) return "0.00";
  return amount.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Helpers exclusivos para vista Tabla
function formatTableDateTime(createdAt) {
  const d = toDateFromTimestamp(createdAt);
  if (!d) return "-";
  return d.toLocaleString("es-PE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function getTableTypeBadge(record) {
  if (record.type === "income") {
    return { label: "Venta", className: "bg-wala-in-soft text-wala-in" };
  }
  if (record.type === "expense") {
    return { label: "Salida", className: "bg-wala-out-soft text-wala-out" };
  }
  if (isClientCobro(record)) {
    return { label: "Cobro", className: "bg-wala-in-soft text-wala-in" };
  }
  if (record.type === "payment") {
    return { label: "Pago", className: "bg-wala-out-soft text-wala-out" };
  }
  if (record.type === "refund") {
    return { label: "Devolución", className: "bg-wala-out-soft text-wala-out" };
  }
  if (record.type === "transfer") {
    return {
      label: "Transferencia",
      className: "bg-wala-system-soft text-wala-system",
    };
  }
  if (record.type === "closure") {
    return { label: "Cierre", className: "bg-wala-muted text-wala-ink" };
  }
  if (record.type === "opening") {
    return {
      label: "Apertura",
      className: "bg-wala-muted text-wala-ink-secondary",
    };
  }
  return { label: record.type || "Registro", className: "bg-wala-muted text-wala-ink" };
}

function getTableDetailTitle(record) {
  if (record.type === "transfer") {
    const from = record.fromAccount === "cash" ? "Efectivo" : "Yape / Plin";
    const to = record.toAccount === "cash" ? "Efectivo" : "Yape / Plin";
    return `${from} → ${to}`;
  }
  if (record.type === "opening") {
    return `Apertura · Efectivo S/ ${formatAmount(record.realCashBalance || 0)} · Digital S/ ${formatAmount(record.realBankBalance || 0)}`;
  }
  if (record.type === "closure") {
    return `Cierre · Efectivo S/ ${formatAmount(record.realCashBalance || 0)} · Digital S/ ${formatAmount(record.realBankBalance || 0)}`;
  }
  if (record.type === "refund") {
    return record.clientName
      ? `Anula Venta #${record.relatedTransactionNumber || (record.relatedTransactionId || "").slice(0, 8)} · ${record.clientName}`
      : `Anula Venta #${record.relatedTransactionNumber || (record.relatedTransactionId || "").slice(0, 8)}`;
  }
  if (isClientCobro(record)) {
    return record.clientName || "Cliente";
  }
  if (record.type === "payment") {
    return record.supplierName || "Proveedor";
  }
  if (record.description) return record.description;
  if (record.type === "income") {
    if (record.clientId && record.clientId !== "anonymous-client" && record.clientName) {
      return record.clientName;
    }
    const firstItem = record.items?.[0];
    if (firstItem) return firstItem.description || firstItem.name || "Venta registrada";
    return "Venta registrada";
  }
  if (record.type === "expense") {
    if (record.supplierName) return record.supplierName;
    const firstMat = record.materialItems?.[0];
    if (firstMat) return firstMat.description || firstMat.name || "Compra de insumos";
    return "Gasto registrado";
  }
  return "Movimiento";
}

function getTableDetailSubtitle(record) {
  const parts = [];
  if (record.type === "income") {
    if (record.clientId && record.clientId !== "anonymous-client" && record.clientName && record.description) {
      parts.push(record.clientName);
    }
    const count = record.items?.length || 0;
    if (count > 0) parts.push(`${count} prod.`);
    if (record.salesChannel) {
      const ch = { LOCAL: "En Local", DELIVERY: "Delivery", TAKEAWAY: "Para Llevar" };
      if (ch[record.salesChannel]) parts.push(ch[record.salesChannel]);
    }
  } else if (record.type === "expense") {
    if (record.supplierName && record.description) parts.push(record.supplierName);
    const count = record.materialItems?.length || 0;
    if (count > 0) parts.push(`${count} ins.`);
  } else if (record.type === "payment") {
    const refId = (record.relatedTransactionId || "").slice(0, 8);
    if (refId) parts.push(`${isClientCobro(record) ? "Venta" : "Compra"} #${refId}`);
  } else if (record.type === "refund" && record.reason) {
    parts.push(record.reason);
  } else if (record.type === "transfer" && (record.description || record.notes)) {
    parts.push(record.description || record.notes);
  }
  return parts.join(" · ");
}

function getTableAccountLabel(record) {
  if (record.type === "opening" || record.type === "closure") return "Caja";
  if (record.type === "transfer") return "Entre cuentas";
  if (isFullCreditWithoutInitial(record)) {
    return record.type === "income" ? "Por cobrar" : "Por pagar";
  }
  if (record.type === "refund") {
    if ((record.cashOut || 0) > 0 && (record.bankOut || 0) > 0) return "Mixto";
    if ((record.cashOut || 0) > 0) return "Efectivo";
    if ((record.bankOut || 0) > 0) return "Yape / Plin";
  }
  return record.account === "cash" ? "Efectivo" : "Yape / Plin";
}

function getTableStatusBadge(record) {
  if (record.type === "income" && (record.status === "refunded" || record.paymentStatus === "refunded")) {
    return { label: "Devuelta", className: "bg-wala-out-soft text-wala-out" };
  }
  if ((record.type === "income" || record.type === "expense") && record.paymentStatus === "partial") {
    return { label: "Parcial", className: "bg-wala-highlight text-wala-ink" };
  }
  if ((record.type === "income" || record.type === "expense") && record.paymentStatus === "pending") {
    return { label: "Pendiente", className: "bg-wala-out-soft text-wala-out" };
  }
  if (record.type === "closure") {
    const hasDiff =
      Math.abs(Number(record.cashDifference || 0)) > 0.01 ||
      Math.abs(Number(record.bankDifference || 0)) > 0.01;
    return hasDiff
      ? { label: "Con dif.", className: "bg-wala-highlight text-wala-ink" }
      : { label: "Cuadró", className: "bg-wala-in-soft text-wala-in" };
  }
  return null;
}

function getTableAmountDisplay(record) {
  if (record.type === "income" || isClientCobro(record)) {
    return {
      text: `+S/ ${formatAmount(getEntryMoney(record))}`,
      className: "text-wala-in",
    };
  }
  if (record.type === "expense" || isSupplierPago(record) || record.type === "refund") {
    return {
      text: `-S/ ${formatAmount(getExitMoney(record))}`,
      className: "text-wala-out",
    };
  }
  if (record.type === "transfer") {
    return {
      text: `S/ ${formatAmount(Number(record.amount || 0))}`,
      className: "text-wala-system",
    };
  }
  const total =
    Number(record.realCashBalance || 0) + Number(record.realBankBalance || 0);
  return {
    text: `S/ ${formatAmount(total)}`,
    className: "text-wala-ink",
  };
}

function goToRecordDetail(record) {
  if (!record?.uuid) return;
  router.push({
    name: "DetailsRecords",
    params: { registerId: record.uuid },
  });
}

// Resetear paginación al cambiar filtros locales
watch([typeFilter, accountFilter, searchQuery], () => {
  visibleLimit.value = PAGE_SIZE;
});

watch(
  () => route.params.businessId,
  (newId, oldId) => {
    if (newId && newId !== oldId) {
      fetchTransactionsForPeriod(selectedPeriod.value);
    }
  },
);

onMounted(() => {
  fetchTransactionsForPeriod("7days");
});
</script>
