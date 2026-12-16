<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
      <div>
        <button
          type="button"
          @click="goBack"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Volver</span>
        </button>

        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]">
            Cuentas y Saldos
          </h1>
          <span
            v-if="hasOpening"
            class="bg-wala-in-soft text-wala-in rounded-full px-2.5 py-0.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-wala-in" aria-hidden="true"></span>
            Día aperturado
          </span>
          <span
            v-else
            class="bg-wala-highlight text-wala-ink rounded-full px-2.5 py-0.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-wala-primary" aria-hidden="true"></span>
            Sin apertura
          </span>
        </div>

        <p class="text-xs sm:text-sm text-wala-ink-muted mt-1">
          Liquidez disponible y movimientos de dinero real de hoy
        </p>
      </div>

      <button
        type="button"
        @click="refreshData"
        :disabled="isRefreshing"
        class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors self-start sm:self-auto disabled:opacity-50 wala-focus"
      >
        <Refresh
          :class="['w-4 h-4 text-wala-ink-muted', isRefreshing && 'wala-spin']"
        />
        <span>{{ isRefreshing ? "Actualizando..." : "Actualizar" }}</span>
      </button>
    </header>

    <!-- Estado de Carga -->
    <div v-if="isLoading" class="space-y-5">
      <AppSkeleton variant="card" />
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
        <AppSkeleton variant="card" />
        <AppSkeleton variant="card" />
      </div>
      <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-6">
        <AppSkeleton variant="rows" :rows="4" />
      </div>
    </div>

    <div v-else class="space-y-5">
      <!-- Banda KPI Consolidada -->
      <section
        class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-wala-divider"
      >
        <!-- Bloque protagonista -->
        <button
          type="button"
          @click="selectedTab = 'all'"
          class="lg:col-span-5 p-5 sm:p-6 text-left hover:bg-wala-paper/50 transition-colors wala-focus"
        >
          <div class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted inline-flex items-center gap-1.5">
            <Wallet class="w-4 h-4" />
            <span>SALDO CONSOLIDADO</span>
          </div>

          <div class="font-display text-3xl sm:text-4xl font-extrabold text-wala-ink tabular-nums mt-1">
            S/ {{ saldoActual.toFixed(2) }}
          </div>

          <p class="font-mono text-xs text-wala-ink-muted tabular-nums mt-1">
            Apertura: S/ {{ saldoInicial.toFixed(2) }}
          </p>

          <!-- Barra de composición de liquidez -->
          <div v-if="saldoActual > 0" class="mt-3">
            <div class="h-2 rounded-full bg-wala-muted overflow-hidden flex">
              <div
                v-if="cashCompositionPct > 0"
                class="bg-wala-in h-full transition-all"
                :style="{ width: `${cashCompositionPct}%` }"
              ></div>
              <div
                v-if="bankCompositionPct > 0"
                class="bg-wala-system h-full transition-all"
                :style="{ width: `${bankCompositionPct}%` }"
              ></div>
              <div
                v-if="showDetractionAccount && detractionCompositionPct > 0"
                class="bg-wala-ink h-full transition-all"
                :style="{ width: `${detractionCompositionPct}%` }"
              ></div>
            </div>
            <p class="font-mono text-xs text-wala-ink-muted tabular-nums mt-2">
              Efectivo {{ Math.round(cashCompositionPct) }}% · Digital {{ Math.round(bankCompositionPct) }}%<template v-if="showDetractionAccount && detractionCompositionPct > 0"> · Detracciones {{ Math.round(detractionCompositionPct) }}%</template>
            </p>
          </div>
        </button>

        <!-- Resumen operativo de hoy -->
        <div class="lg:col-span-7 grid grid-cols-3 divide-x divide-wala-divider">
          <div class="p-4 sm:p-6 flex flex-col justify-center">
            <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              INGRESOS HOY
            </p>
            <p class="font-display text-lg sm:text-2xl font-extrabold text-wala-in tabular-nums mt-1">
              +S/ {{ totalIngresos.toFixed(2) }}
            </p>
          </div>

          <div class="p-4 sm:p-6 flex flex-col justify-center">
            <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              SALIDAS HOY
            </p>
            <p class="font-display text-lg sm:text-2xl font-extrabold text-wala-out tabular-nums mt-1">
              -S/ {{ totalEgresos.toFixed(2) }}
            </p>
          </div>

          <div class="p-4 sm:p-6 flex flex-col justify-center">
            <p class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              RESULTADO NETO
            </p>
            <p
              :class="[
                'font-display text-lg sm:text-2xl font-extrabold tabular-nums mt-1',
                resultadoOperacional >= 0 ? 'text-wala-in' : 'text-wala-out',
              ]"
            >
              {{ resultadoOperacional >= 0 ? "+" : "-" }}S/ {{ Math.abs(resultadoOperacional).toFixed(2) }}
            </p>
          </div>
        </div>
      </section>

      <!-- Grid de Cuentas: Cash, Bank & Detracciones -->
      <section
        :class="[
          'grid gap-4 sm:gap-5',
          showDetractionAccount
            ? 'grid-cols-1 md:grid-cols-3'
            : 'grid-cols-1 md:grid-cols-2',
        ]"
      >
        <!-- Card 1: EFECTIVO (CASH) -->
        <button
          type="button"
          @click="selectedTab = selectedTab === 'cash' ? 'all' : 'cash'"
          :class="[
            'rounded-xl p-5 text-left transition-colors cursor-pointer wala-focus',
            selectedTab === 'cash'
              ? 'bg-wala-paper border-2 border-wala-in'
              : 'bg-wala-surface border border-wala-divider hover:bg-wala-paper/70',
          ]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <Coins class="w-5 h-5 text-wala-in shrink-0" />
              <h3 class="font-display text-base font-bold text-wala-ink truncate">
                Efectivo en Caja
              </h3>
            </div>
            <span
              v-if="selectedTab === 'cash'"
              class="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-wala-in-soft text-wala-in shrink-0"
            >
              Filtrado ×
            </span>
            <span
              v-else-if="saldoActual > 0"
              class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0"
            >
              {{ Math.round(cashCompositionPct) }}%
            </span>
          </div>

          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums mt-2">
            S/ {{ saldoActualCash.toFixed(2) }}
          </p>

          <div class="border-t border-wala-divider pt-3.5 mt-4 grid grid-cols-3 divide-x divide-wala-divider">
            <div class="pr-2">
              <p class="text-xs text-wala-ink-muted">Apertura</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-ink tabular-nums mt-0.5">
                S/ {{ openingCash.toFixed(2) }}
              </p>
            </div>
            <div class="pl-3 pr-2">
              <p class="text-xs text-wala-ink-muted">Entradas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-in tabular-nums mt-0.5">
                +S/ {{ cashIncomeTotal.toFixed(2) }}
              </p>
            </div>
            <div class="pl-3">
              <p class="text-xs text-wala-ink-muted">Salidas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-out tabular-nums mt-0.5">
                -S/ {{ cashExpenseTotal.toFixed(2) }}
              </p>
            </div>
          </div>
        </button>

        <!-- Card 2: BANCOS / DIGITAL (BANK) -->
        <button
          type="button"
          @click="selectedTab = selectedTab === 'bank' ? 'all' : 'bank'"
          :class="[
            'rounded-xl p-5 text-left transition-colors cursor-pointer wala-focus',
            selectedTab === 'bank'
              ? 'bg-wala-paper border-2 border-wala-system'
              : 'bg-wala-surface border border-wala-divider hover:bg-wala-paper/70',
          ]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <SmartphoneDevice class="w-5 h-5 text-wala-system shrink-0" />
              <h3 class="font-display text-base font-bold text-wala-ink truncate">
                Bancos y Digital
              </h3>
            </div>
            <span
              v-if="selectedTab === 'bank'"
              class="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-wala-system-soft text-wala-system shrink-0"
            >
              Filtrado ×
            </span>
            <span
              v-else-if="saldoActual > 0"
              class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0"
            >
              {{ Math.round(bankCompositionPct) }}%
            </span>
          </div>

          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums mt-2">
            S/ {{ saldoActualBank.toFixed(2) }}
          </p>

          <div class="border-t border-wala-divider pt-3.5 mt-4 grid grid-cols-3 divide-x divide-wala-divider">
            <div class="pr-2">
              <p class="text-xs text-wala-ink-muted">Apertura</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-ink tabular-nums mt-0.5">
                S/ {{ openingBank.toFixed(2) }}
              </p>
            </div>
            <div class="pl-3 pr-2">
              <p class="text-xs text-wala-ink-muted">Entradas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-in tabular-nums mt-0.5">
                +S/ {{ bankIncomeTotal.toFixed(2) }}
              </p>
            </div>
            <div class="pl-3">
              <p class="text-xs text-wala-ink-muted">Salidas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-out tabular-nums mt-0.5">
                -S/ {{ bankExpenseTotal.toFixed(2) }}
              </p>
            </div>
          </div>
        </button>

        <!-- Card 3: CUENTA DE DETRACCIONES (DETRACTION) -->
        <button
          v-if="showDetractionAccount"
          type="button"
          @click="selectedTab = selectedTab === 'detraction' ? 'all' : 'detraction'"
          :class="[
            'rounded-xl p-5 text-left transition-colors cursor-pointer wala-focus',
            selectedTab === 'detraction'
              ? 'bg-wala-paper border-2 border-wala-ink'
              : 'bg-wala-surface border border-wala-divider hover:bg-wala-paper/70',
          ]"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <ShieldCheck class="w-5 h-5 text-wala-ink shrink-0" />
              <h3 class="font-display text-base font-bold text-wala-ink truncate">
                Cuenta Detracciones
              </h3>
            </div>
            <span
              v-if="selectedTab === 'detraction'"
              class="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-wala-highlight text-wala-ink shrink-0"
            >
              Filtrado ×
            </span>
            <span
              v-else-if="saldoActual > 0"
              class="font-mono text-xs text-wala-ink-muted tabular-nums shrink-0"
            >
              {{ Math.round(detractionCompositionPct) }}%
            </span>
          </div>

          <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums mt-2">
            S/ {{ saldoActualDetraction.toFixed(2) }}
          </p>

          <div class="border-t border-wala-divider pt-3.5 mt-4 grid grid-cols-3 divide-x divide-wala-divider">
            <div class="pr-2">
              <p class="text-xs text-wala-ink-muted">Apertura</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-ink tabular-nums mt-0.5">
                S/ 0.00
              </p>
            </div>
            <div class="pl-3 pr-2">
              <p class="text-xs text-wala-ink-muted">Entradas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-in tabular-nums mt-0.5">
                +S/ {{ detractionIncomeTotal.toFixed(2) }}
              </p>
            </div>
            <div class="pl-3">
              <p class="text-xs text-wala-ink-muted">Salidas</p>
              <p class="font-mono text-xs sm:text-sm font-semibold text-wala-out tabular-nums mt-0.5">
                -S/ {{ detractionExpenseTotal.toFixed(2) }}
              </p>
            </div>
          </div>
        </button>
      </section>

      <!-- TODO(cashflow-projection): Oculto temporalmente hasta definir y sustentar el modelo de flujo semanal y pagos fijos
      <div class="bg-white rounded-2xl border border-indigo-200 shadow-sm p-4 sm:p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold uppercase">
                Planificación · {{ currentMonthKey }}
              </span>
              <h2 class="text-lg font-bold text-gray-900">Flujo Semanal y Pagos Fijos del Mes</h2>
            </div>
            <p class="text-xs text-gray-500 mt-0.5">
              Registra tus compromisos fijos (alquiler, servicios, sueldos) y proyecta tu liquidez de los próximos 7 días.
            </p>
          </div>
          <button
            type="button"
            @click="openRecurringModal"
            class="px-3.5 py-2 rounded-xl border border-indigo-600 text-indigo-600 bg-white hover:bg-indigo-600 hover:text-white text-xs font-bold transition-all self-start sm:self-auto"
          >
            + Agregar pago fijo
          </button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="space-y-2.5">
            <h3 class="text-xs font-bold uppercase tracking-wider text-gray-500">
              Compromisos Fijos ({{ recurringPayments.length }})
            </h3>
            <div
              v-if="recurringPayments.length === 0"
              class="rounded-xl border border-dashed border-gray-200 p-5 text-center text-xs text-gray-400"
            >
              Aún no agregas pagos fijos mensuales. Usa "+ Agregar pago fijo" para empezar.
            </div>
            <div v-else class="space-y-2 max-h-64 overflow-y-auto pr-1">
              <div
                v-for="item in recurringPayments"
                :key="item.uuid"
                class="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 bg-gray-50/50"
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <span class="text-sm font-bold text-gray-900 truncate">{{ item.title }}</span>
                    <span
                      :class="[
                        'px-2 py-0.5 rounded-md text-[10px] font-bold',
                        item.lastPaidPeriod === currentMonthKey
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800',
                      ]"
                    >
                      {{ item.lastPaidPeriod === currentMonthKey ? 'Pagado este mes' : `Vence día ${item.dueDay}` }}
                    </span>
                  </div>
                  <p class="text-xs text-gray-500 tabular-nums">
                    Monto ref.: S/ {{ Number(item.expectedAmount || 0).toFixed(2) }}
                  </p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button
                    v-if="item.lastPaidPeriod !== currentMonthKey"
                    type="button"
                    @click="payRecurringItem(item)"
                    class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                  >
                    Registrar pago
                  </button>
                  <button
                    type="button"
                    @click="removeRecurringItem(item.uuid)"
                    class="p-1.5 text-gray-400 hover:text-rose-600 text-xs font-bold"
                    title="Eliminar compromiso"
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div class="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 space-y-3">
            <h3 class="text-xs font-bold uppercase tracking-wider text-gray-600">
              Proyección de Liquidez (Próximos 7 Días)
            </h3>
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label class="block text-[11px] font-semibold text-gray-600 mb-1">Entradas esperadas 7d (S/)</label>
                <input
                  v-model.number="expectedWeeklyInflow"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  class="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm font-semibold"
                />
              </div>
              <div>
                <label class="block text-[11px] font-semibold text-gray-600 mb-1">Otros egresos 7d (S/)</label>
                <input
                  v-model.number="extraWeeklyOutflow"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  class="w-full px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm font-semibold"
                />
              </div>
            </div>

            <div class="bg-white rounded-xl border border-gray-200 p-3 space-y-1 text-xs">
              <div class="flex justify-between text-gray-600">
                <span>Saldo actual (Caja + Bancos):</span>
                <span class="font-bold tabular-nums">S/ {{ saldoActual.toFixed(2) }}</span>
              </div>
              <div class="flex justify-between text-gray-600">
                <span>Pagos fijos próximos 7 días:</span>
                <span class="font-bold text-rose-600 tabular-nums">-S/ {{ upcoming7dFixedTotal.toFixed(2) }}</span>
              </div>
              <div class="flex justify-between pt-1.5 border-t border-gray-100 text-sm font-extrabold">
                <span>Saldo proyectado 7d:</span>
                <span :class="projected7dBalance < 0 ? 'text-rose-600' : 'text-emerald-700'">
                  S/ {{ projected7dBalance.toFixed(2) }}
                </span>
              </div>
            </div>

            <div
              v-if="projected7dBalance < 0"
              class="rounded-xl bg-rose-50 border border-rose-200 p-3 space-y-2"
            >
              <p class="text-xs font-bold text-rose-800">
                Alerta de déficit proyectado: tus pagos superarían tu caja disponible.
              </p>
              <div class="flex gap-2">
                <input
                  v-model="contingencyNote"
                  type="text"
                  placeholder="Plan de contingencia (ej: cobrar créditos / priorizar)"
                  class="flex-1 px-2.5 py-1.5 text-xs bg-white border border-rose-200 rounded-lg"
                />
                <button
                  type="button"
                  @click="saveContingencyNote"
                  class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      -->

      <!-- Movimientos de Cuenta (Libro Editorial Limpio) -->
      <section class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-6 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-wala-divider">
          <div>
            <div class="flex items-baseline gap-2.5">
              <h2 class="font-display text-base sm:text-lg font-bold text-wala-ink">
                Movimientos de Cuenta
              </h2>
              <span class="font-mono text-xs text-wala-ink-muted tabular-nums">
                {{ filteredTransactions.length }} reg.
              </span>
            </div>
            <p class="text-xs text-wala-ink-muted mt-0.5">
              Transacciones que aumentaron o disminuyeron el dinero real en cuentas
            </p>
          </div>

          <!-- Control segmentado de pestañas -->
          <div class="bg-wala-paper border border-wala-divider rounded-xl p-1 inline-flex flex-wrap gap-1 self-start sm:self-auto">
            <button
              type="button"
              @click="selectedTab = 'all'"
              :class="[
                'rounded-lg px-3 min-h-[36px] text-xs inline-flex items-center gap-1.5 transition-colors wala-focus',
                selectedTab === 'all'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
              ]"
            >
              <span>Todas</span>
            </button>

            <button
              type="button"
              @click="selectedTab = 'cash'"
              :class="[
                'rounded-lg px-3 min-h-[36px] text-xs inline-flex items-center gap-1.5 transition-colors wala-focus',
                selectedTab === 'cash'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
              ]"
            >
              <Coins class="w-3.5 h-3.5" />
              <span>Efectivo</span>
              <span class="font-mono tabular-nums opacity-80">({{ cashTransactionsCount }})</span>
            </button>

            <button
              type="button"
              @click="selectedTab = 'bank'"
              :class="[
                'rounded-lg px-3 min-h-[36px] text-xs inline-flex items-center gap-1.5 transition-colors wala-focus',
                selectedTab === 'bank'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
              ]"
            >
              <SmartphoneDevice class="w-3.5 h-3.5" />
              <span>Bancos / Digital</span>
              <span class="font-mono tabular-nums opacity-80">({{ bankTransactionsCount }})</span>
            </button>

            <button
              v-if="showDetractionAccount"
              type="button"
              @click="selectedTab = 'detraction'"
              :class="[
                'rounded-lg px-3 min-h-[36px] text-xs inline-flex items-center gap-1.5 transition-colors wala-focus',
                selectedTab === 'detraction'
                  ? 'bg-wala-ink text-white font-semibold'
                  : 'text-wala-ink-secondary hover:bg-wala-muted font-medium',
              ]"
            >
              <ShieldCheck class="w-3.5 h-3.5" />
              <span>Detracciones</span>
              <span class="font-mono tabular-nums opacity-80">({{ detractionTransactionsCount }})</span>
            </button>
          </div>
        </div>

        <!-- Lista de transacciones -->
        <div v-if="filteredTransactions.length > 0" class="divide-y divide-wala-divider">
          <component
            v-for="(record, index) in filteredTransactions"
            :is="getRecordComponent(record.type)"
            :key="record.uuid || index"
            :record="record"
            :flat="true"
          />
        </div>

        <!-- Estado vacío -->
        <div
          v-else
          class="py-10 px-4 text-center flex flex-col items-center justify-center space-y-3"
        >
          <div class="doodle-multiply flex justify-center" aria-hidden="true">
            <svg width="108" height="88" viewBox="0 0 220 180" fill="none">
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
          <h4 class="font-display text-base font-bold text-wala-ink">
            Sin movimientos monetarios en esta cuenta hoy
          </h4>
          <p class="text-xs sm:text-sm text-wala-ink-muted max-w-sm">
            Las transacciones con cobros, pagos, ventas pagadas o transferencias se mostrarán aquí cuando se registren.
          </p>
        </div>
      </section>
    </div>

    <!-- TODO(cashflow-projection): Oculto temporalmente hasta definir y sustentar el modelo de flujo semanal y pagos fijos
    <Teleport to="body">
      <div
        v-if="showRecurringModal"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        @click.self="showRecurringModal = false"
      >
        <div class="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
          <div class="flex items-start justify-between">
            <div>
              <h3 class="text-lg font-bold text-gray-900">Agregar Pago Fijo del Mes</h3>
              <p class="text-xs text-gray-500">Alquiler, luz, planilla, préstamos o compromisos recurrentes.</p>
            </div>
            <button type="button" @click="showRecurringModal = false" class="text-gray-400 hover:text-gray-600 px-2 py-1">✕</button>
          </div>
          <div class="space-y-3">
            <div>
              <label class="block text-xs font-semibold text-gray-700 mb-1">Concepto *</label>
              <input v-model="recurringForm.title" type="text" placeholder="Ej: Alquiler de local" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-gray-700 mb-1">Categoría contable</label>
                <select v-model="recurringForm.category" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl">
                  <option value="overhead">Gastos Generales</option>
                  <option value="labor">Personal / Mano de obra</option>
                  <option value="materials">Insumos / Mercadería</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-semibold text-gray-700 mb-1">Día vencimiento (1-31)</label>
                <input v-model.number="recurringForm.dueDay" type="number" min="1" max="31" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold text-gray-700 mb-1">Monto esperado (S/) *</label>
              <input v-model.number="recurringForm.expectedAmount" type="number" step="0.01" min="0" placeholder="0.00" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" @click="showRecurringModal = false" class="px-4 py-2 text-xs font-semibold text-gray-700 border border-gray-200 rounded-xl">Cancelar</button>
            <button
              type="button"
              :disabled="!recurringForm.title.trim() || !(recurringForm.expectedAmount > 0)"
              @click="saveNewRecurring"
              class="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl disabled:opacity-50"
            >
              Guardar compromiso
            </button>
          </div>
        </div>
      </div>
    </Teleport>
    -->
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from "vue";
import { useRouter, useRoute } from "vue-router";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/firebaseInit";
import {
  NavArrowLeft,
  Refresh,
  Wallet,
  Coins,
  SmartphoneDevice,
  ShieldCheck,
} from "@iconoir/vue";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useBusinessStore } from "@/stores/businessStore";
import { useUserStore } from "@/stores/useUserStore";
import { usePlanning } from "@/composables/usePlanning";
import { useToast } from "@/composables/useToast";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";
import CardStandard from "@/components/HistorialRecords/CardStandard.vue";
import CardTransfer from "@/components/HistorialRecords/CardTransfer.vue";
import CardOpening from "@/components/HistorialRecords/CardOpening.vue";
import CardClosure from "@/components/HistorialRecords/CardClosure.vue";
import { calculatePaymentStatus } from "@/utils/paymentCalculator";

const router = useRouter();
const route = useRoute();
const accountsBalanceStore = useAccountsBalanceStore();
const transactionStore = useTransactionStore();
const businessStore = useBusinessStore();
const userStore = useUserStore();
const {
  recurringPayments,
  fetchRecurringPayments,
  createRecurringPayment,
  deleteRecurringPayment,
} = usePlanning();
const { success: toastSuccess, warning: toastWarning } = useToast();

const isLoading = ref(true);
const isRefreshing = ref(false);
const selectedTab = ref("all"); // 'all' | 'cash' | 'bank' | 'detraction'
const showRecurringModal = ref(false);
const recurringForm = ref({ title: "", category: "overhead", dueDay: 15, expectedAmount: 0 });
const expectedWeeklyInflow = ref(0);
const extraWeeklyOutflow = ref(0);
const contingencyNote = ref("");

const currentMonthKey = computed(() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
});

const isCashExpense = (tx) =>
  tx.type === "expense" &&
  tx.isNonCash !== true &&
  tx.account !== "non_cash" &&
  !["adjustment", "inventory_loss", "bad_debt"].includes(tx.category);

const upcoming7dFixedTotal = computed(() => {
  const todayDay = new Date().getDate();
  return recurringPayments.value
    .filter((item) => item.lastPaidPeriod !== currentMonthKey.value)
    .filter((item) => {
      const diff = Number(item.dueDay || 1) - todayDay;
      return diff >= 0 && diff <= 7;
    })
    .reduce((sum, item) => sum + Number(item.expectedAmount || 0), 0);
});

const projected7dBalance = computed(() => {
  return (
    Number(saldoActual.value || 0) +
    Number(expectedWeeklyInflow.value || 0) -
    Number(upcoming7dFixedTotal.value || 0) -
    Number(extraWeeklyOutflow.value || 0)
  );
});

function openRecurringModal() {
  recurringForm.value = { title: "", category: "overhead", dueDay: new Date().getDate(), expectedAmount: 0 };
  showRecurringModal.value = true;
}

async function saveNewRecurring() {
  try {
    await createRecurringPayment(recurringForm.value);
    toastSuccess("Pago fijo agregado al calendario mensual");
    showRecurringModal.value = false;
  } catch (err) {
    toastWarning("No se pudo guardar el pago fijo: " + err.message);
  }
}

async function removeRecurringItem(id) {
  try {
    await deleteRecurringPayment(id);
    toastSuccess("Pago fijo eliminado");
  } catch (err) {
    toastWarning("No se pudo eliminar: " + err.message);
  }
}

function payRecurringItem(item) {
  if (!hasOpening.value) {
    toastWarning("Debes aperturar la caja antes de registrar un pago fijo");
    return;
  }
  const businessId = route.params.businessId || businessStore.business?.id;
  router.push({
    path: `/business/${businessId}/basicAccountingRecordsBook`,
    query: {
      type: "expense",
      category: item.category || "overhead",
      prefillName: item.title,
      prefillAmount: String(item.expectedAmount || 0),
      recurringId: item.uuid,
      recurringPeriod: currentMonthKey.value,
    },
  });
}

async function saveContingencyNote() {
  const businessId = route.params.businessId || businessStore.business?.id;
  if (!businessId) return;
  try {
    await setDoc(
      doc(db, "businesses", businessId, "settings", "businessProfile"),
      { cashContingencyNote: contingencyNote.value.trim(), updatedAt: new Date() },
      { merge: true }
    );
    toastSuccess("Plan de contingencia guardado en tu perfil");
  } catch (err) {
    toastWarning("No se pudo guardar el plan: " + err.message);
  }
}

const goBack = () => {
  router.back();
};

// Helper para obtener el monto pagado / cobrado efectivo
const getEffectiveAmount = (tx, targetAccount = null) => {
  if (tx.type === "payment") {
    return tx.amount || 0;
  }
  if ((tx.type === "income" || tx.type === "expense") && tx.payments) {
    if (tx.payments.length > 0) {
      const initial = tx.payments[0].amount || 0;
      if (tx.type === "income" && tx.isSubjectToDetraction && targetAccount !== "detraction") {
        return tx.netAmount ?? Math.max(0, initial - (tx.detractionAmount || 0));
      }
      return initial;
    }
    return 0; // Crédito sin pago aún
  }
  if (tx.type === "income" && tx.isSubjectToDetraction) {
    if (targetAccount === "detraction") {
      return tx.detractionAmount || 0;
    }
    return tx.netAmount ?? (tx.amount - (tx.detractionAmount || 0));
  }
  return tx.amount || 0;
};

// Estado de apertura
const opening = computed(() => accountsBalanceStore.openingTransaction);
const hasOpening = computed(() => !!opening.value);

const saldoInicial = computed(() => accountsBalanceStore.saldoInicial);
const openingCash = computed(() => {
  if (opening.value) {
    return opening.value.realCashBalance ?? opening.value.expectedCashBalance ?? 0;
  }
  return accountsBalanceStore.saldoInicialCash || 0;
});
const openingBank = computed(() => {
  if (opening.value) {
    return opening.value.realBankBalance ?? opening.value.expectedBankBalance ?? 0;
  }
  return accountsBalanceStore.saldoInicialBank || 0;
});

// Todas las transacciones del store
const allTransactions = computed(() => {
  return transactionStore.transactionsInStore.value || [];
});

// Verificación de rubro Cooperativa Agrícola o existencia de transacciones con detracción
const isCooperativaAgricola = computed(() => {
  const industry = businessStore.business?.industry || userStore.currentBusiness?.industry;
  return industry === "cooperativa_agricola";
});

const hasDetractionTransactions = computed(() => {
  return allTransactions.value.some(
    (tx) =>
      tx.isSubjectToDetraction ||
      tx.account === "detraction" ||
      tx.toAccount === "detraction" ||
      tx.fromAccount === "detraction"
  );
});

const showDetractionAccount = computed(() => {
  return isCooperativaAgricola.value || hasDetractionTransactions.value;
});

// Totales de entradas y salidas en Efectivo
const cashIncomeTotal = computed(() => {
  const txs = allTransactions.value;
  const incomes = txs
    .filter(
      (tx) =>
        tx.type === "income" &&
        tx.account === "cash" &&
        tx.subcategory !== "opening_adjustment",
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx, "cash"), 0);
  const cobros = txs
    .filter(
      (tx) =>
        tx.type === "payment" &&
        tx.account === "cash" &&
        (tx.clientId || tx.clientName),
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersIn = txs
    .filter((tx) => tx.type === "transfer" && tx.toAccount === "cash")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return incomes + cobros + transfersIn;
});

const cashExpenseTotal = computed(() => {
  const txs = allTransactions.value;
  const expenses = txs
    .filter((tx) => isCashExpense(tx) && tx.account === "cash")
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const pagos = txs
    .filter(
      (tx) =>
        tx.type === "payment" &&
        tx.account === "cash" &&
        (tx.supplierId || tx.supplierName),
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersOut = txs
    .filter((tx) => tx.type === "transfer" && tx.fromAccount === "cash")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return expenses + pagos + transfersOut;
});

// Totales de entradas y salidas en Banco
const bankIncomeTotal = computed(() => {
  const txs = allTransactions.value;
  const incomes = txs
    .filter(
      (tx) =>
        tx.type === "income" &&
        tx.account === "bank" &&
        tx.subcategory !== "opening_adjustment",
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx, "bank"), 0);
  const cobros = txs
    .filter(
      (tx) =>
        tx.type === "payment" &&
        tx.account === "bank" &&
        (tx.clientId || tx.clientName),
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersIn = txs
    .filter((tx) => tx.type === "transfer" && tx.toAccount === "bank")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return incomes + cobros + transfersIn;
});

const bankExpenseTotal = computed(() => {
  const txs = allTransactions.value;
  const expenses = txs
    .filter((tx) => isCashExpense(tx) && tx.account === "bank")
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const pagos = txs
    .filter(
      (tx) =>
        tx.type === "payment" &&
        tx.account === "bank" &&
        (tx.supplierId || tx.supplierName),
    )
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersOut = txs
    .filter((tx) => tx.type === "transfer" && tx.fromAccount === "bank")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return expenses + pagos + transfersOut;
});

// Totales de entradas y salidas en Cuenta de Detracciones
const detractionIncomeTotal = computed(() => {
  const txs = allTransactions.value;
  const incomes = txs
    .filter((tx) => tx.type === "income" && tx.isSubjectToDetraction)
    .reduce((sum, tx) => sum + (tx.detractionAmount || 0), 0);
  const directIncomes = txs
    .filter((tx) => tx.type === "income" && tx.account === "detraction" && !tx.isSubjectToDetraction)
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersIn = txs
    .filter((tx) => tx.type === "transfer" && tx.toAccount === "detraction")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return incomes + directIncomes + transfersIn;
});

const detractionExpenseTotal = computed(() => {
  const txs = allTransactions.value;
  const expenses = txs
    .filter((tx) => isCashExpense(tx) && tx.account === "detraction")
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const transfersOut = txs
    .filter((tx) => tx.type === "transfer" && tx.fromAccount === "detraction")
    .reduce((sum, tx) => sum + (tx.amount || 0), 0);
  return expenses + transfersOut;
});

// Saldos actuales
const saldoActualCash = computed(() => {
  if (allTransactions.value.length === 0 && accountsBalanceStore.dailySummary) {
    return accountsBalanceStore.saldoActualCash;
  }
  return openingCash.value + cashIncomeTotal.value - cashExpenseTotal.value;
});

const saldoActualBank = computed(() => {
  if (allTransactions.value.length === 0 && accountsBalanceStore.dailySummary) {
    return accountsBalanceStore.saldoActualBank;
  }
  return openingBank.value + bankIncomeTotal.value - bankExpenseTotal.value;
});

const saldoActualDetraction = computed(() => {
  return detractionIncomeTotal.value - detractionExpenseTotal.value;
});

const saldoActual = computed(() => {
  return (
    saldoActualCash.value +
    saldoActualBank.value +
    (showDetractionAccount.value ? saldoActualDetraction.value : 0)
  );
});

const positiveCompositionTotal = computed(() => {
  const cash = Math.max(0, saldoActualCash.value);
  const bank = Math.max(0, saldoActualBank.value);
  const detraction = showDetractionAccount.value ? Math.max(0, saldoActualDetraction.value) : 0;
  return cash + bank + detraction;
});

const cashCompositionPct = computed(() => {
  if (positiveCompositionTotal.value <= 0) return 0;
  return (Math.max(0, saldoActualCash.value) / positiveCompositionTotal.value) * 100;
});

const bankCompositionPct = computed(() => {
  if (positiveCompositionTotal.value <= 0) return 0;
  return (Math.max(0, saldoActualBank.value) / positiveCompositionTotal.value) * 100;
});

const detractionCompositionPct = computed(() => {
  if (!showDetractionAccount.value || positiveCompositionTotal.value <= 0) return 0;
  return (Math.max(0, saldoActualDetraction.value) / positiveCompositionTotal.value) * 100;
});

const totalIngresos = computed(() => {
  const txs = allTransactions.value;
  if (txs.length === 0 && accountsBalanceStore.dailySummary) {
    return accountsBalanceStore.totalIngresos;
  }
  const incomes = txs
    .filter((tx) => tx.type === "income" && tx.category !== "adjustment")
    .reduce((sum, tx) => sum + (tx.isSubjectToDetraction ? (tx.amount || 0) : getEffectiveAmount(tx)), 0);
  const cobros = txs
    .filter((tx) => tx.type === "payment" && (tx.clientId || tx.clientName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  return incomes + cobros;
});

const totalEgresos = computed(() => {
  const txs = allTransactions.value;
  if (txs.length === 0 && accountsBalanceStore.dailySummary) {
    return accountsBalanceStore.totalEgresos;
  }
  const expenses = txs
    .filter(isCashExpense)
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  const pagos = txs
    .filter((tx) => tx.type === "payment" && (tx.supplierId || tx.supplierName))
    .reduce((sum, tx) => sum + getEffectiveAmount(tx), 0);
  return expenses + pagos;
});

const resultadoOperacional = computed(() => {
  return totalIngresos.value - totalEgresos.value;
});

// Filtro de si una transacción afecta a Cash
const affectsCash = (tx) => {
  if (tx.type === "opening") return (tx.realCashBalance || 0) > 0;
  if (tx.type === "transfer") return tx.fromAccount === "cash" || tx.toAccount === "cash";
  if (tx.type === "payment") return tx.account === "cash" && (tx.amount || 0) > 0;
  if (tx.type === "income" || tx.type === "expense") {
    return tx.account === "cash" && getEffectiveAmount(tx, "cash") > 0;
  }
  return false;
};

// Filtro de si una transacción afecta a Bank
const affectsBank = (tx) => {
  if (tx.type === "opening") return (tx.realBankBalance || 0) > 0;
  if (tx.type === "transfer") return tx.fromAccount === "bank" || tx.toAccount === "bank";
  if (tx.type === "payment") return tx.account === "bank" && (tx.amount || 0) > 0;
  if (tx.type === "income" || tx.type === "expense") {
    return tx.account === "bank" && getEffectiveAmount(tx, "bank") > 0;
  }
  return false;
};

// Filtro de si una transacción afecta a Detracción
const affectsDetraction = (tx) => {
  if (tx.isSubjectToDetraction && (tx.detractionAmount || 0) > 0) return true;
  if (tx.account === "detraction" && getEffectiveAmount(tx) > 0) return true;
  if (tx.type === "transfer" && (tx.fromAccount === "detraction" || tx.toAccount === "detraction")) return true;
  return false;
};

// Conteo de transacciones por cuenta
const cashTransactionsCount = computed(() => {
  return allTransactions.value.filter(affectsCash).length;
});

const bankTransactionsCount = computed(() => {
  return allTransactions.value.filter(affectsBank).length;
});

const detractionTransactionsCount = computed(() => {
  return allTransactions.value.filter(affectsDetraction).length;
});

// Transacciones filtradas según la pestaña seleccionada
const filteredTransactions = computed(() => {
  const all = allTransactions.value;
  const closure = all.find((tx) => tx.type === "closure");
  const openingTx = all.find((tx) => tx.type === "opening");

  const middle = all
    .filter(
      (tx) =>
        tx.type !== "closure" &&
        tx.type !== "opening" &&
        tx.category !== "adjustment" &&
        tx.isNonCash !== true &&
        tx.account !== "non_cash" &&
        !["inventory_loss", "bad_debt"].includes(tx.category)
    )
    .filter((tx) => {
      if (selectedTab.value === "cash") return affectsCash(tx);
      if (selectedTab.value === "bank") return affectsBank(tx);
      if (selectedTab.value === "detraction") return affectsDetraction(tx);
      return affectsCash(tx) || affectsBank(tx) || affectsDetraction(tx);
    })
    .map((tx) => {
      if (tx.type === "income") {
        return {
          ...tx,
          ...calculatePaymentStatus(tx),
        };
      }
      return tx;
    })
    .sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });

  const result = [];
  if (closure && (selectedTab.value === "all" || affectsCash(closure) || affectsBank(closure))) {
    result.push(closure);
  }
  result.push(...middle);
  if (openingTx && (selectedTab.value === "all" || (selectedTab.value === "cash" && affectsCash(openingTx)) || (selectedTab.value === "bank" && affectsBank(openingTx)))) {
    result.push(openingTx);
  }

  return result;
});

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

const loadData = async () => {
  try {
    await Promise.all([
      accountsBalanceStore.loadFromDailySummary(),
      transactionStore.getTransactionsToday(),
      // TODO(cashflow-projection): Oculto temporalmente hasta definir y sustentar el modelo de flujo semanal y pagos fijos
      // fetchRecurringPayments(),
    ]);
    // TODO(cashflow-projection): Oculto temporalmente hasta definir y sustentar el modelo de flujo semanal y pagos fijos
    // const bId = route.params.businessId || businessStore.business?.id;
    // if (bId) {
    //   const pSnap = await getDoc(doc(db, "businesses", bId, "settings", "businessProfile")).catch(() => null);
    //   if (pSnap?.exists() && pSnap.data()?.cashContingencyNote) {
    //     contingencyNote.value = pSnap.data().cashContingencyNote;
    //   }
    // }
  } catch (error) {
    console.error("Error cargando datos de cuentas:", error);
  } finally {
    isLoading.value = false;
  }
};

const refreshData = async () => {
  isRefreshing.value = true;
  try {
    await accountsBalanceStore.forceReloadSummary();
    await transactionStore.getTransactionsToday();
  } catch (error) {
    console.error("Error refrescando datos:", error);
  } finally {
    isRefreshing.value = false;
  }
};

onMounted(async () => {
  accountsBalanceStore.startDailySummaryListener();
  await loadData();
});

onBeforeUnmount(() => {
  accountsBalanceStore.stopDailySummaryListener();
});
</script>

<style scoped>
/* Transiciones suaves */
</style>
