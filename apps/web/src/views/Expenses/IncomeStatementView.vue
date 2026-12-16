<template>
  <IconoirProvider :icon-props="{ 'stroke-width': 1.8 }">
    <div class="max-w-7xl mx-auto space-y-5 pb-12">
      <!-- Cabecera Editorial y Filtro de Período -->
      <header class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div class="min-w-0">
          <router-link
            :to="{ name: 'BusinessDashboard', params: { businessId: route.params.businessId } }"
            class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
          >
            <NavArrowLeft class="w-4 h-4 shrink-0" />
            <span>Inicio</span>
          </router-link>
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
            Estado de Resultados
          </h1>
          <p class="text-xs sm:text-sm text-wala-ink-muted mt-1">
            Ingresos, costos y utilidad real del período
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <!-- Control Segmentado de Período -->
          <div
            role="group"
            aria-label="Seleccionar período de análisis"
            class="bg-wala-surface border border-wala-divider rounded-xl p-1 inline-flex flex-wrap gap-1 max-w-full"
          >
            <button
              v-for="range in rangeOptions"
              :key="range.value"
              type="button"
              :aria-pressed="selectedRangeOption === range.value"
              @click="selectRangeOption(range.value)"
              :class="[
                'rounded-lg px-3 min-h-[36px] text-xs transition-colors wala-focus whitespace-nowrap',
                selectedRangeOption === range.value
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
              ]"
            >
              {{ range.label }}
            </button>
          </div>

          <!-- Botón Proyección -->
          <button
            type="button"
            @click="openProjectionModal"
            class="min-h-[44px] px-4 rounded-xl border border-wala-system bg-wala-surface text-wala-system hover:bg-wala-system-soft text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
          >
            <StatsUpSquare class="w-4 h-4 shrink-0" />
            <span>{{ projection ? "Editar Proyección" : "Proyectar Período" }}</span>
          </button>
        </div>
      </header>

      <!-- Barra Compacta de Rango Personalizado -->
      <div
        v-if="selectedRangeOption === 'custom'"
        class="bg-wala-surface border border-wala-divider rounded-xl p-3.5 wala-slide flex flex-wrap items-end gap-3"
      >
        <div class="flex flex-col gap-1">
          <label
            for="pl-start-date"
            class="text-xs font-semibold text-wala-ink-muted"
          >
            Inicio
          </label>
          <input
            id="pl-start-date"
            type="date"
            v-model="customStartDate"
            class="px-3 py-2 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm font-medium text-wala-ink wala-focus"
          />
        </div>
        <span class="text-xs font-medium text-wala-ink-muted pb-2.5">al</span>
        <div class="flex flex-col gap-1">
          <label
            for="pl-end-date"
            class="text-xs font-semibold text-wala-ink-muted"
          >
            Fin
          </label>
          <input
            id="pl-end-date"
            type="date"
            v-model="customEndDate"
            class="px-3 py-2 border border-wala-divider bg-wala-paper rounded-xl text-base sm:text-sm font-medium text-wala-ink wala-focus"
          />
        </div>
      </div>

      <!-- Estado de Carga (AppSkeleton) -->
      <div v-if="isLoading" class="space-y-5">
        <AppSkeleton variant="card" />
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div class="lg:col-span-7 bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5">
            <AppSkeleton variant="rows" :rows="6" />
          </div>
          <div class="hidden lg:block lg:col-span-5 bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5 space-y-4">
            <AppSkeleton variant="card" />
            <AppSkeleton variant="rows" :rows="3" />
          </div>
        </div>
      </div>

      <template v-else>
        <template v-if="hasData">
          <!-- Banda KPI Ejecutiva Superior (Regla de 3 segundos · 1 sola tarjeta) -->
          <section
            aria-label="Resumen ejecutivo del estado de resultados"
            class="bg-wala-surface border border-wala-divider rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-wala-divider overflow-hidden"
          >
            <div class="p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                VENTAS TOTALES
              </span>
              <div class="min-w-0">
                <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-in tabular-nums break-words">
                  {{ formatCurrency(lines.sales_revenue) }}
                </p>
                <p class="text-xs text-wala-ink-muted mt-1">
                  Facturación neta del período
                </p>
              </div>
            </div>

            <div class="p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                {{ totals.grossProfit < 0 ? "PÉRDIDA BRUTA" : "UTILIDAD BRUTA" }}
              </span>
              <div class="min-w-0">
                <p
                  :class="[
                    'font-display text-2xl sm:text-3xl font-extrabold tabular-nums break-words',
                    totals.grossProfit >= 0 ? 'text-wala-ink' : 'text-wala-out',
                  ]"
                >
                  {{ formatCurrency(totals.grossProfit) }}
                </p>
                <p class="font-mono text-xs text-wala-ink-muted mt-1 tabular-nums">
                  Margen bruto: {{ formatMarginPct(totals.grossProfit) }}
                </p>
              </div>
            </div>

            <div class="p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                {{ totals.operatingProfit < 0 ? "PÉRDIDA OPERATIVA" : "UTILIDAD OPERATIVA" }}
              </span>
              <div class="min-w-0">
                <p
                  :class="[
                    'font-display text-2xl sm:text-3xl font-extrabold tabular-nums break-words',
                    totals.operatingProfit >= 0 ? 'text-wala-ink' : 'text-wala-out',
                  ]"
                >
                  {{ formatCurrency(totals.operatingProfit) }}
                </p>
                <p class="font-mono text-xs text-wala-ink-muted mt-1 tabular-nums">
                  Margen operativo: {{ formatMarginPct(totals.operatingProfit) }}
                </p>
              </div>
            </div>

            <div class="p-4 sm:p-5 flex flex-col justify-between gap-2 min-w-0">
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                {{ totals.netProfit < 0 ? "PÉRDIDA NETA" : "GANANCIA NETA" }}
              </span>
              <div class="min-w-0">
                <p
                  :class="[
                    'font-display text-2xl sm:text-3xl font-extrabold tabular-nums break-words',
                    totals.netProfit >= 0 ? 'text-wala-in' : 'text-wala-out',
                  ]"
                >
                  {{ formatCurrency(totals.netProfit) }}
                </p>
                <p class="font-mono text-xs text-wala-ink-muted mt-1 tabular-nums">
                  Margen neto: {{ formatMarginPct(totals.netProfit) }}
                </p>
              </div>
            </div>
          </section>

          <!-- Arquitectura Maestro–Detalle (2 columnas en Desktop) -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <!-- Columna Izquierda: Hoja Única del Estado de Resultados -->
            <section
              aria-label="Hoja del estado de resultados"
              class="lg:col-span-7 bg-wala-surface border border-wala-divider rounded-xl overflow-hidden divide-y divide-wala-divider"
            >
              <!-- Sub-cabecera de tabla -->
              <div class="px-4 sm:px-5 py-2.5 bg-wala-paper flex items-center justify-between text-xs font-display font-bold uppercase tracking-wider text-wala-ink-muted">
                <span>Concepto</span>
                <span>% Ventas / Monto</span>
              </div>

              <!-- Filas de líneas desplegables y subtotales -->
              <template v-for="row in statementRows" :key="row.key">
                <!-- Fila desplegable -->
                <button
                  v-if="row.kind === 'line'"
                  type="button"
                  @click="toggleLineDetails(row.key)"
                  :aria-expanded="activeLineDetails === row.key"
                  :class="[
                    'w-full px-4 sm:px-5 py-3.5 min-h-[44px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer wala-focus',
                    activeLineDetails === row.key
                      ? 'bg-wala-muted/70'
                      : 'hover:bg-wala-paper',
                  ]"
                >
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span
                        :class="[
                          'font-mono text-xs font-bold px-1.5 py-0.5 rounded-md shrink-0',
                          lineMetadata[row.key].isIncome
                            ? 'bg-wala-in-soft text-wala-in'
                            : 'bg-wala-out-soft text-wala-out',
                        ]"
                      >
                        {{ lineMetadata[row.key].sign }}
                      </span>
                      <span class="font-display text-sm sm:text-base font-bold text-wala-ink">
                        {{ lineMetadata[row.key].title }}
                      </span>
                      <span
                        v-if="lineMetadata[row.key].nonMonetary"
                        class="px-2 py-0.5 rounded-md bg-wala-muted text-wala-ink-secondary text-xs font-semibold"
                      >
                        No monetario
                      </span>
                      <span
                        v-if="row.key === 'cogs' && uncostedCount > 0"
                        class="inline-flex items-center h-5 px-2 rounded-md bg-wala-highlight text-wala-ink text-xs font-semibold tabular-nums"
                      >
                        Sin costo ({{ uncostedCount }})
                      </span>
                    </div>
                    <p class="text-xs text-wala-ink-muted line-clamp-1 mt-0.5">
                      {{ lineMetadata[row.key].shortHelp }}
                    </p>
                  </div>

                  <div class="flex items-center gap-3 shrink-0">
                    <span class="font-mono text-xs text-wala-ink-muted hidden sm:inline tabular-nums">
                      {{ formatSalesSharePct(row.amount) }}
                    </span>
                    <span
                      :class="[
                        'font-display text-sm sm:text-base font-extrabold tabular-nums',
                        lineMetadata[row.key].isIncome
                          ? 'text-wala-in'
                          : row.amount > 0
                            ? 'text-wala-out'
                            : 'text-wala-ink',
                      ]"
                    >
                      {{ formatCurrency(row.amount) }}
                    </span>
                    <NavArrowRight class="w-4 h-4 text-wala-ink-muted shrink-0" />
                  </div>
                </button>

                <!-- Fila de subtotal intermedio (no clicable) -->
                <div
                  v-else
                  class="px-4 sm:px-5 py-3.5 bg-wala-paper flex items-center justify-between gap-3"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="bg-wala-surface border border-wala-divider text-wala-ink font-mono text-xs font-bold px-1.5 py-0.5 rounded-md shrink-0">
                      (=)
                    </span>
                    <span class="font-display text-sm sm:text-base font-extrabold text-wala-ink">
                      {{ row.label }}
                    </span>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    <span class="font-mono text-xs text-wala-ink-muted hidden sm:inline tabular-nums">
                      {{ formatMarginPct(row.amount) }}
                    </span>
                    <span
                      :class="[
                        'font-display text-sm sm:text-base font-extrabold tabular-nums',
                        row.amount >= 0 ? 'text-wala-ink' : 'text-wala-out',
                      ]"
                    >
                      {{ formatCurrency(row.amount) }}
                    </span>
                  </div>
                </div>
              </template>

              <!-- Fila Final: Ganancia / Pérdida Neta -->
              <div
                :class="[
                  'px-4 sm:px-5 py-4 flex items-center justify-between gap-3',
                  totals.netProfit >= 0 ? 'bg-wala-in-soft/60' : 'bg-wala-out-soft/60',
                ]"
              >
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span
                      :class="[
                        'font-mono text-xs font-bold px-1.5 py-0.5 rounded-md text-white shrink-0',
                        totals.netProfit >= 0 ? 'bg-wala-in' : 'bg-wala-out',
                      ]"
                    >
                      (=)
                    </span>
                    <h2
                      :class="[
                        'font-display text-sm sm:text-base font-extrabold uppercase tracking-wide',
                        totals.netProfit >= 0 ? 'text-wala-in' : 'text-wala-out',
                      ]"
                    >
                      {{ totals.netProfit < 0 ? "PÉRDIDA NETA DEL PERÍODO" : "GANANCIA NETA" }}
                    </h2>
                  </div>
                  <p class="text-xs text-wala-ink-secondary mt-0.5">
                    {{
                      totals.netProfit < 0
                        ? "Los costos y gastos superaron los ingresos generados en este rango."
                        : "Resultado final libre de costos, gastos operativos, intereses e impuestos."
                    }}
                  </p>
                </div>

                <div class="flex items-center gap-3 shrink-0">
                  <span
                    :class="[
                      'font-mono text-xs hidden sm:inline tabular-nums',
                      totals.netProfit >= 0 ? 'text-wala-in' : 'text-wala-out',
                    ]"
                  >
                    {{ formatMarginPct(totals.netProfit) }}
                  </span>
                  <span
                    :class="[
                      'font-display text-xl sm:text-2xl font-extrabold tabular-nums',
                      totals.netProfit >= 0 ? 'text-wala-in' : 'text-wala-out',
                    ]"
                  >
                    {{ formatCurrency(totals.netProfit) }}
                  </span>
                </div>
              </div>
            </section>

            <!-- Columna Derecha en Desktop: Panel Dual (Diagnóstico <-> Inspector) -->
            <aside class="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
              <!-- Estado 1: Diagnóstico del Período -->
              <IncomeStatementDiagnostic
                v-if="!activeLineDetails"
                :current-period-key="currentPeriodKey"
                :uncosted-count="uncostedCount"
                :uncosted-units="uncostedUnits"
                :projection-comparison="projectionComparison"
                :owner-draws-summary="ownerDrawsSummary"
                :overdue-receivables-risk="overdueReceivablesRisk"
                :net-profit="totals.netProfit"
                :business-id="route.params.businessId"
                :format-currency="formatCurrency"
                :format-date="formatDate"
                @open-uncosted="showUncostedModal = true"
                @open-projection="openProjectionModal"
              />

              <!-- Estado 2: Inspector de Línea -->
              <section
                v-else
                aria-label="Inspector de línea"
                class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden flex flex-col lg:max-h-[calc(100vh-108px)]"
              >
                <div class="p-4 sm:p-5 bg-wala-paper border-b border-wala-divider space-y-2 shrink-0">
                  <button
                    type="button"
                    @click="activeLineDetails = null"
                    class="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-wala-ink-secondary hover:text-wala-ink rounded-lg transition-colors wala-focus"
                  >
                    <NavArrowLeft class="w-4 h-4 shrink-0" />
                    <span>Volver al diagnóstico</span>
                  </button>

                  <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2 flex-wrap">
                        <h2 class="font-display text-base font-bold text-wala-ink">
                          {{ activeLineMeta.title }}
                        </h2>
                        <span
                          v-if="activeLineMeta.nonMonetary"
                          class="px-2 py-0.5 rounded-md bg-wala-muted text-wala-ink-secondary text-xs font-semibold"
                        >
                          No monetario
                        </span>
                      </div>
                      <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                        {{ formatSalesSharePct(activeLineAmount) }} sobre ventas
                      </span>
                    </div>
                    <span
                      :class="[
                        'font-display text-2xl font-extrabold tabular-nums shrink-0',
                        activeLineMeta.isIncome ? 'text-wala-in' : 'text-wala-out',
                      ]"
                    >
                      {{ formatCurrency(activeLineAmount) }}
                    </span>
                  </div>
                </div>

                <div class="flex-1 overflow-y-auto">
                  <IncomeStatementInspector
                    :line-key="activeLineDetails"
                    :line-meta="activeLineMeta"
                    :subcategories="lineTransactions[activeLineDetails] || []"
                    :active-subcategory-key="activeSubcategoryDetails[activeLineDetails] || null"
                    v-model:active-cogs-tab="activeCogsTab"
                    :cogs-materials="lines.cogs_materials"
                    :compras-brutas-insumos="comprasBrutasInsumos"
                    :uncosted-count="uncostedCount"
                    :uncosted-units="uncostedUnits"
                    :format-currency="formatCurrency"
                    @toggle-subcategory="toggleSubcategoryDetails"
                    @open-uncosted="showUncostedModal = true"
                  />
                </div>
              </section>
            </aside>
          </div>

          <!-- Diagnóstico en Móvil (< lg): solo tarjetas activas -->
          <div class="lg:hidden">
            <IncomeStatementDiagnostic
              :mobile-only-active="true"
              :current-period-key="currentPeriodKey"
              :uncosted-count="uncostedCount"
              :uncosted-units="uncostedUnits"
              :projection-comparison="projectionComparison"
              :owner-draws-summary="ownerDrawsSummary"
              :overdue-receivables-risk="overdueReceivablesRisk"
              :net-profit="totals.netProfit"
              :business-id="route.params.businessId"
              :format-currency="formatCurrency"
              :format-date="formatDate"
              @open-uncosted="showUncostedModal = true"
              @open-projection="openProjectionModal"
            />
          </div>
        </template>

        <!-- Pantalla Vacía si no hay transacciones -->
        <div
          v-else
          class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-12 text-center space-y-2.5"
        >
          <Folder class="w-10 h-10 text-wala-ink-muted mx-auto" />
          <h2 class="font-display text-base font-bold text-wala-ink">
            Sin movimientos registrados
          </h2>
          <p class="text-xs sm:text-sm text-wala-ink-muted max-w-md mx-auto">
            No se encontraron transacciones financieras registradas en el período seleccionado. Empieza registrando ventas y gastos en tu Dashboard.
          </p>
        </div>
      </template>

      <!-- Drawer / Bottom-Sheet Amplio en Móvil (< lg) para Inspector de Línea -->
      <Teleport to="body">
        <div
          v-if="activeLineDetails !== null"
          class="fixed inset-0 z-50 lg:hidden flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          :aria-label="activeLineMeta.title"
        >
          <div
            class="fixed inset-0 bg-wala-ink/40 wala-fade"
            @click="activeLineDetails = null"
          />
          <div
            class="relative bg-wala-surface rounded-t-2xl border-t border-wala-divider h-[88vh] w-full flex flex-col overflow-hidden wala-sheet"
          >
            <!-- Cabecera fija del Sheet -->
            <div class="shrink-0 bg-wala-paper border-b border-wala-divider px-4 pt-2.5 pb-3.5 space-y-2">
              <div class="w-10 h-1 rounded-full bg-wala-divider mx-auto" aria-hidden="true" />
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h2 class="font-display text-base font-bold text-wala-ink">
                      {{ activeLineMeta.title }}
                    </h2>
                    <span
                      v-if="activeLineMeta.nonMonetary"
                      class="px-2 py-0.5 rounded-md bg-wala-muted text-wala-ink-secondary text-xs font-semibold"
                    >
                      No monetario
                    </span>
                  </div>
                  <div class="flex items-baseline gap-2.5 mt-1 flex-wrap">
                    <span
                      :class="[
                        'font-display text-2xl font-extrabold tabular-nums',
                        activeLineMeta.isIncome ? 'text-wala-in' : 'text-wala-out',
                      ]"
                    >
                      {{ formatCurrency(activeLineAmount) }}
                    </span>
                    <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                      {{ formatSalesSharePct(activeLineAmount) }} de ventas
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Cerrar detalle"
                  @click="activeLineDetails = null"
                  class="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-wala-ink-secondary hover:bg-wala-muted transition-colors wala-focus shrink-0"
                >
                  <Xmark class="w-5 h-5" stroke-width="1.8" />
                </button>
              </div>
            </div>

            <!-- Cuerpo scrolleable del Sheet -->
            <div class="flex-1 overflow-y-auto">
              <IncomeStatementInspector
                :line-key="activeLineDetails"
                :line-meta="activeLineMeta"
                :subcategories="lineTransactions[activeLineDetails] || []"
                :active-subcategory-key="activeSubcategoryDetails[activeLineDetails] || null"
                v-model:active-cogs-tab="activeCogsTab"
                :cogs-materials="lines.cogs_materials"
                :compras-brutas-insumos="comprasBrutasInsumos"
                :uncosted-count="uncostedCount"
                :uncosted-units="uncostedUnits"
                :format-currency="formatCurrency"
                @toggle-subcategory="toggleSubcategoryDetails"
                @open-uncosted="showUncostedModal = true"
              />
            </div>

            <!-- Pie fijo del Sheet -->
            <div class="shrink-0 border-t border-wala-divider bg-wala-surface p-3">
              <button
                type="button"
                @click="activeLineDetails = null"
                class="w-full min-h-[44px] rounded-xl bg-wala-muted hover:bg-wala-divider/60 text-wala-ink font-semibold text-sm transition-colors wala-focus"
              >
                Cerrar detalle
              </button>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- Modal para Actualizar Costos de Productos Vendidos -->
      <Teleport to="body">
        <div
          v-if="showUncostedModal"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/40 wala-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Actualizar costos de productos vendidos"
          @click.self="showUncostedModal = false"
        >
          <div
            class="bg-wala-surface border border-wala-divider rounded-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden wala-slide"
          >
            <div class="px-5 py-4 border-b border-wala-divider flex items-start justify-between gap-3 bg-wala-highlight/50">
              <div class="min-w-0">
                <h3 class="font-display text-base font-bold text-wala-ink">
                  Actualizar Costos de Productos Vendidos
                </h3>
                <p class="text-xs text-wala-ink-secondary mt-0.5">
                  Ingresa el costo unitario de insumos para calcular con exactitud tu Estado de Resultados.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal"
                @click="showUncostedModal = false"
                class="min-h-[44px] min-w-[44px] flex items-center justify-center text-wala-ink-secondary hover:text-wala-ink rounded-lg hover:bg-wala-muted transition-colors wala-focus shrink-0"
              >
                <Xmark class="w-5 h-5" stroke-width="1.8" />
              </button>
            </div>

            <div class="overflow-y-auto divide-y divide-wala-divider flex-1">
              <div
                v-for="item in uncostedSoldProducts"
                :key="item.productId || item.description"
                class="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div class="min-w-0 flex-1">
                  <h4 class="text-xs sm:text-sm font-semibold text-wala-ink truncate">
                    {{ item.description }}
                  </h4>
                  <div class="flex flex-wrap items-center gap-2 mt-1 text-xs text-wala-ink-muted tabular-nums">
                    <span class="bg-wala-muted px-2 py-0.5 rounded-md font-medium text-wala-ink-secondary">
                      {{ item.quantity }} unidades vendidas
                    </span>
                    <span>Precio venta: {{ formatCurrency(item.price) }}</span>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <label class="text-xs text-wala-ink-secondary font-semibold">
                    Costo S/:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    v-model.number="item.newCost"
                    class="w-28 px-3 py-2 bg-wala-paper border border-wala-divider rounded-xl text-base sm:text-sm font-bold text-wala-ink tabular-nums wala-focus"
                  />
                </div>
              </div>
            </div>

            <div class="px-5 py-4 border-t border-wala-divider flex items-center justify-end gap-2.5 bg-wala-paper">
              <button
                type="button"
                @click="showUncostedModal = false"
                class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink-secondary text-sm font-semibold transition-colors wala-focus"
              >
                Cancelar
              </button>
              <button
                type="button"
                @click="handleSaveUncostedCosts"
                :disabled="isUpdatingCosts"
                class="min-h-[44px] px-5 rounded-xl bg-wala-system hover:bg-wala-system-hover text-white text-sm font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-2 wala-focus"
              >
                <span
                  v-if="isUpdatingCosts"
                  class="wala-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                />
                <span>{{ isUpdatingCosts ? "Guardando..." : "Guardar y Recalcular" }}</span>
              </button>
            </div>
          </div>
        </div>
      </Teleport>

      <!-- Modal Proyectar Período -->
      <Teleport to="body">
        <div
          v-if="showProjectionModal"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/40 wala-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Proyectar estado de resultados"
          @click.self="showProjectionModal = false"
        >
          <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 wala-slide">
            <div class="flex items-start justify-between gap-3">
              <div>
                <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-wala-system-soft text-wala-system">
                  Período {{ currentPeriodKey }}
                </span>
                <h3 class="font-display text-lg font-bold text-wala-ink mt-1.5">
                  Proyectar Estado de Resultados
                </h3>
                <p class="text-xs text-wala-ink-muted mt-0.5">
                  Define tus metas del mes para comparar Proyectado vs. Real.
                </p>
              </div>
              <button
                type="button"
                aria-label="Cerrar modal"
                @click="showProjectionModal = false"
                class="min-h-[44px] min-w-[44px] flex items-center justify-center text-wala-ink-secondary hover:text-wala-ink rounded-lg hover:bg-wala-muted transition-colors wala-focus shrink-0"
              >
                <Xmark class="w-5 h-5" stroke-width="1.8" />
              </button>
            </div>

            <div class="space-y-3">
              <div>
                <label class="block text-xs font-semibold text-wala-ink mb-1">
                  Meta de Ventas del Mes (S/) *
                </label>
                <input
                  v-model.number="projectionForm.salesTarget"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ej: 15000.00"
                  class="w-full px-3.5 py-2.5 text-base sm:text-sm border border-wala-divider bg-wala-paper rounded-xl text-wala-ink tabular-nums wala-focus"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-wala-ink mb-1">
                  Costo de Ventas Esperado (% sobre ventas)
                </label>
                <input
                  v-model.number="projectionForm.cogsPctTarget"
                  type="number"
                  step="1"
                  min="0"
                  max="100"
                  placeholder="Ej: 55"
                  class="w-full px-3.5 py-2.5 text-base sm:text-sm border border-wala-divider bg-wala-paper rounded-xl text-wala-ink tabular-nums wala-focus"
                />
              </div>
              <div>
                <label class="block text-xs font-semibold text-wala-ink mb-1">
                  Tope de Gastos Fijos del Mes (S/)
                </label>
                <input
                  v-model.number="projectionForm.fixedCostsTarget"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Ej: 3500.00"
                  class="w-full px-3.5 py-2.5 text-base sm:text-sm border border-wala-divider bg-wala-paper rounded-xl text-wala-ink tabular-nums wala-focus"
                />
              </div>
            </div>

            <div class="flex justify-end gap-2.5 pt-2 border-t border-wala-divider">
              <button
                type="button"
                @click="showProjectionModal = false"
                class="min-h-[44px] px-4 text-sm font-semibold text-wala-ink-secondary border border-wala-divider bg-wala-surface rounded-xl hover:bg-wala-muted transition-colors wala-focus"
              >
                Cancelar
              </button>
              <button
                type="button"
                :disabled="savingProjection || !(projectionForm.salesTarget > 0)"
                @click="handleSaveProjection"
                class="min-h-[44px] px-4 text-sm font-semibold bg-wala-system hover:bg-wala-system-hover text-white rounded-xl transition-colors disabled:opacity-50 wala-focus"
              >
                {{ savingProjection ? "Guardando..." : "Guardar proyección" }}
              </button>
            </div>
          </div>
        </div>
      </Teleport>
    </div>
  </IconoirProvider>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useRoute } from "vue-router";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "@/firebaseInit";
import { useTransaccion } from "@/composables/useTransaction";
import {
  classifyStatementLine,
  isCashAdjustmentTransaction,
  isRefundedIncomeSale,
  isActiveIncomeSale,
  isStatementExpense,
} from "@/utils/statementLineClassifier";
import { useInventoryStore } from "@/stores/inventoryStore";
import { calculatePaymentStatus } from "@/utils/paymentCalculator";
import { usePlanning } from "@/composables/usePlanning";
import { useToast } from "@/composables/useToast";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import IncomeStatementDiagnostic from "@/components/Expenses/IncomeStatementDiagnostic.vue";
import IncomeStatementInspector from "@/components/Expenses/IncomeStatementInspector.vue";
import {
  IconoirProvider,
  NavArrowLeft,
  NavArrowRight,
  StatsUpSquare,
  Folder,
  Xmark,
} from "@iconoir/vue";

// composables
const route = useRoute();
const { getTransactionsRange } = useTransaccion();
const inventoryStore = useInventoryStore();
const { projection, fetchProjection, saveProjection } = usePlanning();
const { success: toastSuccess, warning: toastWarning } = useToast();

// Estado
const isLoading = ref(true);
const transactions = ref([]);
const overdueReceivables = ref([]);
const showProjectionModal = ref(false);
const savingProjection = ref(false);
const projectionForm = ref({
  salesTarget: 0,
  cogsPctTarget: 55,
  fixedCostsTarget: 0,
});
const selectedRangeOption = ref("this_month");
const customStartDate = ref("");
const customEndDate = ref("");
const activeLineDetails = ref(null); // Línea del P&L activa para desglose
const activeSubcategoryDetails = ref({}); // { [lineKey]: subcategoryKey }
const activeCogsTab = ref("cogs_materials");
const showUncostedModal = ref(false);
const isUpdatingCosts = ref(false);

const rangeOptions = [
  { value: "this_month", label: "Este Mes" },
  { value: "last_month", label: "Mes Anterior" },
  { value: "last_30d", label: "Últimos 30 días" },
  { value: "custom", label: "Personalizado" },
];

const formatCurrency = (value) =>
  new Intl.NumberFormat("es-PE", {
    style: "currency",
    currency: "PEN",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

const formatDate = (createdAt) => {
  if (!createdAt) return "";
  const date = createdAt.toDate ? createdAt.toDate() : new Date(createdAt);
  return date.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit" });
};

const formatMarginPct = (amount) => {
  const sales = lines.value.sales_revenue;
  if (!sales || sales === 0) return "—";
  const pct = (amount / sales) * 100;
  return `${pct.toFixed(1)}%`;
};

const formatSalesSharePct = (amount) => {
  const sales = lines.value.sales_revenue;
  if (!sales || sales === 0) return "—";
  const pct = (amount / sales) * 100;
  return `${pct.toFixed(1)}%`;
};

// Toggle de líneas del Estado de Resultados (Maestro -> Detalle)
const toggleLineDetails = (lineKey) => {
  if (activeLineDetails.value === lineKey) {
    activeLineDetails.value = null;
  } else {
    activeLineDetails.value = lineKey;
    activeSubcategoryDetails.value = {}; // Resetear sub-desplegables al cambiar de línea
    if (lineKey === "cogs") {
      activeCogsTab.value = "cogs_materials";
    }
  }
};

// Toggle de sub-acordeones de subcategorías
const toggleSubcategoryDetails = (lineKey, subcatKey) => {
  if (activeSubcategoryDetails.value[lineKey] === subcatKey) {
    activeSubcategoryDetails.value[lineKey] = null;
  } else {
    activeSubcategoryDetails.value[lineKey] = subcatKey;
  }
};

const hasData = computed(() =>
  transactions.value.some(
    (tx) =>
      isActiveIncomeSale(tx) ||
      tx.type === "refund" ||
      isStatementExpense(tx),
  ),
);

// Nombres legibles en español para subcategorías
const formatSubcategoryName = (subcat, category = "") => {
  if (!subcat) return "Otros conceptos";
  const names = {
    packaging_revenue: "Cobro por Envases y Empaques (Facturado)",
    delivery_revenue: "Cobro por Servicio de Envío / Delivery (Facturado)",
    refunds: "Reembolsos y Devoluciones de Ventas",
    platform_commission: "Comisión de Plataformas (Rappi / PedidosYa)",
    delivery_cost: "Gastos de Envío / Delivery (WhatsApp Directo)",
    delivery_packaging_used: "Costo de Envases y Empaques (Pedidos)",
    Digital: "Publicidad Digital (Ads Meta / Google)",
    Físico: "Publicidad Física (Folletos / Volantes)",
    impuesto_renta: "Impuesto a la Renta (SUNAT)",
    depreciacion: "Reserva por Depreciación de Activos",
    inventory_loss: "Mermas y Bajas de Inventario",
    bad_debt: "Castigo de Cuentas Incobrables",
    damaged: "Mercadería Dañada / Malograda",
    expired: "Productos Vencidos",
    obsolete: "Inventario Obsoleto",
    loss: "Pérdida o Robo",
    count_shortage: "Faltante en Conteo Físico",
    "Banca y Cuentas": "Servicios Bancarios y Comisiones de Cuenta",
    POS: "Comisiones de Pasarela POS (Niubiz / IziPay / Yape)",
    cogs_materials: "Compras Físicas de Insumos y Telas",
    cogs_labor: "Mano de Obra Directa a Destajo (Confección)",
    cogs_cif: "Costos Indirectos de Producción (Servicios Taller)",
    mixed_overhead: "Gastos Mixtos Prorrateados (Luz / Local)",
    planilla_personal: "Planilla y Sueldos de Personal (Administración/Ventas)",
    servicios_publicos:
      "Servicios Públicos y Conectividad (Luz / Agua / Internet)",
    alquileres: "Alquileres de Local y Oficinas",
    mantenimiento_limpieza: "Mantenimiento, Seguridad y Limpieza",
  };

  if (names[subcat]) return names[subcat];

  // Traducir dinámicamente guiones y capitalizar
  return subcat
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
};

// Clasificación semántica/dinámica inteligente basada en descripción para subcategorías vacías
const getDynamicSubcategory = (tx) => {
  if (!tx) return "otros_conceptos";

  // Si tiene subcategoría o subsubcategoría bien definidos en base a la taxonomía
  const subcatVal = tx.subsubcategory || tx.subcategory;
  if (
    subcatVal &&
    subcatVal !== "otros_conceptos" &&
    subcatVal !== "Otros Conceptos" &&
    subcatVal !== ""
  ) {
    // Normalizar a los identificadores usados en el P&L
    if (subcatVal === "Servicios Públicos" || subcatVal === "servicios_publicos" || subcatVal === "Servicios Básicos") {
      return "servicios_publicos";
    }
    if (subcatVal === "Comunicaciones") {
      return "servicios_publicos";
    }
    if (subcatVal === "Administración" || subcatVal === "planilla_personal" || subcatVal === "Sueldos y Personal No Productivo") {
      return "planilla_personal";
    }
    if (subcatVal === "Alquileres" || subcatVal === "alquileres" || subcatVal === "Alquileres y Espacios No Productivos") {
      return "alquileres";
    }
    if (subcatVal === "Infraestructura" || subcatVal === "mantenimiento_limpieza" || subcatVal === "Mantenimiento General No Productivo") {
      return "mantenimiento_limpieza";
    }
    if (subcatVal === "Servicios de Limpieza" || subcatVal === "Insumos de Limpieza" || subcatVal === "Limpieza e Higiene No Productiva") {
      return "mantenimiento_limpieza";
    }
    if (subcatVal.includes("Marketing") || subcatVal.includes("Publicidad")) {
      return tx.subsubcategory || "Digital";
    }
    if (subcatVal.includes("Financiero") || subcatVal.includes("Bancario")) {
      return tx.subsubcategory || "Banca y Cuentas";
    }
    if (subcatVal.includes("Impuesto") || subcatVal.includes("SUNAT") || subcatVal.includes("Tributo")) {
      return "impuesto_renta";
    }
    return subcatVal;
  }

  const desc = (tx.description || "").toLowerCase().trim();

  // 1. Planilla / Sueldos / Personal
  if (
    desc.includes("sueldo") ||
    desc.includes("recepcionista") ||
    desc.includes("administrador") ||
    desc.includes("cocinero") ||
    desc.includes("planilla") ||
    desc.includes("personal") ||
    desc.includes("cajero") ||
    desc.includes("vendedor") ||
    desc.includes("honorarios") ||
    desc.includes("pago a") ||
    (desc.includes("pago de") &&
      (desc.includes("empleado") || desc.includes("trabajador")))
  ) {
    return "planilla_personal";
  }

  // 2. Servicios Públicos
  if (
    desc.includes("luz") ||
    desc.includes("agua") ||
    desc.includes("internet") ||
    desc.includes("electricidad") ||
    desc.includes("servicios") ||
    desc.includes("teléfono") ||
    desc.includes("telefono") ||
    desc.includes("gas") ||
    desc.includes("enel") ||
    desc.includes("sedapal") ||
    desc.includes("movistar") ||
    desc.includes("claro")
  ) {
    return "servicios_publicos";
  }

  // 3. Alquileres
  if (
    desc.includes("alquiler") ||
    desc.includes("renta") ||
    desc.includes("local") ||
    desc.includes("taller") ||
    desc.includes("alquileres")
  ) {
    return "alquileres";
  }

  // 4. Mantenimiento y Limpieza
  if (
    desc.includes("mantenimiento") ||
    desc.includes("reparación") ||
    desc.includes("reparacion") ||
    desc.includes("limpieza") ||
    desc.includes("pintura")
  ) {
    return "mantenimiento_limpieza";
  }

  return tx.subcategory || "otros_conceptos";
};

// ==========================================
// CÁLCULO DE REFERENCIAS INFORMATIVAS
// ==========================================

const comprasBrutasInsumos = computed(() => {
  return transactions.value
    .filter(
      (tx) =>
        isStatementExpense(tx) &&
        (tx.statementLine === "cogs_materials" ||
          classifyStatementLine(tx) === "cogs_materials"),
    )
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
});

// ==========================================
// DETECCIÓN DE PRODUCTOS VENDIDOS SIN COSTEAR
// ==========================================

const refundedSaleIdsInPeriod = computed(() => {
  const ids = new Set();
  transactions.value.forEach((tx) => {
    if (isRefundedIncomeSale(tx)) {
      const key = tx.uuid || tx.id;
      if (key) ids.add(key);
    }
  });
  return ids;
});

const firstPositiveNumber = (...values) => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return 0;
};

const findInventoryProductForItem = (item) => {
  const items = inventoryStore.allItemsInInventory.value || [];
  const rawId = item.productId || item.selectedProductUuid || item.uuid || item.id;
  if (rawId) {
    const byId = items.find((p) => p.uuid === rawId || p.id === rawId);
    if (byId) return byId;
  }
  const normalizedDesc = (item.description || "").trim().toLowerCase();
  if (normalizedDesc) {
    return (
      items.find(
        (p) => (p.description || "").trim().toLowerCase() === normalizedDesc,
      ) || null
    );
  }
  return null;
};

const resolveItemUnitCosts = (item) => {
  const product = findInventoryProductForItem(item);
  const resolvedProductId =
    product?.uuid ||
    product?.id ||
    item.productId ||
    item.selectedProductUuid ||
    item.uuid ||
    null;

  const factor = Number(item.conversionFactor || 1) || 1;

  // Costos congelados en el ítem de la venta (ya escalados por factor de presentación)
  const itemMaterials = firstPositiveNumber(item?.costStructure?.materials);
  const itemLabor = firstPositiveNumber(
    item?.costStructure?.mod,
    item?.costStructure?.labor,
  );
  const itemCif = firstPositiveNumber(item?.costStructure?.cif);
  const itemLegacyCost = firstPositiveNumber(item?.cost, item?.costPerUnit);

  // Costos vigentes del producto en inventario (por unidad base -> escalar por factor)
  const prodMaterials = firstPositiveNumber(product?.costStructure?.materials);
  const prodLabor = firstPositiveNumber(
    product?.costStructure?.mod,
    product?.costStructure?.labor,
  );
  const prodCif = firstPositiveNumber(product?.costStructure?.cif);
  const prodTotal = firstPositiveNumber(
    product?.cost,
    product?.costStructure?.total,
  );

  const unitLabor = itemLabor > 0 ? itemLabor : prodLabor * factor;
  const unitCif = itemCif > 0 ? itemCif : prodCif * factor;

  let unitMaterials = 0;
  if (itemMaterials > 0) {
    unitMaterials = itemMaterials;
  } else if (itemLabor === 0 && itemCif === 0 && itemLegacyCost > 0) {
    unitMaterials = itemLegacyCost;
  } else if (prodMaterials > 0) {
    unitMaterials = prodMaterials * factor;
  } else if (prodLabor === 0 && prodCif === 0 && prodTotal > 0) {
    unitMaterials = prodTotal * factor;
  }

  return {
    product,
    productId: resolvedProductId,
    unitMaterials,
    unitLabor,
    unitCif,
    totalUnitCost: unitMaterials + unitLabor + unitCif,
  };
};

const uncostedSoldProducts = computed(() => {
  const map = new Map();

  transactions.value.forEach((tx) => {
    if (isActiveIncomeSale(tx) && Array.isArray(tx.items)) {
      tx.items.forEach((item) => {
        const quantity = Number(item.quantity || 0);
        if (!quantity) return;

        const { product, productId, totalUnitCost } = resolveItemUnitCosts(item);
        if (!productId) return;

        if (totalUnitCost === 0) {
          const key = productId || item.description || "general";
          if (!map.has(key)) {
            map.set(key, {
              productId: productId || null,
              description: item.description || product?.description || "Producto sin nombre",
              quantity: 0,
              price: Number(item.price || product?.price || 0),
              newCost: null,
            });
          }
          const entry = map.get(key);
          entry.quantity += quantity;
        }
      });
    }
  });

  return Array.from(map.values());
});

const uncostedCount = computed(() => uncostedSoldProducts.value.length);
const uncostedUnits = computed(() =>
  uncostedSoldProducts.value.reduce((sum, p) => sum + p.quantity, 0),
);

const handleSaveUncostedCosts = async () => {
  isUpdatingCosts.value = true;
  try {
    for (const item of uncostedSoldProducts.value) {
      if (item.productId && item.newCost !== null && item.newCost !== undefined && item.newCost >= 0) {
        await inventoryStore.updateProduct(item.productId, {
          cost: Number(item.newCost),
          "costStructure.materials": Number(item.newCost),
        });
      }
    }
    await inventoryStore.getItemsInInventory();
    toastSuccess("Costos actualizados y Estado de Resultados recalculado");
    showUncostedModal.value = false;
  } catch (error) {
    console.error("Error al actualizar costos de productos:", error);
    toastWarning("Error al actualizar costos de productos");
  } finally {
    isUpdatingCosts.value = false;
  }
};

// ==========================================
// CÁLCULO DEL ESTADO DE RESULTADOS (P&L)
// ==========================================

const lines = computed(() => {
  const statement = {
    sales_revenue: 0,
    cogs_materials: 0,
    cogs_labor: 0,
    cogs_cif: 0,
    opex_fixed: 0,
    opex_sales: 0,
    depreciation: 0,
    inventory_shrinkage: 0,
    opex_bad_debt: 0,
    financial: 0,
    tax: 0,
  };

  // 1. Calcular Costo de Materiales, Mano de Obra y CIF basándose en ventas
  let totalCogsMaterialsVendidos = 0;
  let totalCogsLaborVendido = 0;
  let totalCogsCifVendido = 0;

  transactions.value.forEach((tx) => {
    // Ingresos por ventas brutas (excluyendo transacciones anuladas/reembolsadas)
    if (isActiveIncomeSale(tx)) {
      statement.sales_revenue += Number(tx.amount || 0);

      // Si la transacción tiene envases/empaques asociados para delivery/takeaway,
      // sumamos el costo de estos envases directamente a los Gastos de Ventas (opex_sales).
      if (tx.packagingCost) {
        statement.opex_sales += Number(tx.packagingCost);
      }

      // Calcular costos unitarios asociados si hay items vendidos
      if (Array.isArray(tx.items)) {
        tx.items.forEach((item) => {
          const quantity = Number(item.quantity || 0);
          if (!quantity) return;

          const { productId, unitMaterials, unitLabor, unitCif } =
            resolveItemUnitCosts(item);
          if (!productId) return;

          totalCogsMaterialsVendidos += unitMaterials * quantity;
          totalCogsLaborVendido += unitLabor * quantity;
          totalCogsCifVendido += unitCif * quantity;
        });
      }
    } else if (tx.type === "refund") {
      // Devolución / Reembolso de ventas de días cerrados resta de las Ventas Totales
      // solo si la venta original no fue ya excluida en este mismo período.
      if (!refundedSaleIdsInPeriod.value.has(tx.relatedTransactionId)) {
        statement.sales_revenue -= Number(tx.amount || 0);
      }
    } else if (isStatementExpense(tx)) {
      const lineKey = tx.statementLine || classifyStatementLine(tx);
      const amount = Number(tx.amount || 0);

      // Amortización de deuda, compra de activo fijo (CAPEX) y retiros personales del dueño no van a gastos operativos del P&L
      if (
        lineKey === "loan_principal" ||
        lineKey === "capex" ||
        lineKey === "owner_draw"
      ) {
        return;
      }

      if (lineKey === "mixed" && Array.isArray(tx.splits)) {
        // Gastos mixtos prorrateados
        tx.splits.forEach((split) => {
          if (split.bucket === "MANUFACTURING_OH") {
            statement.cogs_cif += Number(split.amount || 0);
          } else if (split.bucket === "OVERHEAD") {
            statement.opex_fixed += Number(split.amount || 0);
          }
        });
      } else if (
        lineKey === "cogs_materials" ||
        lineKey === "cogs_labor" ||
        lineKey === "cogs_cif"
      ) {
        // Se procesan abajo de forma consolidada
      } else if (statement[lineKey] !== undefined) {
        statement[lineKey] += amount;
      }
    }
  });

  // Egresos físicos reales de producción registrados en el período
  let comprasFisicasInsumos = 0;
  let egresosLaborFisicos = 0;
  let egresosCifFisicos = 0;

  transactions.value.forEach((tx) => {
    if (isStatementExpense(tx)) {
      const lineKey = tx.statementLine || classifyStatementLine(tx);
      const amount = Number(tx.amount || 0);
      if (lineKey === "cogs_materials") {
        comprasFisicasInsumos += amount;
      } else if (lineKey === "cogs_labor") {
        egresosLaborFisicos += amount;
      } else if (lineKey === "cogs_cif") {
        egresosCifFisicos += amount;
      }
    }
  });

  // Asignación de Costo de Ventas:
  // Materiales: Prioriza el costo real de lo vendido; si no hay productos costeados, usa compras físicas
  statement.cogs_materials = totalCogsMaterialsVendidos > 0 ? totalCogsMaterialsVendidos : comprasFisicasInsumos;
  // MOD: Mano de obra directa de lo vendido, o sueldos a destajo físicos
  statement.cogs_labor = totalCogsLaborVendido > 0 ? totalCogsLaborVendido : egresosLaborFisicos;
  // CIF: Costos indirectos unitarios de lo vendido + egresos indirectos reales del taller/planta (SIN duplicar MOD)
  statement.cogs_cif = totalCogsCifVendido > 0 ? (totalCogsCifVendido + egresosCifFisicos) : egresosCifFisicos;

  return statement;
});

// Resumen de Retiros Personales del Dueño (owner_draw) fuera del P&L operativo
const ownerDrawsSummary = computed(() => {
  const txs = [];
  let total = 0;
  transactions.value.forEach((tx) => {
    if (!isStatementExpense(tx)) return;
    const lineKey = tx.statementLine || classifyStatementLine(tx);
    if (lineKey === "owner_draw") {
      const amt = Number(tx.amount || 0);
      total += amt;
      txs.push(tx);
    }
  });
  return {
    total: Math.round((total + Number.EPSILON) * 100) / 100,
    count: txs.length,
    txs,
  };
});

// Cálculos de Totales y Márgenes Intermedios (Soporta pérdidas reales sin clampiado a 0)
const totals = computed(() => {
  const totalCogs =
    lines.value.cogs_materials + lines.value.cogs_labor + lines.value.cogs_cif;
  const grossProfit = lines.value.sales_revenue - totalCogs;

  const totalOpex =
    lines.value.opex_fixed +
    lines.value.opex_sales +
    lines.value.depreciation +
    lines.value.inventory_shrinkage +
    lines.value.opex_bad_debt;
  const operatingProfit = grossProfit - totalOpex;

  const earningsBeforeTaxes = operatingProfit - lines.value.financial;
  const netProfit = earningsBeforeTaxes - lines.value.tax;

  return {
    totalCogs,
    grossProfit,
    totalOpex,
    operatingProfit,
    earningsBeforeTaxes,
    netProfit,
  };
});

// Insights / Diagnóstico Estratégico
const grossMarginPct = computed(() => {
  if (!lines.value.sales_revenue) return 0;
  return (totals.value.grossProfit / lines.value.sales_revenue) * 100;
});

const deliveryToProfitPct = computed(() => {
  if (!totals.value.netProfit) return 0;
  return (lines.value.opex_sales / totals.value.netProfit) * 100;
});

const overdueReceivablesRisk = computed(() => {
  const list = overdueReceivables.value;
  return {
    count: list.length,
    total: list.reduce((sum, item) => sum + Number(item.balance || 0), 0),
    items: list,
  };
});

const currentPeriodKey = computed(() => {
  if (customStartDate.value && /^\d{4}-\d{2}/.test(customStartDate.value)) {
    return customStartDate.value.slice(0, 7);
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
});

const projectionComparison = computed(() => {
  if (!projection.value || !(Number(projection.value.salesTarget) > 0)) return null;
  const salesTarget = Number(projection.value.salesTarget || 0);
  const cogsPct = Number(projection.value.cogsPctTarget || 0);
  const fixedTarget = Number(projection.value.fixedCostsTarget || 0);
  const cogsTarget = (salesTarget * cogsPct) / 100;
  const opTarget = salesTarget - cogsTarget - fixedTarget;

  return [
    {
      key: "sales",
      label: "Ventas",
      actual: lines.value.sales_revenue,
      target: salesTarget,
      pct: salesTarget > 0 ? Math.round((lines.value.sales_revenue / salesTarget) * 100) : 0,
      onTrack: lines.value.sales_revenue >= salesTarget * 0.9,
    },
    {
      key: "cogs",
      label: "Costo de Ventas",
      actual: totals.value.totalCogs,
      target: cogsTarget,
      pct: cogsTarget > 0 ? Math.round((totals.value.totalCogs / cogsTarget) * 100) : 0,
      onTrack: totals.value.totalCogs <= cogsTarget * 1.05,
    },
    {
      key: "fixed",
      label: "Gastos Fijos",
      actual: lines.value.opex_fixed,
      target: fixedTarget,
      pct: fixedTarget > 0 ? Math.round((lines.value.opex_fixed / fixedTarget) * 100) : 0,
      onTrack: fixedTarget === 0 || lines.value.opex_fixed <= fixedTarget * 1.05,
    },
    {
      key: "operating",
      label: "Ganancia Operativa",
      actual: totals.value.operatingProfit,
      target: opTarget,
      pct: opTarget > 0 ? Math.round((totals.value.operatingProfit / opTarget) * 100) : 0,
      onTrack: totals.value.operatingProfit >= opTarget * 0.85,
    },
  ];
});

// Metadata de líneas del P&L (unifica tabla izquierda e inspector derecho)
const lineMetadata = computed(() => ({
  sales_revenue: {
    title: "Ventas Totales",
    shortHelp: "Facturación por ventas y servicios del período",
    sign: "(+)",
    isIncome: true,
    nonMonetary: false,
    description:
      "Es todo el dinero que ingresó al negocio por ventas de productos o servicios. Esto es facturación bruta (flujo de ingresos sin descontar costos).",
    emptyMessage: "No se registraron ventas en este período.",
  },
  cogs: {
    title: "Costo de Ventas",
    shortHelp: "Materiales, MOD y CIF",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description: `Lo que costó directamente fabricar o prestar el servicio vendido: insumos de lo vendido (${formatCurrency(
      lines.value.cogs_materials,
    )}), sueldos a destajo del personal MOD (${formatCurrency(
      lines.value.cogs_labor,
    )}) e indirectos de producción CIF (${formatCurrency(
      lines.value.cogs_cif,
    )}).`,
    emptyMessage: "No se registraron costos de ventas en este período.",
  },
  opex_fixed: {
    title: "Gastos de Operación",
    shortHelp: "Alquiler, planilla fija, servicios y soporte",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description:
      "Los gastos que existen para abrir las puertas, vendas o no vendas: el alquiler del taller/local, el sueldo fijo de vendedores, luz comercial, agua, internet y soporte.",
    emptyMessage: "No se registraron gastos operativos.",
  },
  opex_sales: {
    title: "Gastos de Ventas",
    shortHelp: "Publicidad, delivery y envases de despacho",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description:
      "Publicidad en Meta/Google Ads, costos de motorizados o plataformas para entrega de pedidos (comisiones de Rappi/PedidosYa) y el costo de los envases y empaques utilizados para los despachos.",
    emptyMessage: "No se registraron gastos de ventas.",
  },
  depreciation: {
    title: "Depreciación de Maquinaria",
    shortHelp: "Reserva contable por desgaste de activos",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description:
      "Una reserva contable estimada al mes por el desgaste de tus activos productivos para asegurar fondos en el futuro para repararlos o renovarlos sin deuda.",
    emptyMessage: "No se registraron ajustes por depreciación en este período.",
  },
  inventory_shrinkage: {
    title: "Mermas y Bajas",
    shortHelp: "Productos dañados, vencidos o faltantes de conteo",
    sign: "(-)",
    isIncome: false,
    nonMonetary: true,
    description:
      "Productos dañados, vencidos, obsoletos o faltantes de conteo. Reduce tu ganancia sin mover Caja ni Banco.",
    emptyMessage: "No se registraron mermas o bajas en este período.",
  },
  opex_bad_debt: {
    title: "Provisión Incobrables",
    shortHelp: "Cuentas por cobrar castigadas sin mover caja",
    sign: "(-)",
    isIncome: false,
    nonMonetary: true,
    description:
      "Cuentas por cobrar castigadas como incobrables. Sincronizado con Cuentas por Cobrar sin mover efectivo.",
    emptyMessage: "No se registraron provisiones por incobrables en este período.",
  },
  financial: {
    title: "Gastos Financieros",
    shortHelp: "Intereses de préstamos y comisiones bancarias/POS",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description:
      "Intereses pagados por préstamos comerciales y comisiones cobradas por bancos o pasarelas de pago. El abono al capital del préstamo no va aquí (solo el interés).",
    emptyMessage: "No se registraron gastos financieros.",
  },
  tax: {
    title: "Impuesto a la Renta",
    shortHelp: "Contribución tributaria sobre utilidades",
    sign: "(-)",
    isIncome: false,
    nonMonetary: false,
    description:
      "Tu contribución tributaria obligatoria sobre las utilidades reales que generó tu negocio en el período.",
    emptyMessage: "No se registraron pagos de impuesto a la renta en este rango.",
  },
}));

const statementRows = computed(() => {
  const rows = [
    { kind: "line", key: "sales_revenue", amount: lines.value.sales_revenue },
    { kind: "line", key: "cogs", amount: totals.value.totalCogs },
    {
      kind: "subtotal",
      key: "gross_profit",
      label: totals.value.grossProfit < 0 ? "Pérdida Bruta" : "Ganancia Bruta",
      amount: totals.value.grossProfit,
    },
    { kind: "line", key: "opex_fixed", amount: lines.value.opex_fixed },
    { kind: "line", key: "opex_sales", amount: lines.value.opex_sales },
    { kind: "line", key: "depreciation", amount: lines.value.depreciation },
  ];

  if (lines.value.inventory_shrinkage > 0) {
    rows.push({
      kind: "line",
      key: "inventory_shrinkage",
      amount: lines.value.inventory_shrinkage,
    });
  }

  if (lines.value.opex_bad_debt > 0) {
    rows.push({
      kind: "line",
      key: "opex_bad_debt",
      amount: lines.value.opex_bad_debt,
    });
  }

  rows.push(
    {
      kind: "subtotal",
      key: "operating_profit",
      label:
        totals.value.operatingProfit < 0
          ? "Pérdida Operativa"
          : "Ganancia Operativa",
      amount: totals.value.operatingProfit,
    },
    { kind: "line", key: "financial", amount: lines.value.financial },
    {
      kind: "subtotal",
      key: "ebt",
      label:
        totals.value.earningsBeforeTaxes < 0
          ? "Pérdida Antes de Impuestos"
          : "Utilidad Antes de Impuestos",
      amount: totals.value.earningsBeforeTaxes,
    },
    { kind: "line", key: "tax", amount: lines.value.tax },
  );

  return rows;
});

const lineAmountsMap = computed(() => ({
  sales_revenue: lines.value.sales_revenue,
  cogs: totals.value.totalCogs,
  opex_fixed: lines.value.opex_fixed,
  opex_sales: lines.value.opex_sales,
  depreciation: lines.value.depreciation,
  inventory_shrinkage: lines.value.inventory_shrinkage,
  opex_bad_debt: lines.value.opex_bad_debt,
  financial: lines.value.financial,
  tax: lines.value.tax,
}));

const activeLineMeta = computed(
  () =>
    lineMetadata.value[activeLineDetails.value] || {
      title: "",
      shortHelp: "",
      sign: "",
      isIncome: false,
      nonMonetary: false,
      description: "",
      emptyMessage: "",
    },
);

const activeLineAmount = computed(() =>
  activeLineDetails.value ? lineAmountsMap.value[activeLineDetails.value] ?? 0 : 0,
);

function openProjectionModal() {
  projectionForm.value = {
    salesTarget: Number(projection.value?.salesTarget || lines.value.sales_revenue || 0),
    cogsPctTarget: Number(projection.value?.cogsPctTarget || 55),
    fixedCostsTarget: Number(projection.value?.fixedCostsTarget || lines.value.opex_fixed || 0),
  };
  showProjectionModal.value = true;
}

async function handleSaveProjection() {
  try {
    savingProjection.value = true;
    await saveProjection(currentPeriodKey.value, projectionForm.value);
    toastSuccess("Proyección del período guardada");
    showProjectionModal.value = false;
  } catch (err) {
    toastWarning("Error al guardar proyección: " + err.message);
  } finally {
    savingProjection.value = false;
  }
}

// Agrupación de transacciones individuales por su línea contable para desgloses
const lineTransactions = computed(() => {
  const result = {
    sales_revenue: [],
    cogs: [],
    opex_fixed: [],
    opex_sales: [],
    depreciation: [],
    inventory_shrinkage: [],
    opex_bad_debt: [],
    financial: [],
    tax: [],
  };

  // --- 1. AGRUPACIÓN DE VENTAS TOTALES (sales_revenue) ---
  const salesMap = new Map();
  let ventasGeneralesAmount = 0;
  const generalSalesTxs = [];
  let packagingRevenueAmount = 0;
  const packagingRevenueTxs = [];
  let deliveryRevenueAmount = 0;
  const deliveryRevenueTxs = [];
  let refundsAmount = 0;
  const refundsTxs = [];

  transactions.value.forEach((tx) => {
    if (isActiveIncomeSale(tx)) {
      // Sumar packaging si se cobró
      if (tx.packagingCost && Number(tx.packagingCost) > 0) {
        packagingRevenueAmount += Number(tx.packagingCost);
        packagingRevenueTxs.push({
          uuid: tx.uuid + "_pack",
          description: `${formatDate(tx.createdAt)} - Envase/Empaque cobrado`,
          amount: Number(tx.packagingCost),
        });
      }

      // Sumar delivery si se cobró por WhatsApp directo
      if (
        tx.deliveryCost &&
        Number(tx.deliveryCost) > 0 &&
        tx.salesChannel === "DELIVERY" &&
        tx.deliveryPlatform === "whatsapp" &&
        !tx.isDeliveryFree
      ) {
        deliveryRevenueAmount += Number(tx.deliveryCost);
        deliveryRevenueTxs.push({
          uuid: tx.uuid + "_del",
          description: `${formatDate(tx.createdAt)} - Servicio de Envío / Delivery`,
          amount: Number(tx.deliveryCost),
        });
      }

      if (Array.isArray(tx.items) && tx.items.length > 0) {
        tx.items.forEach((item) => {
          const productId =
            item.productId || item.selectedProductUuid || item.uuid;
          const key = productId || item.description || "general";
          const quantity = Number(item.quantity || 0);
          const price = Number(item.price || 0);
          const subtotal = price * quantity;

          if (salesMap.has(key)) {
            const existing = salesMap.get(key);
            existing.quantity += quantity;
            existing.amount += subtotal;
          } else {
            salesMap.set(key, {
              description: item.description || "Venta de catálogo",
              quantity,
              amount: subtotal,
            });
          }
        });
      } else {
        // Ingreso sin items detallados (Ventas Generales)
        ventasGeneralesAmount += Number(tx.amount || 0);
        generalSalesTxs.push({
          uuid: tx.uuid,
          description: tx.description || "Venta rápida / genérica",
          amount: Number(tx.amount || 0),
          createdAt: tx.createdAt,
        });
      }
    } else if (tx.type === "refund") {
      if (!refundedSaleIdsInPeriod.value.has(tx.relatedTransactionId)) {
        refundsAmount += Number(tx.amount || 0);
        refundsTxs.push({
          uuid: tx.uuid,
          description: `${formatDate(tx.createdAt)} - ${tx.description || "Reembolso / Devolución"}`,
          amount: -Number(tx.amount || 0),
        });
      }
    }
  });

  const catalogSalesTxs = [];
  salesMap.forEach((val) => {
    catalogSalesTxs.push({
      uuid: Math.random().toString(),
      description: `${val.description} (Catálogo)`,
      amount: val.amount,
      detail: `Unidades vendidas: ${val.quantity} unidades | Promedio: ${formatCurrency(val.amount / val.quantity)} c/u`,
    });
  });

  // Agrupar en subcategorías de sales_revenue
  if (catalogSalesTxs.length > 0) {
    result.sales_revenue.push({
      key: "catalog_sales",
      name: "Ventas por Producto (Catálogo)",
      amount: catalogSalesTxs.reduce((sum, t) => sum + t.amount, 0),
      txs: catalogSalesTxs.sort((a, b) => b.amount - a.amount),
    });
  }
  if (generalSalesTxs.length > 0) {
    result.sales_revenue.push({
      key: "general_sales",
      name: "Ventas Generales (Caja Rápida / Sin Detalle)",
      amount: ventasGeneralesAmount,
      txs: generalSalesTxs
        .map((tx) => ({
          uuid: tx.uuid,
          description: `${formatDate(tx.createdAt)} - ${tx.description}`,
          amount: tx.amount,
        }))
        .sort((a, b) => b.amount - a.amount),
    });
  }
  if (packagingRevenueAmount > 0) {
    result.sales_revenue.push({
      key: "packaging_revenue",
      name: "Cobro por Envases y Empaques",
      amount: packagingRevenueAmount,
      txs: packagingRevenueTxs,
    });
  }
  if (deliveryRevenueAmount > 0) {
    result.sales_revenue.push({
      key: "delivery_revenue",
      name: "Cobro por Servicio de Envío",
      amount: deliveryRevenueAmount,
      txs: deliveryRevenueTxs,
    });
  }
  if (refundsAmount > 0) {
    result.sales_revenue.push({
      key: "refunds",
      name: "Reembolsos y Devoluciones de Ventas",
      amount: -refundsAmount,
      txs: refundsTxs,
    });
  }

  // --- 2. AGRUPACIÓN DE COSTOS DE VENTAS (cogs) ---
  const cogsMap = new Map();
  let totalCogsMaterialsVendidos = 0;

  transactions.value.forEach((tx) => {
    if (isActiveIncomeSale(tx) && Array.isArray(tx.items)) {
      tx.items.forEach((item) => {
        const quantity = Number(item.quantity || 0);
        if (!quantity) return;

        const { productId, unitMaterials, unitLabor, unitCif } =
          resolveItemUnitCosts(item);
        if (!productId) return;

        const totalMatCost = unitMaterials * quantity;
        const totalLabCost = unitLabor * quantity;
        const totalCifCost = unitCif * quantity;

        totalCogsMaterialsVendidos += totalMatCost;

        if (totalMatCost > 0 || totalLabCost > 0 || totalCifCost > 0) {
          const key = `${productId}_${item.description || "Producto"}`;
          if (cogsMap.has(key)) {
            const existing = cogsMap.get(key);
            existing.quantity += quantity;
            existing.totalMatCost += totalMatCost;
            existing.totalLabCost += totalLabCost;
            existing.totalCifCost += totalCifCost;
          } else {
            cogsMap.set(key, {
              description: item.description || "Producto sin nombre",
              quantity,
              unitMaterials,
              unitLabor,
              unitCif,
              totalMatCost,
              totalLabCost,
              totalCifCost,
            });
          }
        }
      });
    }
  });

  const isFallback = totalCogsMaterialsVendidos === 0;

  // Generar txs para cogs_materials
  const materialsTxs = [];
  if (!isFallback) {
    cogsMap.forEach((val, key) => {
      if (val.totalMatCost > 0) {
        materialsTxs.push({
          uuid: `${key}_mat`,
          description: val.description,
          amount: val.totalMatCost,
          detail: `Consumo: ${val.quantity} unidades x ${formatCurrency(val.unitMaterials)} c/u de insumos`,
        });
      }
    });
  } else {
    transactions.value.forEach((tx) => {
      if (isStatementExpense(tx)) {
        const lineKey = tx.statementLine || classifyStatementLine(tx);
        if (lineKey === "cogs_materials") {
          materialsTxs.push({
            uuid: tx.uuid,
            description: `${formatDate(tx.createdAt)} - ${tx.description}`,
            amount: Number(tx.amount || 0),
          });
        }
      }
    });
  }

  // Generar txs para cogs_labor
  const laborTxs = [];
  if (!isFallback) {
    cogsMap.forEach((val, key) => {
      if (val.totalLabCost > 0) {
        laborTxs.push({
          uuid: `${key}_lab`,
          description: val.description,
          amount: val.totalLabCost,
          detail: `Consumo: ${val.quantity} unidades x ${formatCurrency(val.unitLabor)} c/u destajo MOD`,
        });
      }
    });
    // Agregar egresos reales de mano de obra de producción
    transactions.value.forEach((tx) => {
      if (isStatementExpense(tx)) {
        const lineKey = tx.statementLine || classifyStatementLine(tx);
        const amount = Number(tx.amount || 0);
        if (lineKey === "cogs_labor") {
          laborTxs.push({
            uuid: tx.uuid,
            description: `${formatDate(tx.createdAt)} - Mano de Obra: ${tx.description}`,
            amount: amount,
            detail: "Egreso por mano de obra / planilla de producción",
          });
        }
      }
    });
  } else {
    transactions.value.forEach((tx) => {
      if (isStatementExpense(tx)) {
        const lineKey = tx.statementLine || classifyStatementLine(tx);
        if (lineKey === "cogs_labor") {
          laborTxs.push({
            uuid: tx.uuid,
            description: `${formatDate(tx.createdAt)} - ${tx.description}`,
            amount: Number(tx.amount || 0),
          });
        }
      }
    });
  }

  // Generar txs para cogs_cif (Costos Indirectos de Producción)
  const cifTxs = [];
  if (!isFallback) {
    cogsMap.forEach((val, key) => {
      if (val.totalCifCost > 0) {
        cifTxs.push({
          uuid: `${key}_cif`,
          description: val.description,
          amount: val.totalCifCost,
          detail: `Consumo: ${val.quantity} unidades x ${formatCurrency(val.unitCif)} c/u de CIF unitario`,
        });
      }
    });
  }
  transactions.value.forEach((tx) => {
    if (isStatementExpense(tx)) {
      const lineKey = tx.statementLine || classifyStatementLine(tx);
      const amount = Number(tx.amount || 0);
      if (lineKey === "cogs_cif") {
        cifTxs.push({
          uuid: tx.uuid,
          description: `${formatDate(tx.createdAt)} - ${tx.description}`,
          amount: amount,
          detail: "Costos indirectos de producción de taller registrados",
        });
      } else if (lineKey === "mixed" && Array.isArray(tx.splits)) {
        tx.splits.forEach((split) => {
          if (split.bucket === "MANUFACTURING_OH") {
            cifTxs.push({
              uuid: `${tx.uuid}_cif_split`,
              description: `${formatDate(tx.createdAt)} - Prorrateo: ${tx.description}`,
              amount: Number(split.amount || 0),
              detail: "Costos indirectos de taller (prorrateados)",
            });
          }
        });
      }
    }
  });

  // Agrupar en subcategorías de cogs
  result.cogs = [
    {
      key: "cogs_materials",
      name: "Insumos y Materiales de lo Vendido",
      amount: lines.value.cogs_materials,
      txs: materialsTxs.sort((a, b) => b.amount - a.amount),
    },
    {
      key: "cogs_labor",
      name: "Mano de Obra Directa (Destajo)",
      amount: lines.value.cogs_labor,
      txs: laborTxs.sort((a, b) => b.amount - a.amount),
    },
    {
      key: "cogs_cif",
      name: "Costos Indirectos de Producción (CIF)",
      amount: lines.value.cogs_cif,
      txs: cifTxs.sort((a, b) => b.amount - a.amount),
    },
  ];

  // --- 3. AGRUPACIÓN DE EGRESOS POR SUBCATEGORÍA (Doble Nivel Jerárquico) ---
  const groupExpenseBySubcategory = (txList) => {
    const subcatGroups = {}; // { [subcatKey]: { key, name, amount, txs: [] } }

    txList.forEach((tx) => {
      const subcat = getDynamicSubcategory(tx);
      const amount = Number(tx.amount || 0);

      if (!subcatGroups[subcat]) {
        subcatGroups[subcat] = {
          key: subcat,
          name: formatSubcategoryName(subcat, tx.category),
          amount: 0,
          txs: [],
        };
      }

      subcatGroups[subcat].amount += amount;
      subcatGroups[subcat].txs.push(tx);
    });

    // Convertir a lista y ordenar por monto desc
    return Object.values(subcatGroups).sort((a, b) => b.amount - a.amount);
  };

  // Agrupar egresos individuales por su statementLine
  const opexFixedTxs = [];
  const opexSalesTxs = [];
  const depreciationTxs = [];
  const inventoryShrinkageTxs = [];
  const badDebtTxs = [];
  const financialTxs = [];
  const taxTxs = [];

  transactions.value.forEach((tx) => {
    if (isStatementExpense(tx)) {
      const lineKey = tx.statementLine || classifyStatementLine(tx);

      if (lineKey === "mixed" && Array.isArray(tx.splits)) {
        tx.splits.forEach((split) => {
          const splitCopy = { ...tx, amount: split.amount };
          if (split.bucket === "MANUFACTURING_OH") {
            splitCopy.category = "materials/CIF (prorrateo)";
          } else if (split.bucket === "OVERHEAD") {
            splitCopy.subcategory = "mixed_overhead";
            opexFixedTxs.push(splitCopy);
          }
        });
      } else if (
        lineKey === "cogs_materials" ||
        lineKey === "cogs_labor" ||
        lineKey === "cogs_cif"
      ) {
        // Procesado en el bloque de COGS
      } else if (lineKey === "opex_fixed") {
        opexFixedTxs.push(tx);
      } else if (lineKey === "opex_sales") {
        opexSalesTxs.push(tx);
      } else if (lineKey === "depreciation") {
        depreciationTxs.push(tx);
      } else if (lineKey === "inventory_shrinkage") {
        inventoryShrinkageTxs.push(tx);
      } else if (lineKey === "opex_bad_debt") {
        badDebtTxs.push(tx);
      } else if (lineKey === "financial") {
        financialTxs.push(tx);
      } else if (lineKey === "tax") {
        taxTxs.push(tx);
      }
    } else if (isActiveIncomeSale(tx) && tx.packagingCost > 0) {
      // Agregar costo de envases virtuales a los gastos de ventas
      opexSalesTxs.push({
        uuid: `${tx.uuid}_pkg`,
        description: `Envases: ${tx.description || "Pedido Delivery"}`,
        subcategory: "delivery_packaging_used",
        amount: tx.packagingCost,
        createdAt: tx.createdAt,
      });
    }
  });

  // Agrupar
  result.opex_fixed = groupExpenseBySubcategory(opexFixedTxs);
  result.opex_sales = groupExpenseBySubcategory(opexSalesTxs);
  result.depreciation = groupExpenseBySubcategory(depreciationTxs);
  result.inventory_shrinkage = groupExpenseBySubcategory(inventoryShrinkageTxs);
  result.opex_bad_debt = groupExpenseBySubcategory(badDebtTxs);
  result.financial = groupExpenseBySubcategory(financialTxs);
  result.tax = groupExpenseBySubcategory(taxTxs);

  return result;
});

// ==========================================
// CARGA Y RANGO DE FECHAS
// ==========================================

const selectRangeOption = (value) => {
  selectedRangeOption.value = value;
  calculateDates();
};

const calculateDates = () => {
  const today = new Date();
  let start, end;

  if (selectedRangeOption.value === "this_month") {
    start = new Date(today.getFullYear(), today.getMonth(), 1);
    end = new Date(
      today.getFullYear(),
      today.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
  } else if (selectedRangeOption.value === "last_month") {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    end = new Date(today.getFullYear(), today.getMonth(), 0, 23, 59, 59, 999);
  } else if (selectedRangeOption.value === "last_30d") {
    start = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    end = new Date();
    end.setHours(23, 59, 59, 999);
  }

  if (selectedRangeOption.value !== "custom") {
    customStartDate.value = start.toISOString().split("T")[0];
    customEndDate.value = end.toISOString().split("T")[0];
  }
};

const fetchOverdueReceivables = async () => {
  const businessId = route.params.businessId;
  if (!businessId) return;
  try {
    const q = query(
      collection(db, "businesses", businessId, "transactions"),
      where("type", "==", "income"),
      where("paymentStatus", "in", ["pending", "partial"]),
    );
    const snap = await getDocs(q);
    const now = Date.now();
    const list = [];
    snap.forEach((docSnap) => {
      const tx = { uuid: docSnap.id, ...docSnap.data() };
      if (isCashAdjustmentTransaction(tx) || tx.status === "refunded" || tx.paymentStatus === "written_off") return;
      const calc = calculatePaymentStatus(tx);
      if (calc.balance <= 0) return;
      const refDate = tx.promisedPaymentDate?.toDate
        ? tx.promisedPaymentDate.toDate()
        : tx.promisedPaymentDate
          ? new Date(tx.promisedPaymentDate)
          : tx.createdAt?.toDate
            ? tx.createdAt.toDate()
            : tx.date?.toDate
              ? tx.date.toDate()
              : new Date(tx.createdAt || tx.date || now);
      const daysOverdue = Math.floor((now - refDate.getTime()) / (1000 * 60 * 60 * 24));
      if (daysOverdue > 30) {
        list.push({ ...tx, ...calc, daysOverdue });
      }
    });
    overdueReceivables.value = list;
  } catch (err) {
    console.warn("Error verificando cuentas por cobrar vencidas:", err);
  }
};

const fetchTransactionsData = async () => {
  if (!customStartDate.value || !customEndDate.value) return;

  try {
    isLoading.value = true;
    const start = new Date(customStartDate.value + "T00:00:00");
    const end = new Date(customEndDate.value + "T23:59:59.999");

    const [result] = await Promise.all([
      getTransactionsRange(start, end),
      inventoryStore.getItemsInInventory(),
      fetchOverdueReceivables(),
      fetchProjection(currentPeriodKey.value),
    ]);
    transactions.value = result || [];
    console.log(
      `${transactions.value.length} transacciones cargadas para P&L y ${inventoryStore.allItemsInInventory.value.length} productos del inventario.`,
    );
  } catch (error) {
    console.error("Error cargando transacciones para P&L:", error);
    transactions.value = [];
  } finally {
    isLoading.value = false;
  }
};

const handleKeydown = (e) => {
  if (e.key !== "Escape") return;
  if (showUncostedModal.value) {
    showUncostedModal.value = false;
    return;
  }
  if (showProjectionModal.value) {
    showProjectionModal.value = false;
    return;
  }
  if (activeLineDetails.value !== null) {
    activeLineDetails.value = null;
  }
};

// Observar rangos para recargar
watch(selectedRangeOption, () => {
  if (selectedRangeOption.value !== "custom") {
    fetchTransactionsData();
  }
});

watch([customStartDate, customEndDate], () => {
  fetchTransactionsData();
});

onMounted(() => {
  window.addEventListener("keydown", handleKeydown);
  calculateDates();
  fetchTransactionsData();
});

onUnmounted(() => {
  window.removeEventListener("keydown", handleKeydown);
});
</script>
