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
          Cuentas por Cobrar
        </h1>
        <p class="text-xs sm:text-sm text-wala-ink-muted mt-1 tabular-nums">
          {{ receivablesByClient.length }}
          {{ receivablesByClient.length === 1 ? "cliente" : "clientes" }}
          ·
          {{ pendingTransactions.length }}
          {{ pendingTransactions.length === 1 ? "venta pendiente" : "ventas pendientes" }}
        </p>
      </div>
    </header>

    <!-- Estado de Carga -->
    <div v-if="isLoading" class="space-y-5">
      <AppSkeleton variant="card" />
      <div class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5">
        <AppSkeleton variant="rows" :rows="4" />
      </div>
    </div>

    <template v-else>
      <!-- Banda KPI Clicable de Cartera (1 sola tarjeta plana de 4 celdas) -->
      <section
        aria-label="Resumen de cartera por cobrar"
        class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
      >
        <div class="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-wala-divider">
          <!-- Celda 1: TOTAL POR COBRAR (Reset) -->
          <button
            type="button"
            @click="resetAgingFilter"
            class="relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus"
          >
            <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
              TOTAL POR COBRAR
            </span>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-primary tabular-nums">
                S/ {{ formatAmount(totalReceivable) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ pendingTransactions.length }}
                {{ pendingTransactions.length === 1 ? "venta" : "ventas" }}
                ·
                {{ receivablesByClient.length }}
                {{ receivablesByClient.length === 1 ? "cliente" : "clientes" }}
              </p>
            </div>
          </button>

          <!-- Celda 2: AL DÍA -->
          <button
            type="button"
            @click="toggleAgingFilter('al_dia')"
            :class="[
              'relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
              agingFilter === 'al_dia' ? 'bg-wala-paper' : ''
            ]"
          >
            <span
              v-if="agingFilter === 'al_dia'"
              class="absolute top-3 right-3 text-wala-ink-muted"
              aria-hidden="true"
            >
              <Xmark class="w-4 h-4" />
            </span>
            <div class="flex items-center gap-1.5">
              <span
                v-if="agingFilter === 'al_dia'"
                class="w-2 h-2 rounded-full bg-wala-in shrink-0"
              ></span>
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                AL DÍA
              </span>
            </div>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-in tabular-nums">
                S/ {{ formatAmount(agingSummary.al_dia.total) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ agingSummary.al_dia.count }}
                {{ agingSummary.al_dia.count === 1 ? "cuenta" : "cuentas" }}
              </p>
            </div>
          </button>

          <!-- Celda 3: VENCIDO <30D -->
          <button
            type="button"
            @click="toggleAgingFilter('vencido')"
            :class="[
              'relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
              agingFilter === 'vencido' ? 'bg-wala-paper' : ''
            ]"
          >
            <span
              v-if="agingFilter === 'vencido'"
              class="absolute top-3 right-3 text-wala-ink-muted"
              aria-hidden="true"
            >
              <Xmark class="w-4 h-4" />
            </span>
            <div class="flex items-center gap-1.5">
              <span
                v-if="agingFilter === 'vencido'"
                class="w-2 h-2 rounded-full bg-wala-ink shrink-0"
              ></span>
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                VENCIDO &lt;30D
              </span>
            </div>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tabular-nums">
                S/ {{ formatAmount(agingSummary.vencido.total) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ agingSummary.vencido.count }}
                {{ agingSummary.vencido.count === 1 ? "cuenta" : "cuentas" }}
              </p>
            </div>
          </button>

          <!-- Celda 4: MOROSO >30D -->
          <button
            type="button"
            @click="toggleAgingFilter('moroso')"
            :class="[
              'relative p-4 sm:p-5 flex flex-col justify-between gap-2 text-left transition-colors hover:bg-wala-paper cursor-pointer min-h-[44px] wala-focus',
              agingFilter === 'moroso' ? 'bg-wala-paper' : ''
            ]"
          >
            <span
              v-if="agingFilter === 'moroso'"
              class="absolute top-3 right-3 text-wala-ink-muted"
              aria-hidden="true"
            >
              <Xmark class="w-4 h-4" />
            </span>
            <div class="flex items-center gap-1.5">
              <span
                v-if="agingFilter === 'moroso'"
                class="w-2 h-2 rounded-full bg-wala-out shrink-0"
              ></span>
              <span class="font-display text-xs font-bold uppercase tracking-wider text-wala-ink-muted">
                MOROSO &gt;30D
              </span>
            </div>
            <div>
              <p class="font-display text-2xl sm:text-3xl font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(agingSummary.moroso.total) }}
              </p>
              <p class="text-xs text-wala-ink-muted mt-1 tabular-nums">
                {{ agingSummary.moroso.count }}
                {{ agingSummary.moroso.count === 1 ? "cuenta" : "cuentas" }}
              </p>
            </div>
          </button>
        </div>
      </section>

      <!-- Barra de Herramientas: Pills de Estado + Buscador por Cliente -->
      <section
        aria-label="Filtros y búsqueda de clientes"
        class="flex flex-col lg:flex-row lg:items-center justify-between gap-3"
      >
        <!-- Izquierda: Pills de estado -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <button
            v-for="pill in statusPills"
            :key="pill.value"
            type="button"
            @click="selectStatusFilter(pill.value)"
            :class="[
              'inline-flex items-center gap-1.5 rounded-full px-3.5 min-h-[44px] sm:min-h-[38px] text-xs shrink-0 transition-colors wala-focus',
              statusFilter === pill.value
                ? 'bg-wala-ink text-white font-semibold'
                : 'bg-wala-surface border border-wala-divider text-wala-ink-secondary hover:bg-wala-muted font-medium'
            ]"
          >
            <span>{{ pill.label }}</span>
            <span
              :class="[
                'px-1.5 py-0.5 rounded-full font-mono text-xs tabular-nums',
                statusFilter === pill.value
                  ? 'bg-white/20 text-white'
                  : 'bg-wala-muted text-wala-ink-muted'
              ]"
            >
              {{ pill.count }}
            </span>
          </button>
        </div>

        <!-- Derecha: Buscador por cliente (nombre o teléfono) -->
        <div class="relative w-full lg:w-80">
          <Search
            class="w-4 h-4 text-wala-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            v-model="searchQuery"
            type="text"
            data-preserve-case="true"
            placeholder="Buscar cliente por nombre o teléfono..."
            class="w-full rounded-xl border border-wala-divider bg-wala-surface pl-9 pr-10 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
          />
          <button
            v-if="searchQuery"
            type="button"
            @click="searchQuery = ''"
            aria-label="Limpiar búsqueda"
            class="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] rounded-lg text-wala-ink-muted hover:text-wala-ink inline-flex items-center justify-center wala-focus"
          >
            <Xmark class="w-4 h-4" />
          </button>
        </div>
      </section>

      <!-- Vista de Cuentas Castigadas -->
      <section v-if="statusFilter === 'written_off'" aria-label="Cuentas castigadas">
        <div
          v-if="filteredWrittenOffTransactions.length === 0"
          class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-10 text-center max-w-md mx-auto"
        >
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
            {{ searchQuery.trim() ? "Sin coincidencias" : "Sin cuentas castigadas" }}
          </h3>
          <p class="text-sm text-wala-ink-secondary mt-1.5">
            {{
              searchQuery.trim()
                ? "No hay cuentas castigadas que coincidan con tu búsqueda."
                : "No tienes cuentas registradas como incobrables."
            }}
          </p>
        </div>

        <div
          v-else
          class="bg-wala-surface border border-wala-divider rounded-xl divide-y divide-wala-divider overflow-hidden"
        >
          <div
            v-for="tx in filteredWrittenOffTransactions"
            :key="tx.uuid"
            class="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-wala-paper/50 transition-colors"
          >
            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-out-soft text-wala-out">
                  Castigado (No monetario)
                </span>
                <span class="font-display font-bold text-sm text-wala-ink truncate">
                  {{ tx.clientName || "Cliente Anónimo" }}
                </span>
                <span class="font-mono text-xs text-wala-ink-muted">
                  {{ formatDate(tx.writtenOffAt || tx.createdAt) }}
                </span>
              </div>
              <p class="text-xs sm:text-sm text-wala-ink-secondary">
                {{ tx.writtenOffReason || tx.description || "Cuenta incobrable" }}
              </p>
            </div>

            <div class="flex items-center justify-between sm:justify-end gap-3 shrink-0">
              <span class="font-display text-base font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(tx.writtenOffAmount || tx.balance || 0) }}
              </span>
              <router-link
                :to="{ name: 'DetailsRecords', params: { registerId: tx.uuid } }"
                class="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-xs font-semibold inline-flex items-center gap-1.5 transition-colors wala-focus"
              >
                <InfoCircle class="w-4 h-4 text-wala-ink-secondary" />
                <span>Ver venta</span>
              </router-link>
            </div>
          </div>
        </div>
      </section>

      <!-- Lista Agrupada por Cliente -->
      <section v-else aria-label="Cuentas por cobrar agrupadas por cliente" class="space-y-4">
        <div
          v-for="group in filteredReceivablesByClient"
          :key="group.clientId"
          class="bg-wala-surface border border-wala-divider rounded-xl overflow-hidden"
        >
          <!-- Cabecera del Cliente -->
          <div class="bg-wala-paper border-b border-wala-divider px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <div
                class="w-10 h-10 rounded-lg bg-wala-primary-soft text-wala-primary font-display font-bold text-sm flex items-center justify-center shrink-0"
              >
                {{ getClientInitials(group.clientName) }}
              </div>
              <div class="min-w-0">
                <h2 class="font-display text-base sm:text-lg font-bold text-wala-ink truncate">
                  {{ group.clientName }}
                </h2>
                <p class="text-xs text-wala-ink-muted tabular-nums">
                  {{ group.transactions.length }}
                  {{ group.transactions.length === 1 ? "venta pendiente" : "ventas pendientes" }}
                </p>
              </div>
            </div>

            <div class="text-right shrink-0">
              <p class="text-xs text-wala-ink-muted">Total pendiente</p>
              <p class="font-display text-lg font-extrabold text-wala-out tabular-nums">
                S/ {{ formatAmount(group.totalPending) }}
              </p>
            </div>
          </div>

          <!-- Filas de ventas pendientes -->
          <div class="divide-y divide-wala-divider">
            <div
              v-for="transaction in group.transactions"
              :key="transaction.uuid"
              class="p-4 sm:p-5 hover:bg-wala-paper/40 transition-colors"
            >
              <!-- Línea superior: estado, mora y fecha -->
              <div class="flex items-center gap-2 flex-wrap">
                <span
                  :class="[
                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0',
                    transaction.paymentStatus === 'pending'
                      ? 'bg-wala-out-soft text-wala-out'
                      : 'bg-wala-highlight text-wala-ink'
                  ]"
                >
                  <Clock class="w-3.5 h-3.5 shrink-0" />
                  <span>{{ transaction.paymentStatus === "pending" ? "Pendiente" : "Parcial" }}</span>
                </span>

                <span
                  :class="[
                    'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums shrink-0',
                    transaction.agingBucket === 'overdue_over_30'
                      ? 'bg-wala-out-soft text-wala-out'
                      : transaction.agingBucket === 'overdue_under_30'
                        ? 'bg-wala-highlight text-wala-ink'
                        : 'bg-wala-in-soft text-wala-in'
                  ]"
                >
                  {{
                    transaction.agingBucket === "overdue_over_30"
                      ? `Moroso ${transaction.daysOverdue}d`
                      : transaction.agingBucket === "overdue_under_30"
                        ? `Vencido ${transaction.daysOverdue}d`
                        : "Al día"
                  }}
                </span>

                <span class="font-mono text-xs text-wala-ink-muted">
                  {{ formatDate(transaction.createdAt) }}
                </span>
              </div>

              <!-- Descripción (si existe) -->
              <p
                v-if="transaction.description"
                class="text-sm text-wala-ink-secondary mt-2 line-clamp-2"
              >
                {{ transaction.description }}
              </p>

              <!-- Nota de seguimiento existente -->
              <div
                v-if="transaction.receivableNote && editingMetaTxId !== transaction.uuid"
                class="bg-wala-quote border border-wala-divider rounded-xl px-3.5 py-2 text-xs text-wala-ink mt-2.5 flex items-start gap-2"
              >
                <Notes class="w-4 h-4 text-wala-ink-secondary shrink-0 mt-0.5" />
                <span>{{ transaction.receivableNote }}</span>
              </div>

              <!-- Editor inline de promesa y nota -->
              <div
                v-if="editingMetaTxId === transaction.uuid"
                class="bg-wala-quote border border-wala-divider rounded-xl p-3.5 mt-3 space-y-3 wala-slide"
              >
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-display font-bold uppercase tracking-wider text-wala-ink-secondary mb-1">
                      Fecha prometida
                    </label>
                    <input
                      v-model="metaForm.promisedPaymentDate"
                      type="date"
                      class="w-full rounded-xl border border-wala-divider bg-wala-surface px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink focus:border-wala-primary focus:outline-none wala-focus"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-display font-bold uppercase tracking-wider text-wala-ink-secondary mb-1">
                      Nota de seguimiento
                    </label>
                    <input
                      v-model="metaForm.receivableNote"
                      type="text"
                      data-preserve-case="true"
                      placeholder="Ej: Prometió transferir el viernes"
                      class="w-full rounded-xl border border-wala-divider bg-wala-surface px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
                    />
                  </div>
                </div>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    @click="editingMetaTxId = null"
                    class="min-h-[44px] sm:min-h-[38px] px-3.5 rounded-xl border border-wala-divider bg-wala-surface text-wala-ink hover:bg-wala-muted text-xs font-semibold transition-colors wala-focus"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    @click="saveMetaEditor(transaction.uuid)"
                    class="min-h-[44px] sm:min-h-[38px] px-4 rounded-xl bg-wala-ink hover:bg-wala-ink-secondary text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <Check class="w-4 h-4" />
                    <span>Guardar seguimiento</span>
                  </button>
                </div>
              </div>

              <!-- Franja limpia de 3 montos -->
              <div class="grid grid-cols-3 divide-x divide-wala-divider border-y border-wala-divider py-2.5 my-3">
                <div class="pr-2 text-center sm:text-left">
                  <div class="text-xs text-wala-ink-muted">Total</div>
                  <div class="font-mono text-sm sm:text-base font-semibold text-wala-ink tabular-nums mt-0.5">
                    S/ {{ formatAmount(getTransactionTotal(transaction)) }}
                  </div>
                </div>
                <div class="px-2 text-center sm:text-left">
                  <div class="text-xs text-wala-ink-muted">Pagado</div>
                  <div class="font-mono text-sm sm:text-base font-semibold text-wala-in tabular-nums mt-0.5">
                    S/ {{ formatAmount(transaction.totalPaid) }}
                  </div>
                </div>
                <div class="pl-2 text-center sm:text-right">
                  <div class="text-xs text-wala-ink-muted">Pendiente</div>
                  <div class="font-display text-sm sm:text-base font-extrabold text-wala-out tabular-nums mt-0.5">
                    S/ {{ formatAmount(transaction.balance) }}
                  </div>
                </div>
              </div>

              <!-- Barra de acciones limpia -->
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <!-- Izquierda: acciones secundarias -->
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    @click="openMetaEditor(transaction)"
                    class="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink-secondary text-xs font-medium inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <Calendar class="w-4 h-4 shrink-0" />
                    <span>
                      {{ transaction.promisedPaymentDate ? formatDate(transaction.promisedPaymentDate) : "Promesa" }}
                    </span>
                  </button>

                  <button
                    type="button"
                    @click="sendWhatsAppReminder(transaction, group)"
                    class="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-wala-in/30 bg-wala-in-soft hover:bg-wala-in/15 text-wala-in text-xs font-semibold inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <MessageText class="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </button>

                  <router-link
                    :to="{ name: 'DetailsRecords', params: { registerId: transaction.uuid } }"
                    class="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink-secondary text-xs font-medium inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <InfoCircle class="w-4 h-4 shrink-0" />
                    <span>Detalle</span>
                  </router-link>

                  <button
                    v-if="transaction.agingBucket === 'overdue_over_30'"
                    type="button"
                    @click="openWriteOffModal(transaction)"
                    class="min-h-[44px] sm:min-h-[38px] px-3 rounded-xl border border-wala-out/30 bg-wala-out-soft hover:bg-wala-out hover:text-white text-wala-out text-xs font-semibold inline-flex items-center gap-1.5 transition-colors wala-focus"
                  >
                    <WarningTriangle class="w-4 h-4 shrink-0" />
                    <span>Castigar</span>
                  </button>
                </div>

                <!-- Derecha: acción principal de la fila -->
                <button
                  type="button"
                  @click="openPaymentModal(transaction)"
                  :class="[
                    'rounded-xl min-h-[44px] sm:min-h-[40px] px-4 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 wala-focus',
                    !opening
                      ? 'bg-wala-muted text-wala-ink-muted hover:bg-wala-muted/80'
                      : 'bg-wala-system hover:bg-wala-system-hover text-white'
                  ]"
                >
                  <Plus class="w-4 h-4 shrink-0" />
                  <span>Registrar Pago</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Empty state -->
        <div
          v-if="filteredReceivablesByClient.length === 0"
          class="bg-wala-surface border border-wala-divider rounded-xl p-8 sm:p-10 text-center max-w-md mx-auto"
        >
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
            {{ hasActiveFilters ? "Sin resultados en este filtro" : "¡Todo al día!" }}
          </h3>
          <p class="text-sm text-wala-ink-secondary mt-1.5">
            {{
              hasActiveFilters
                ? "Intenta limpiar los filtros o cambiar el término de búsqueda."
                : "No tienes ventas con pagos pendientes."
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
      </section>
    </template>

    <!-- Modal de registro de pago -->
    <PaymentRegistrationModal
      :is-open="showPaymentModal"
      :transaction="selectedTransaction"
      @close="showPaymentModal = false"
      @success="handlePaymentSuccess"
    />

    <!-- Modal Confirmar Castigo de Incobrable -->
    <Teleport to="body">
      <div
        v-if="showWriteOffModal && writeOffTarget"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-wala-ink/40"
        role="dialog"
        aria-modal="true"
        aria-labelledby="writeoff-modal-title"
        @click.self="closeWriteOffModal"
      >
        <div class="bg-wala-surface border border-wala-divider rounded-2xl max-w-md w-full p-5 sm:p-6 space-y-4 wala-slide">
          <div class="space-y-1.5">
            <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold bg-wala-out-soft text-wala-out">
              Ajuste Contable No Monetario
            </span>
            <h3 id="writeoff-modal-title" class="font-display text-lg font-bold text-wala-ink">
              Castigar cuenta como incobrable
            </h3>
            <p class="text-xs sm:text-sm text-wala-ink-secondary">
              Se dará de baja el saldo de
              <strong class="font-semibold text-wala-out tabular-nums">
                S/ {{ formatAmount(writeOffTarget.balance || 0) }}
              </strong>
              de
              <strong class="font-semibold text-wala-ink">
                {{ writeOffTarget.clientName || "Cliente" }}
              </strong>
              y se registrará en tu Estado de Resultados sin afectar tu Caja ni Banco.
            </p>
          </div>

          <div>
            <label for="writeoff-reason-input" class="block text-sm font-medium text-wala-ink mb-1.5">
              Motivo del castigo (Opcional)
            </label>
            <input
              id="writeoff-reason-input"
              v-model="writeOffReason"
              type="text"
              data-preserve-case="true"
              placeholder="Ej: Deuda > 30 días sin respuesta"
              class="w-full rounded-xl border border-wala-divider bg-wala-paper px-3.5 min-h-[44px] text-base sm:text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary focus:outline-none wala-focus"
            />
          </div>

          <div class="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              @click="closeWriteOffModal"
              class="min-h-[44px] px-4 rounded-xl border border-wala-divider bg-wala-surface hover:bg-wala-muted text-wala-ink text-sm font-semibold transition-colors wala-focus"
            >
              Cancelar
            </button>
            <button
              type="button"
              :disabled="isWritingOff"
              @click="confirmWriteOff"
              class="min-h-[44px] px-4 rounded-xl bg-wala-out hover:bg-wala-out/90 text-white text-sm font-semibold disabled:opacity-50 transition-colors wala-focus"
            >
              {{ isWritingOff ? "Registrando..." : "Confirmar castigo" }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import {
  Calendar,
  Check,
  Clock,
  InfoCircle,
  MessageText,
  NavArrowLeft,
  Notes,
  Plus,
  Search,
  WarningTriangle,
  Xmark,
} from "@iconoir/vue";
import { useAccountsReceivable } from "@/composables/useAccountsReceivable";
import PaymentRegistrationModal from "@/components/AccountsReceivable/PaymentRegistrationModal.vue";
import { useTransactionStore } from "@/stores/transaction/transactionStore";
import { useAccountsBalanceStore } from "@/stores/AccountsBalanceApp/accountsBalanceStore";
import { useClientStore } from "@/stores/clientStore";
import { useSubscription } from "@/composables/useSubscription";
import { useToast } from "@/composables/useToast";
import AppSkeleton from "@/components/ui/AppSkeleton.vue";

const route = useRoute();
const transactionStore = useTransactionStore();
const accountsBalanceStore = useAccountsBalanceStore();
const clientStore = useClientStore();
const { isPremium } = useSubscription();
const { warning, premium, success } = useToast();

const {
  pendingTransactions,
  writtenOffTransactions,
  totalReceivable,
  receivablesByClient,
  updateReceivableMeta,
  writeOffReceivable,
} = useAccountsReceivable();

const opening = computed(() => accountsBalanceStore.openingTransaction);

const showPaymentModal = ref(false);
const selectedTransaction = ref(null);
const agingFilter = ref(null); // null | 'al_dia' | 'vencido' | 'moroso'
const statusFilter = ref("all"); // 'all' | 'pending' | 'partial' | 'written_off'
const searchQuery = ref("");
const isLoading = ref(true);

const editingMetaTxId = ref(null);
const metaForm = ref({ promisedPaymentDate: "", receivableNote: "" });
const showWriteOffModal = ref(false);
const writeOffTarget = ref(null);
const writeOffReason = ref("");
const isWritingOff = ref(false);

const agingBucketMap = {
  al_dia: "current",
  vencido: "overdue_under_30",
  moroso: "overdue_over_30",
};

const agingSummary = computed(() => {
  const summary = {
    al_dia: { total: 0, count: 0 },
    vencido: { total: 0, count: 0 },
    moroso: { total: 0, count: 0 },
  };
  for (const tx of pendingTransactions.value) {
    const bal = Number(tx.balance || 0);
    if (tx.agingBucket === "overdue_over_30") {
      summary.moroso.total += bal;
      summary.moroso.count += 1;
    } else if (tx.agingBucket === "overdue_under_30") {
      summary.vencido.total += bal;
      summary.vencido.count += 1;
    } else {
      summary.al_dia.total += bal;
      summary.al_dia.count += 1;
    }
  }
  return summary;
});

const statusPills = computed(() => {
  const list = pendingTransactions.value;
  return [
    { label: "Todas", value: "all", count: list.length },
    {
      label: "Pendientes",
      value: "pending",
      count: list.filter((t) => t.paymentStatus === "pending").length,
    },
    {
      label: "Parciales",
      value: "partial",
      count: list.filter((t) => t.paymentStatus === "partial").length,
    },
    {
      label: "Castigados",
      value: "written_off",
      count: writtenOffTransactions.value.length,
    },
  ];
});

const clientPhoneMap = computed(() => {
  const map = {};
  for (const client of clientStore.clients || []) {
    if (client.uuid) {
      map[client.uuid] = client.phone || "";
    }
  }
  return map;
});

const hasActiveFilters = computed(
  () =>
    agingFilter.value !== null ||
    statusFilter.value !== "all" ||
    searchQuery.value.trim().length > 0
);

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function toggleAgingFilter(key) {
  if (statusFilter.value === "written_off") {
    statusFilter.value = "all";
  }
  agingFilter.value = agingFilter.value === key ? null : key;
}

function resetAgingFilter() {
  agingFilter.value = null;
  if (statusFilter.value === "written_off") {
    statusFilter.value = "all";
  }
}

function selectStatusFilter(value) {
  statusFilter.value = value;
  if (value === "written_off") {
    agingFilter.value = null;
  }
}

function clearAllFilters() {
  agingFilter.value = null;
  statusFilter.value = "all";
  searchQuery.value = "";
}

const filteredWrittenOffTransactions = computed(() => {
  const query = normalizeText(searchQuery.value);
  if (!query) return writtenOffTransactions.value;
  return writtenOffTransactions.value.filter((tx) => {
    const name = normalizeText(tx.clientName || "Cliente Anónimo");
    const phone = normalizeText(clientPhoneMap.value[tx.clientId] || tx.clientPhone || "");
    return name.includes(query) || phone.includes(query);
  });
});

const filteredReceivablesByClient = computed(() => {
  const query = normalizeText(searchQuery.value);
  const expectedBucket = agingFilter.value ? agingBucketMap[agingFilter.value] : null;

  return receivablesByClient.value
    .filter((group) => {
      if (!query) return true;
      const name = normalizeText(group.clientName);
      const phone = normalizeText(clientPhoneMap.value[group.clientId] || "");
      return name.includes(query) || phone.includes(query);
    })
    .map((group) => {
      const matchingTransactions = group.transactions.filter((t) => {
        if (expectedBucket && t.agingBucket !== expectedBucket) {
          return false;
        }
        if (statusFilter.value === "pending" && t.paymentStatus !== "pending") {
          return false;
        }
        if (statusFilter.value === "partial" && t.paymentStatus !== "partial") {
          return false;
        }
        return true;
      });
      return {
        ...group,
        transactions: matchingTransactions,
        totalPending: matchingTransactions.reduce(
          (sum, t) => sum + Number(t.balance || 0),
          0
        ),
      };
    })
    .filter((group) => group.transactions.length > 0);
});

onMounted(async () => {
  try {
    isLoading.value = true;
    const tasks = [transactionStore.fetchPendingTransactions()];

    if (!clientStore.clients?.length && route.params.businessId) {
      tasks.push(clientStore.fetchClients(route.params.businessId));
    }

    if (
      !accountsBalanceStore.openingTransaction &&
      accountsBalanceStore.loadFromDailySummary
    ) {
      tasks.push(accountsBalanceStore.loadFromDailySummary());
    }

    await Promise.all(tasks);
  } catch (error) {
    console.error("❌ Error cargando cuentas por cobrar:", error);
  } finally {
    isLoading.value = false;
  }
});

function openMetaEditor(transaction) {
  editingMetaTxId.value = transaction.uuid;
  let dateVal = "";
  if (transaction.promisedPaymentDate) {
    const d = transaction.promisedPaymentDate.toDate
      ? transaction.promisedPaymentDate.toDate()
      : new Date(transaction.promisedPaymentDate);
    if (!Number.isNaN(d.getTime())) {
      dateVal = d.toISOString().split("T")[0];
    }
  }
  metaForm.value = {
    promisedPaymentDate: dateVal,
    receivableNote: transaction.receivableNote || "",
  };
}

async function saveMetaEditor(txId) {
  try {
    await updateReceivableMeta(txId, {
      promisedPaymentDate: metaForm.value.promisedPaymentDate || null,
      receivableNote: metaForm.value.receivableNote || null,
    });
    editingMetaTxId.value = null;
    success("Seguimiento de cobranza guardado");
  } catch (err) {
    warning("No se pudo guardar el seguimiento: " + err.message);
  }
}

function sendWhatsAppReminder(transaction, group) {
  const rawPhone = String(clientPhoneMap.value[group.clientId] || "").replace(/\D/g, "");
  const phone = rawPhone ? (rawPhone.startsWith("51") ? rawPhone : `51${rawPhone}`) : "";
  const msg = encodeURIComponent(
    `Hola ${group.clientName}, te recordamos amablemente el saldo pendiente de S/ ${Number(
      transaction.balance || 0
    ).toFixed(2)} correspondiente a la compra del ${formatDate(transaction.createdAt)}. ¡Gracias!`
  );
  const url = phone ? `https://wa.me/${phone}?text=${msg}` : `https://wa.me/?text=${msg}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

function openWriteOffModal(transaction) {
  writeOffTarget.value = transaction;
  writeOffReason.value = "";
  showWriteOffModal.value = true;
}

function closeWriteOffModal() {
  showWriteOffModal.value = false;
  writeOffTarget.value = null;
  writeOffReason.value = "";
}

async function confirmWriteOff() {
  if (!writeOffTarget.value) return;
  isWritingOff.value = true;
  try {
    const { amountToWriteOff } = await writeOffReceivable(
      writeOffTarget.value,
      writeOffReason.value
    );
    closeWriteOffModal();
    warning(
      `Se castigó S/ ${amountToWriteOff.toFixed(2)} como incobrable. Ver Estado de Resultados`,
      {
        duration: 4500,
        actionLink: {
          text: "Ver Estado de Resultados",
          route: `/business/${route.params.businessId}/income-statement`,
        },
      }
    );
  } catch (err) {
    warning("No se pudo castigar la cuenta: " + err.message);
  } finally {
    isWritingOff.value = false;
  }
}

function openPaymentModal(transaction) {
  if (!opening.value) {
    warning("Debes aperturar antes de registrar transacciones en cuentas por cobrar");
    return;
  }
  if (!isPremium.value) {
    premium("Registra pagos parciales y gestiona mejor tus cuentas por cobrar.", {
      actionLink: {
        text: "Actualiza a Wala Pro",
        route: `/business/${route.params.businessId}/pro`,
      },
    });
    return;
  }
  selectedTransaction.value = transaction;
  showPaymentModal.value = true;
}

function handlePaymentSuccess() {
  showPaymentModal.value = false;
  selectedTransaction.value = null;
  success("Pago registrado exitosamente en la cuenta del cliente");
}

function getClientInitials(name) {
  const parts = String(name || "C")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatAmount(value) {
  return Number(value || 0).toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(timestamp) {
  if (!timestamp) return "-";
  const date = timestamp.toDate
    ? timestamp.toDate()
    : timestamp.seconds
      ? new Date(timestamp.seconds * 1000)
      : new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("es-PE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getTransactionTotal(transaction) {
  return Number(transaction.total || transaction.amount || 0);
}
</script>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
