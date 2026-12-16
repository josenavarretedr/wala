<template>
  <div class="max-w-7xl mx-auto space-y-5 pb-12">
    <!-- Cabecera Editorial -->
    <header class="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-wala-divider">
      <div class="min-w-0 flex-1">
        <button
          type="button"
          @click="goBack"
          class="inline-flex items-center gap-1.5 text-sm font-medium text-wala-ink-secondary hover:text-wala-ink min-h-[44px] px-2 -ml-2 rounded-lg transition-colors wala-focus"
        >
          <NavArrowLeft class="w-4 h-4" />
          <span>Proveedores</span>
        </button>

        <div v-if="loading" class="mt-1 space-y-2">
          <div class="h-8 w-64 max-w-full bg-wala-muted rounded animate-pulse"></div>
          <div class="h-4 w-48 bg-wala-muted rounded animate-pulse"></div>
        </div>

        <template v-else-if="supplier">
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em] truncate">
            {{ supplier.name }}
          </h1>

          <!-- Etiquetas limpias -->
          <div class="flex flex-wrap items-center gap-2 mt-2">
            <span
              v-if="supplier.isPartner"
              class="bg-wala-system-soft text-wala-system rounded-full px-2.5 py-0.5 text-xs font-semibold"
            >
              Socio de Acopio
            </span>
            <span
              v-else
              class="bg-wala-paper border border-wala-divider text-wala-ink-secondary rounded-full px-2.5 py-0.5 text-xs font-medium"
            >
              Proveedor
            </span>

            <span
              v-if="(supplier.pendingBalance || 0) > 0"
              class="bg-wala-out-soft text-wala-out rounded-full px-2.5 py-0.5 text-xs font-semibold"
            >
              Con deuda
            </span>
            <span
              v-else
              class="bg-wala-in-soft text-wala-in rounded-full px-2.5 py-0.5 text-xs font-semibold"
            >
              Al día
            </span>

            <span
              v-if="(supplier.incidentsCount || 0) > 2"
              class="inline-flex items-center gap-1 bg-wala-out-soft text-wala-out rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
            >
              <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
              <span>Confiabilidad baja · {{ supplier.incidentsCount }} incidencias</span>
            </span>
            <span
              v-else-if="(supplier.incidentsCount || 0) > 0"
              class="inline-flex items-center gap-1 bg-wala-highlight text-wala-ink rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
            >
              <WarningTriangle class="w-3.5 h-3.5 shrink-0" />
              <span>{{ supplier.incidentsCount }} {{ supplier.incidentsCount === 1 ? "incidencia" : "incidencias" }}</span>
            </span>
          </div>

          <!-- Metadatos de contacto -->
          <div
            v-if="supplier.rucOrDni || supplier.phone"
            class="flex flex-wrap items-center gap-4 mt-2.5 text-xs text-wala-ink-secondary"
          >
            <span v-if="supplier.rucOrDni" class="inline-flex items-center gap-1.5 font-mono tabular-nums">
              <Page class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" />
              <span>RUC/DNI: {{ supplier.rucOrDni }}</span>
            </span>
            <span v-if="supplier.phone" class="inline-flex items-center gap-1.5 tabular-nums">
              <Phone class="w-3.5 h-3.5 text-wala-ink-muted shrink-0" />
              <span>{{ supplier.phone }}</span>
            </span>
          </div>
        </template>
      </div>

      <!-- Acciones de la ficha -->
      <div
        v-if="supplier && !loading"
        class="flex flex-wrap items-center gap-2.5 shrink-0"
      >
        <div ref="exportMenuRef" class="relative">
          <button
            type="button"
            @click="showExportMenu = !showExportMenu"
            :aria-expanded="showExportMenu"
            aria-haspopup="menu"
            class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
          >
            <Download class="w-4 h-4 text-wala-ink-secondary" />
            <span>Exportar</span>
            <NavArrowDown
              :class="[
                'w-4 h-4 text-wala-ink-muted transition-transform',
                showExportMenu ? 'rotate-180' : ''
              ]"
            />
          </button>

          <div
            v-if="showExportMenu"
            role="menu"
            class="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 bg-wala-surface border border-wala-divider rounded-xl p-1.5 z-30 divide-y divide-wala-divider"
          >
            <button
              type="button"
              role="menuitem"
              @click="exportAllPayments"
              class="w-full min-h-[44px] px-3 py-2.5 text-left rounded-lg hover:bg-wala-paper flex items-start gap-2.5 transition-colors wala-focus"
            >
              <Cash class="w-4 h-4 text-wala-in shrink-0 mt-0.5" />
              <div class="min-w-0">
                <span class="block text-sm font-semibold text-wala-ink">Todos los pagos</span>
                <span class="block text-xs text-wala-ink-muted">Abonos, pagos totales y parciales</span>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              @click="exportAllPurchases"
              class="w-full min-h-[44px] px-3 py-2.5 text-left rounded-lg hover:bg-wala-paper flex items-start gap-2.5 transition-colors wala-focus"
            >
              <Package class="w-4 h-4 text-wala-system shrink-0 mt-0.5" />
              <div class="min-w-0">
                <span class="block text-sm font-semibold text-wala-ink">Todas las compras</span>
                <span class="block text-xs text-wala-ink-muted">Mercancía, fechas, montos y saldos</span>
              </div>
            </button>
          </div>
        </div>

        <button
          type="button"
          @click="openIncidentModal(null)"
          class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-paper hover:bg-wala-highlight text-wala-ink text-sm font-semibold inline-flex items-center gap-2 transition-colors wala-focus"
        >
          <WarningTriangle class="w-4 h-4 text-wala-ink-secondary" />
          <span>+ Incidencia / Devolución</span>
        </button>
      </div>
    </header>

    <!-- Skeleton de Carga -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="lg:col-span-8 space-y-5">
        <AppSkeleton variant="card" />
        <div class="bg-wala-surface border border-wala-divider rounded-xl p-5">
          <AppSkeleton variant="rows" :rows="4" />
        </div>
      </div>
      <div class="lg:col-span-4">
        <AppSkeleton variant="card" />
      </div>
    </div>

    <!-- Grid Principal -->
    <div v-else-if="supplier" class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Columna Izquierda -->
      <div class="lg:col-span-8 space-y-5">
        <!-- Banda KPI Financiera Unificada -->
        <section
          aria-label="Indicadores financieros del proveedor"
          class="bg-wala-surface border border-wala-divider rounded-xl grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 divide-wala-divider overflow-hidden"
        >
          <div class="p-4">
            <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              TOTAL COMPRADO
            </span>
            <span class="block font-display text-xl sm:text-2xl font-extrabold text-wala-ink tabular-nums mt-1">
              S/ {{ financialStats.totalExpenses.toFixed(2) }}
            </span>
          </div>

          <div class="p-4">
            <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              TOTAL PAGADO
            </span>
            <span class="block font-display text-xl sm:text-2xl font-extrabold text-wala-in tabular-nums mt-1">
              S/ {{ financialStats.totalPaid.toFixed(2) }}
            </span>
          </div>

          <div class="p-4">
            <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              DEUDA PENDIENTE
            </span>
            <span
              :class="[
                'block font-display text-xl sm:text-2xl font-extrabold tabular-nums mt-1',
                financialStats.pendingBalance > 0 ? 'text-wala-out' : 'text-wala-ink-muted'
              ]"
            >
              S/ {{ financialStats.pendingBalance.toFixed(2) }}
            </span>
          </div>

          <div class="p-4">
            <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              COMPRAS
            </span>
            <span class="block font-display text-xl sm:text-2xl font-extrabold text-wala-ink tabular-nums mt-1">
              {{ financialStats.transactionCount }}
            </span>
          </div>
        </section>

        <!-- Cuentas Pendientes y Compras -->
        <section class="bg-wala-surface border border-wala-divider rounded-xl p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-display text-base font-bold text-wala-ink">
              Cuentas Pendientes y Compras
            </h2>

            <div
              v-if="hasPendingTransactions"
              class="inline-flex items-center gap-1 bg-wala-paper border border-wala-divider rounded-lg p-0.5"
            >
              <button
                type="button"
                @click="txFilter = 'all'"
                :class="[
                  'px-3 min-h-[36px] rounded-md text-xs font-semibold transition-colors wala-focus',
                  txFilter === 'all' ? 'bg-wala-ink text-white' : 'text-wala-ink-secondary hover:text-wala-ink'
                ]"
              >
                Todas ({{ transactions.length }})
              </button>
              <button
                type="button"
                @click="txFilter = 'pending'"
                :class="[
                  'px-3 min-h-[36px] rounded-md text-xs font-semibold transition-colors wala-focus',
                  txFilter === 'pending' ? 'bg-wala-system text-white' : 'text-wala-ink-secondary hover:text-wala-ink'
                ]"
              >
                Pendientes ({{ pendingTransactionsCount }})
              </button>
            </div>
          </div>

          <div v-if="displayedTransactions.length > 0" class="divide-y divide-wala-divider">
            <div
              v-for="transaction in displayedTransactions"
              :key="transaction.uuid"
              class="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold text-wala-ink text-sm">
                    {{ transaction.description || "Gasto registrado" }}
                  </span>
                  <span
                    :class="[
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      transaction.paymentStatus === 'completed'
                        ? 'bg-wala-in-soft text-wala-in'
                        : transaction.paymentStatus === 'partial'
                          ? 'bg-wala-highlight text-wala-ink'
                          : 'bg-wala-out-soft text-wala-out'
                    ]"
                  >
                    {{ getStatusLabel(transaction.paymentStatus) }}
                  </span>
                </div>

                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-wala-ink-muted mt-1.5">
                  <span class="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar class="w-3.5 h-3.5 shrink-0" />
                    <span>{{ formatDate(transaction.createdAt || transaction.date) }}</span>
                  </span>
                  <span class="inline-flex items-center gap-1">
                    <Cash v-if="transaction.account === 'cash'" class="w-3.5 h-3.5 text-wala-in shrink-0" />
                    <SmartphoneDevice v-else-if="transaction.account === 'bank'" class="w-3.5 h-3.5 text-wala-system shrink-0" />
                    <CreditCard v-else class="w-3.5 h-3.5 shrink-0" />
                    <span>{{ getAccountLabel(transaction.account) }}</span>
                  </span>
                </div>

                <p
                  v-if="transaction.materialItems && transaction.materialItems.length > 0"
                  class="inline-flex items-start gap-1.5 text-xs text-wala-system font-medium mt-1.5"
                >
                  <Package class="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    {{
                      transaction.materialItems
                        .map((item) => `${item.quantity} ${item.unit} de ${item.description}`)
                        .join(", ")
                    }}
                  </span>
                </p>
              </div>

              <div class="flex flex-col sm:items-end justify-between gap-2 shrink-0">
                <div class="sm:text-right">
                  <span class="text-xs text-wala-ink-muted mr-1">Total:</span>
                  <span class="font-display text-base font-bold text-wala-ink tabular-nums">
                    S/ {{ (transaction.amount || 0).toFixed(2) }}
                  </span>
                  <span
                    v-if="transaction.balance > 0"
                    class="block text-xs font-semibold text-wala-out tabular-nums mt-0.5"
                  >
                    Falta: S/ {{ transaction.balance.toFixed(2) }}
                  </span>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                  <button
                    v-if="transaction.balance > 0"
                    type="button"
                    @click="openPaymentModal(transaction)"
                    class="bg-wala-system hover:bg-wala-system-hover text-white text-xs font-semibold rounded-lg px-3 min-h-[44px] inline-flex items-center justify-center transition-colors wala-focus"
                  >
                    Registrar Abono
                  </button>
                  <button
                    type="button"
                    @click="openIncidentModal(transaction)"
                    class="border border-wala-divider bg-wala-paper hover:bg-wala-highlight text-wala-ink-secondary text-xs font-semibold rounded-lg px-2.5 min-h-[44px] inline-flex items-center justify-center transition-colors wala-focus"
                  >
                    Incidencia / Devolver
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-else class="text-center py-8 text-wala-ink-muted text-sm">
            {{
              txFilter === "pending"
                ? "No hay cuentas pendientes por liquidar."
                : "No hay compras ni gastos registrados para este proveedor."
            }}
          </div>
        </section>

        <!-- Historial de Incidencias / Devoluciones -->
        <section
          v-if="supplierIncidents.length > 0"
          class="bg-wala-surface border border-wala-divider rounded-xl p-5 space-y-3"
        >
          <h2 class="font-display text-base font-bold text-wala-ink">
            Incidencias y Devoluciones ({{ supplierIncidents.length }})
          </h2>

          <div class="divide-y divide-wala-divider">
            <div
              v-for="inc in supplierIncidents"
              :key="inc.uuid"
              class="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
            >
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-semibold text-wala-ink text-sm">{{ inc.reason }}</p>
                  <span class="bg-wala-highlight text-wala-ink rounded-full px-2.5 py-0.5 text-xs font-semibold">
                    {{
                      inc.mode === "claim"
                        ? "Reclamo / Reposición"
                        : inc.mode === "discount"
                          ? "Descuento / Rebaja"
                          : "Devolución física"
                    }}
                  </span>
                </div>
                <p class="text-xs text-wala-ink-muted font-mono tabular-nums">
                  {{ formatDate(inc.createdAt) }}
                  <span v-if="inc.productDescription">
                    · {{ inc.quantityReturned }} unids de {{ inc.productDescription }}
                  </span>
                </p>
              </div>

              <span
                v-if="inc.amountAdjustment > 0"
                class="text-wala-in font-mono text-xs font-semibold tabular-nums shrink-0"
              >
                -S/ {{ Number(inc.amountAdjustment).toFixed(2) }}
              </span>
            </div>
          </div>
        </section>
      </div>

      <!-- Columna Derecha: Top Insumos y Mercancía -->
      <aside class="lg:col-span-4 space-y-5">
        <section class="bg-wala-surface border border-wala-divider rounded-xl p-5 space-y-4">
          <div class="flex items-end justify-between gap-2">
            <div>
              <span class="block font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                SUMINISTRO
              </span>
              <h2 class="font-display text-base font-bold text-wala-ink">
                Top Insumos y Mercancía
              </h2>
            </div>
            <span class="font-mono text-xs text-wala-ink-muted">Top 5</span>
          </div>

          <div v-if="topProducts.length > 0" class="divide-y divide-wala-divider">
            <div
              v-for="(prod, i) in topProducts"
              :key="prod.productId || i"
              class="py-3 first:pt-0 last:pb-0 space-y-1.5"
            >
              <div class="flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="font-mono text-xs font-semibold text-wala-ink-muted shrink-0 tabular-nums">
                    {{ i + 1 }}.
                  </span>
                  <span class="text-sm font-semibold text-wala-ink truncate" :title="prod.name">
                    {{ prod.name }}
                  </span>
                </div>
                <span class="font-display text-sm font-bold text-wala-ink tabular-nums shrink-0">
                  S/ {{ prod.totalAmount.toFixed(2) }}
                </span>
              </div>

              <div class="h-1.5 rounded-full bg-wala-muted overflow-hidden">
                <div
                  class="h-full rounded-full bg-wala-system"
                  :style="{ width: getProductBarWidth(prod.totalAmount) }"
                ></div>
              </div>

              <p class="text-xs text-wala-ink-muted tabular-nums">
                {{ prod.quantity }} unids suministradas
              </p>
            </div>
          </div>

          <div v-else class="py-6 text-center space-y-2 text-wala-ink-muted">
            <Package class="w-8 h-8 mx-auto opacity-70" />
            <p class="text-xs">Aún no hay compras de mercadería registradas.</p>
          </div>
        </section>
      </aside>
    </div>

    <!-- Modal Registro de Pago (Abono) -->
    <PaymentRegistrationModal
      v-if="showPaymentModal"
      :show="showPaymentModal"
      :transaction="selectedTransaction"
      @close="closePaymentModal"
      @payment-registered="onPaymentRegistered"
    />

    <!-- Modal Incidencia / Devolución Híbrida -->
    <Teleport to="body">
      <div
        v-if="showIncidentModal"
        class="fixed inset-0 bg-wala-ink/40 flex items-center justify-center z-50 p-4"
        @click.self="showIncidentModal = false"
      >
        <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-6 space-y-4">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="font-display text-lg font-bold text-wala-ink">
                Incidencia / Devolución
              </h3>
              <p class="text-xs text-wala-ink-muted mt-0.5">
                Registra fallas del proveedor sin afectar ni ensuciar Caja/Banco innecesariamente.
              </p>
            </div>
            <button
              type="button"
              @click="showIncidentModal = false"
              class="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-lg text-wala-ink-muted hover:text-wala-ink hover:bg-wala-muted flex items-center justify-center transition-colors wala-focus"
              aria-label="Cerrar modal"
            >
              <Xmark class="w-5 h-5" />
            </button>
          </div>

          <div class="space-y-3.5">
            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Resolución / Tipo
              </label>
              <select
                v-model="incidentForm.mode"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
              >
                <option value="claim">Reclamo / Reposición (solo historial confiabilidad)</option>
                <option value="discount">Descuento / Nota de crédito (rebaja deuda)</option>
                <option value="return">Devolución física de producto/insumo</option>
              </select>
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Motivo *
              </label>
              <input
                v-model="incidentForm.reason"
                type="text"
                data-preserve-case="true"
                placeholder="Ej: Lote dañado, faltaron unidades o demora"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>

            <div v-if="incidentForm.mode === 'discount' || incidentForm.mode === 'return'">
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Monto de rebaja / nota de crédito (S/)
              </label>
              <input
                v-model.number="incidentForm.amountAdjustment"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              />
            </div>

            <div v-if="incidentForm.mode === 'return'" class="grid grid-cols-3 gap-2">
              <div class="col-span-2">
                <label class="block text-sm font-medium text-wala-ink mb-1">
                  Producto a devolver
                </label>
                <select
                  v-model="incidentForm.productId"
                  class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
                >
                  <option value="">Selecciona insumo/producto</option>
                  <option v-for="p in inventoryProducts" :key="p.uuid" :value="p.uuid">
                    {{ p.description }} (Stock: {{ p.stock || 0 }})
                  </option>
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium text-wala-ink mb-1">
                  Cant.
                </label>
                <input
                  v-model.number="incidentForm.quantityReturned"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0"
                  class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3 min-h-[44px] text-base sm:text-sm text-wala-ink tabular-nums focus:border-wala-primary focus:outline-none wala-focus"
                />
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-wala-ink mb-1">
                Notas adicionales (opcional)
              </label>
              <textarea
                v-model="incidentForm.notes"
                rows="2"
                data-preserve-case="true"
                class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 py-2.5 text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
              ></textarea>
            </div>
          </div>

          <div class="flex justify-end gap-2.5 pt-2 border-t border-wala-divider">
            <button
              type="button"
              @click="showIncidentModal = false"
              class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="!incidentForm.reason.trim() || savingIncident"
              @click="saveIncident"
              class="min-h-[44px] px-4 rounded-xl bg-wala-primary hover:bg-wala-primary-hover text-white font-display font-bold text-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors wala-focus"
            >
              {{ savingIncident ? "Guardando..." : "Registrar incidencia" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useSupplierDetails } from "@/composables/useSuppliers";
import { useSupplierManagement } from "@/composables/useSupplierManagement";
import { useInventoryStore } from "@/stores/inventoryStore";
import { useToast } from "@/composables/useToast";
import { useRoute, useRouter } from "vue-router";
import { calculatePaymentStatus } from "@/utils/paymentCalculator";
import {
  NavArrowLeft,
  NavArrowDown,
  Download,
  WarningTriangle,
  Page,
  Phone,
  Calendar,
  CreditCard,
  Cash,
  SmartphoneDevice,
  Package,
  Xmark,
} from "@iconoir/vue";
import PaymentRegistrationModal from "@/components/AccountsPayable/PaymentRegistrationModal.vue";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

const route = useRoute();
const router = useRouter();
const supplierId = route.params.supplierId;
const inventoryStore = useInventoryStore();
const { success, error, info } = useToast();

const {
  supplier,
  transactions,
  loading,
  fetchSupplier,
  fetchSupplierTransactions,
  financialStats,
  topProducts,
} = useSupplierDetails(supplierId);

const {
  supplierIncidents,
  fetchSupplierIncidents,
  createSupplierIncident,
} = useSupplierManagement();

const txFilter = ref("all"); // 'all' | 'pending'
const showExportMenu = ref(false);
const exportMenuRef = ref(null);
const showPaymentModal = ref(false);
const selectedTransaction = ref(null);
const showIncidentModal = ref(false);
const savingIncident = ref(false);
const incidentForm = ref({
  transactionId: null,
  mode: "claim",
  reason: "",
  amountAdjustment: 0,
  productId: "",
  quantityReturned: 0,
  notes: "",
});

const inventoryProducts = computed(() => inventoryStore.allItemsInInventory.value || []);

const pendingTransactionsCount = computed(() =>
  transactions.value.filter((t) => (t.balance || 0) > 0).length
);

const hasPendingTransactions = computed(() => pendingTransactionsCount.value > 0);

const displayedTransactions = computed(() => {
  if (txFilter.value === "pending") {
    return transactions.value.filter((t) => (t.balance || 0) > 0);
  }
  return transactions.value;
});

const maxTopProductAmount = computed(() => {
  if (topProducts.value.length === 0) return 1;
  return Math.max(...topProducts.value.map((p) => p.totalAmount || 0), 1);
});

function getProductBarWidth(amount) {
  const pct = Math.round(((amount || 0) / maxTopProductAmount.value) * 100);
  return `${Math.max(8, pct)}%`;
}

function handleExportOutsideClick(event) {
  if (showExportMenu.value && exportMenuRef.value && !exportMenuRef.value.contains(event.target)) {
    showExportMenu.value = false;
  }
}

function handleExportEscape(event) {
  if (event.key === "Escape" && showExportMenu.value) {
    showExportMenu.value = false;
  }
}

onMounted(async () => {
  document.addEventListener("click", handleExportOutsideClick);
  window.addEventListener("keydown", handleExportEscape);
  await Promise.all([
    fetchSupplier(),
    fetchSupplierTransactions(),
    fetchSupplierIncidents(supplierId),
    inventoryStore.getItemsInInventory(),
  ]);
});

onUnmounted(() => {
  document.removeEventListener("click", handleExportOutsideClick);
  window.removeEventListener("keydown", handleExportEscape);
});

function toDateObj(timestamp) {
  if (!timestamp) return null;
  if (typeof timestamp.toDate === "function") return timestamp.toDate();
  if (typeof timestamp.seconds === "number") return new Date(timestamp.seconds * 1000);
  const parsed = new Date(timestamp);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getTimestampMs(timestamp) {
  const date = toDateObj(timestamp);
  return date ? date.getTime() : 0;
}

function formatDateTime(timestamp) {
  const date = toDateObj(timestamp);
  if (!date) return "";
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatExportAccount(account) {
  if (account === "cash") return "Efectivo";
  if (account === "bank") return "Yape / Plin (Banco)";
  return account || "—";
}

function formatMaterialSummary(materialItems) {
  if (!Array.isArray(materialItems) || materialItems.length === 0) return "";
  return materialItems
    .map((item) => {
      const qty = Number(item.quantity || 0);
      const unit = item.unit || "uni";
      const desc = item.description || "Insumo";
      const cost = item.cost !== undefined ? ` (S/ ${Number(item.cost || 0).toFixed(2)})` : "";
      return `${qty} ${unit} de ${desc}${cost}`;
    })
    .join(" | ");
}

function buildExportFilename(prefix) {
  const rawName = (supplier.value?.name || "proveedor")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const today = new Date().toISOString().slice(0, 10);
  return `${prefix}-${rawName || "proveedor"}-${today}.csv`;
}

function downloadCsv({ filename, headers, rows }) {
  const escapeCsv = (value) => {
    const str = String(value ?? "");
    if (str.includes('"') || str.includes(",") || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvContent =
    "\uFEFF" +
    [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function resolvePaymentTypeLabel({ payment, totalPaymentsCount, txTotal, balanceAfter }) {
  const amt = Number(payment.amount || 0);
  if (totalPaymentsCount === 1 && amt >= txTotal && txTotal > 0) {
    return "Pago total";
  }
  if (payment.isInitial === true) {
    return amt >= txTotal && txTotal > 0 ? "Pago total" : "Abono inicial";
  }
  if (balanceAfter <= 0 && txTotal > 0) {
    return "Liquidación";
  }
  return "Abono parcial";
}

function exportAllPayments() {
  showExportMenu.value = false;

  const paymentRecords = [];

  transactions.value.forEach((tx) => {
    const txTotal = Number(tx.total ?? tx.amount ?? 0);
    const statusInfo = calculatePaymentStatus(tx);
    const materialSummary = formatMaterialSummary(tx.materialItems);
    const txConcept = tx.description || (tx.acopioId ? "Acopio registrado" : "Compra registrada");

    if (Array.isArray(tx.payments) && tx.payments.length > 0) {
      const positivePayments = tx.payments
        .filter((p) => Number(p?.amount || 0) > 0)
        .slice()
        .sort(
          (a, b) =>
            getTimestampMs(a.date || tx.createdAt || tx.date) -
            getTimestampMs(b.date || tx.createdAt || tx.date)
        );

      let runningPaid = 0;
      positivePayments.forEach((p) => {
        const payAmount = Number(p.amount || 0);
        runningPaid += payAmount;
        const balanceAfter = Math.max(txTotal - runningPaid, 0);
        const payTimestamp = p.date || tx.createdAt || tx.date;

        paymentRecords.push({
          sortMs: getTimestampMs(payTimestamp),
          row: [
            formatDateTime(payTimestamp),
            resolvePaymentTypeLabel({
              payment: p,
              totalPaymentsCount: positivePayments.length,
              txTotal,
              balanceAfter,
            }),
            payAmount.toFixed(2),
            formatExportAccount(p.account || tx.account),
            txConcept,
            materialSummary || "—",
            txTotal.toFixed(2),
            balanceAfter.toFixed(2),
            getStatusLabel(statusInfo.paymentStatus),
            p.notes || "",
            supplier.value?.name || "",
          ],
        });
      });
    } else if (!tx.acopioId && statusInfo.totalPaid > 0) {
      const payTimestamp = tx.createdAt || tx.date;
      paymentRecords.push({
        sortMs: getTimestampMs(payTimestamp),
        row: [
          formatDateTime(payTimestamp),
          "Pago total",
          Number(statusInfo.totalPaid || 0).toFixed(2),
          formatExportAccount(tx.account),
          txConcept,
          materialSummary || "—",
          txTotal.toFixed(2),
          "0.00",
          getStatusLabel(statusInfo.paymentStatus),
          tx.notes || "Pago completo al registrar",
          supplier.value?.name || "",
        ],
      });
    }
  });

  if (paymentRecords.length === 0) {
    info("Este proveedor aún no tiene pagos ni abonos registrados");
    return;
  }

  paymentRecords.sort((a, b) => b.sortMs - a.sortMs);

  downloadCsv({
    filename: buildExportFilename("pagos"),
    headers: [
      "Fecha de Pago",
      "Tipo de Pago",
      "Monto Pagado (S/)",
      "Medio de Pago",
      "Compra / Concepto",
      "Mercancía / Insumos",
      "Total Compra (S/)",
      "Saldo Restante Compra (S/)",
      "Estado Actual Compra",
      "Notas",
      "Proveedor",
    ],
    rows: paymentRecords.map((item) => item.row),
  });

  success(`Exportados ${paymentRecords.length} pagos de ${supplier.value?.name || "proveedor"}`);
}

function exportAllPurchases() {
  showExportMenu.value = false;

  if (!transactions.value.length) {
    info("Este proveedor aún no tiene compras registradas");
    return;
  }

  const sortedPurchases = transactions.value
    .slice()
    .sort(
      (a, b) =>
        getTimestampMs(b.createdAt || b.date) - getTimestampMs(a.createdAt || a.date)
    );

  const rows = sortedPurchases.map((tx) => {
    const txTotal = Number(tx.total ?? tx.amount ?? 0);
    const statusInfo = calculatePaymentStatus(tx);
    const materialSummary = formatMaterialSummary(tx.materialItems);
    const totalQuantity = Array.isArray(tx.materialItems) && tx.materialItems.length > 0
      ? tx.materialItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0).toFixed(2)
      : "—";
    const positivePaymentsCount = Array.isArray(tx.payments)
      ? tx.payments.filter((p) => Number(p?.amount || 0) > 0).length
      : !tx.acopioId && statusInfo.totalPaid > 0
        ? 1
        : 0;

    return [
      formatDateTime(tx.createdAt || tx.date),
      tx.description || "Gasto registrado",
      tx.acopioId ? "Acopio" : "Compra directa",
      materialSummary || "Sin detalle de ítems",
      totalQuantity,
      txTotal.toFixed(2),
      Number(statusInfo.totalPaid || 0).toFixed(2),
      Number(statusInfo.balance || 0).toFixed(2),
      getStatusLabel(statusInfo.paymentStatus),
      formatExportAccount(tx.account),
      String(positivePaymentsCount),
      supplier.value?.name || "",
      supplier.value?.rucOrDni || "",
    ];
  });

  downloadCsv({
    filename: buildExportFilename("compras"),
    headers: [
      "Fecha de Compra",
      "Concepto / Descripción",
      "Tipo",
      "Mercancía / Insumos",
      "Cantidad Total Ítems",
      "Monto Total (S/)",
      "Total Pagado (S/)",
      "Saldo Pendiente (S/)",
      "Estado de Pago",
      "Cuenta Principal",
      "N° de Pagos",
      "Proveedor",
      "RUC / DNI",
    ],
    rows,
  });

  success(`Exportadas ${rows.length} compras de ${supplier.value?.name || "proveedor"}`);
}

function openIncidentModal(tx = null) {
  incidentForm.value = {
    transactionId: tx?.uuid || null,
    mode: "claim",
    reason: "",
    amountAdjustment: 0,
    productId: "",
    quantityReturned: 0,
    notes: "",
  };
  showIncidentModal.value = true;
}

async function saveIncident() {
  if (!incidentForm.value.reason.trim()) return;
  savingIncident.value = true;
  try {
    const selectedProd = inventoryProducts.value.find(
      (p) => p.uuid === incidentForm.value.productId
    );
    await createSupplierIncident({
      supplierId,
      supplierName: supplier.value?.name || "",
      transactionId: incidentForm.value.transactionId,
      mode: incidentForm.value.mode,
      reason: incidentForm.value.reason,
      amountAdjustment: incidentForm.value.amountAdjustment,
      productId: incidentForm.value.productId || null,
      productDescription: selectedProd?.description || "",
      quantityReturned: incidentForm.value.quantityReturned,
      notes: incidentForm.value.notes,
    });
    success("Incidencia registrada correctamente");
    showIncidentModal.value = false;
    await Promise.all([fetchSupplier(), fetchSupplierTransactions()]);
  } catch (err) {
    error("No se pudo registrar la incidencia: " + err.message);
  } finally {
    savingIncident.value = false;
  }
}

function goBack() {
  router.push({
    name: "SuppliersDashboard",
    params: {
      businessId: route.params.businessId,
    },
  });
}

function getStatusLabel(status) {
  const labels = {
    completed: "Pagado",
    partial: "Abono Parcial",
    pending: "Pendiente",
  };
  return labels[status] || status;
}

function getAccountLabel(account) {
  const labels = {
    cash: "Efectivo",
    bank: "Banco",
  };
  return labels[account] || account;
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

function openPaymentModal(transaction) {
  selectedTransaction.value = transaction;
  showPaymentModal.value = true;
}

function closePaymentModal() {
  showPaymentModal.value = false;
  selectedTransaction.value = null;
}

async function onPaymentRegistered() {
  await fetchSupplier();
  await fetchSupplierTransactions();
}
</script>
