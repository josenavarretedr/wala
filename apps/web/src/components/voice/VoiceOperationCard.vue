<template>
  <article
    class="wala-slide overflow-hidden rounded-2xl border bg-wala-surface transition-colors"
    :class="cardBorderClass"
  >
    <!-- Header -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-wala-divider/70 bg-wala-paper px-3.5 py-2.5 sm:px-4"
    >
      <div class="flex min-w-0 items-center gap-2">
        <label
          v-if="multiMode && item.saveStatus !== 'saved'"
          class="inline-flex cursor-pointer items-center"
        >
          <input
            type="checkbox"
            :checked="Boolean(item.selected)"
            class="h-4 w-4 rounded border-wala-divider accent-wala-primary"
            @change="$emit('toggle-select', index)"
          />
        </label>

        <span
          class="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
          :class="[typeBadge.bgClass, typeBadge.textClass, typeBadge.borderClass]"
        >
          {{ typeBadge.label }}
        </span>

        <span
          class="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
          :class="[readinessBadge.bgClass, readinessBadge.textClass, readinessBadge.borderClass]"
        >
          <CheckCircle v-if="item.saveStatus === 'saved' || item.readiness === 'ready'" class="h-3 w-3" />
          <WarningTriangle v-else-if="item.readiness === 'needs_input' && item.saveStatus !== 'failed'" class="h-3 w-3" />
          <WarningCircle v-else class="h-3 w-3" />
          {{ readinessBadge.label }}
        </span>
      </div>

      <span class="font-mono text-base font-bold tabular-nums text-wala-ink">
        {{ formatVoiceMoney(tx?.amount ?? item.summary?.total ?? 0) }}
      </span>
    </div>

    <!-- Body -->
    <div class="space-y-3 p-3.5 sm:p-4">
      <!-- Income Summary -->
      <div v-if="item.type === 'income' && tx" class="space-y-2.5">
        <ul v-if="tx.items?.length" class="divide-y divide-wala-divider/50 rounded-xl border border-wala-divider/70 bg-wala-paper/70 px-3">
          <li
            v-for="(line, lIdx) in tx.items"
            :key="lIdx"
            class="flex items-start justify-between gap-2 py-2 text-xs"
          >
            <div class="min-w-0">
              <p class="font-semibold text-wala-ink">
                <span class="font-mono tabular-nums">{{ line.quantity }}</span>
                <span v-if="line.unit" class="text-wala-ink-muted"> {{ line.unit }}</span>
                · {{ line.description || 'Producto' }}
              </p>
              <p
                v-if="line.variantLabel || line.presentationName || line.discount"
                class="mt-0.5 text-[11px] text-wala-ink-muted"
              >
                <span v-if="line.variantLabel">{{ line.variantLabel }}</span>
                <span v-if="line.presentationName">
                  <template v-if="line.variantLabel"> · </template>{{ line.presentationName }}
                </span>
                <span v-if="line.discount">
                  <template v-if="line.variantLabel || line.presentationName"> · </template>
                  Desc. {{ line.discount.type === 'percentage' ? `${line.discount.value}%` : formatVoiceMoney(line.discount.value) }}
                </span>
              </p>
            </div>
            <span class="shrink-0 font-mono text-xs font-semibold tabular-nums text-wala-ink-secondary">
              {{ formatVoiceMoney((Number(line.price) || 0) * (Number(line.quantity) || 0)) }}
            </span>
          </li>
        </ul>

        <div class="flex flex-wrap gap-1.5 text-[11px] text-wala-ink-secondary">
          <span class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ formatAccountLabel(displayPaymentMethod) }} · {{ formatPaymentStatusLabel(tx.paymentStatus) }}
          </span>
          <span v-if="Number(tx.balance) > 0" class="rounded-lg border border-wala-divider bg-wala-highlight px-2 py-1 font-mono tabular-nums text-wala-ink">
            Saldo: {{ formatVoiceMoney(tx.balance) }}
          </span>
          <span class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ formatSalesChannelLabel(tx.salesChannel) }}
            <template v-if="tx.deliveryPlatformName || tx.deliveryPlatform">
              · {{ tx.deliveryPlatformName || tx.deliveryPlatform }}
            </template>
          </span>
          <span v-if="tx.clientName" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ tx.clientName }}
          </span>
          <span v-if="tx.deliveryAddress" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ tx.deliveryAddress }}
          </span>
          <span v-if="Number(tx.packagingCost) > 0" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1 font-mono tabular-nums">
            Envases: {{ formatVoiceMoney(tx.packagingCost) }}
          </span>
          <span v-if="Number(tx.deliveryCost) > 0" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1 font-mono tabular-nums">
            Delivery: {{ tx.isDeliveryFree ? 'Gratis' : formatVoiceMoney(tx.deliveryCost) }}
          </span>
          <span v-if="Number(tx.platformCommissionAmount) > 0" class="rounded-lg border border-wala-divider bg-wala-muted px-2 py-1 font-mono tabular-nums">
            Com. ref.: {{ formatVoiceMoney(tx.platformCommissionAmount) }}
          </span>
          <span v-if="tx.detraction?.applies || Number(tx.detractionAmount) > 0" class="rounded-lg border border-wala-divider bg-wala-highlight px-2 py-1 font-mono tabular-nums text-wala-ink">
            SPOT: {{ formatVoiceMoney(tx.detraction?.amount ?? tx.detractionAmount) }}
          </span>
        </div>
      </div>

      <!-- Expense Summary -->
      <div v-else-if="item.type === 'expense' && tx" class="space-y-2">
        <p class="text-sm font-semibold text-wala-ink">
          {{ tx.description || item.summary?.title || 'Gasto operativo' }}
        </p>
        <div class="flex flex-wrap gap-1.5 text-[11px] text-wala-ink-secondary">
          <span v-if="tx.category" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1 font-medium">
            {{ formatExpenseCategory(tx.category) }}
          </span>
          <span class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ formatAccountLabel(displayPaymentMethod) }} · {{ formatPaymentStatusLabel(tx.paymentStatus) }}
          </span>
          <span v-if="tx.supplierName" class="rounded-lg border border-wala-divider bg-wala-paper px-2 py-1">
            {{ tx.supplierName }}
          </span>
          <span v-if="tx.paylabor" class="rounded-lg border border-wala-divider bg-wala-muted px-2 py-1">
            {{ formatLaborRole(tx.paylabor) }}
          </span>
          <span v-if="tx.overheadUsage" class="rounded-lg border border-wala-divider bg-wala-muted px-2 py-1">
            {{ formatOverheadUsage(tx.overheadUsage, tx.splits) }}
          </span>
          <span v-if="tx.notes" class="rounded-lg border border-wala-divider bg-wala-quote px-2 py-1 italic">
            {{ tx.notes }}
          </span>
        </div>
      </div>

      <!-- Transfer Summary -->
      <div v-else-if="item.type === 'transfer' && tx" class="space-y-2">
        <p class="text-sm font-semibold text-wala-ink">
          {{ formatAccountLabel(tx.fromAccount) }} → {{ formatAccountLabel(tx.toAccount) }}
        </p>
        <p v-if="tx.notes" class="text-xs italic text-wala-ink-muted">
          {{ tx.notes }}
        </p>
      </div>

      <!-- Block Reasons / Save Error -->
      <div
        v-if="item.blockReasons?.length"
        class="rounded-xl border border-wala-out/30 bg-wala-out-soft px-3 py-2 text-xs text-wala-out"
      >
        <p v-for="(reason, rIdx) in item.blockReasons" :key="rIdx" class="font-medium">
          {{ reason.message }}
        </p>
      </div>

      <div
        v-if="item.saveError"
        class="rounded-xl border border-wala-out/30 bg-wala-out-soft px-3 py-2 text-xs text-wala-out"
      >
        {{ item.saveError }}
      </div>

      <!-- Inline Quick Fixes -->
      <div
        v-if="showInlineFixes"
        class="space-y-3 rounded-xl border border-wala-divider bg-wala-quote p-3"
      >
        <p class="text-[11px] font-bold uppercase tracking-wide text-wala-ink-secondary">
          Resolver en 1 toque
        </p>

        <div
          v-for="(fix, fIdx) in item.inlineFixes"
          :key="`${fix.type}-${fix.field}-${fIdx}`"
          class="space-y-1.5 border-t border-wala-divider/60 pt-2.5 first:border-t-0 first:pt-0"
        >
          <p class="text-xs font-semibold text-wala-ink">{{ fix.label }}</p>
          <p v-if="fix.message" class="text-[11px] text-wala-ink-secondary">{{ fix.message }}</p>

          <!-- Payment method chips -->
          <div v-if="fix.type === 'payment_method'" class="flex flex-wrap gap-1.5">
            <button
              v-for="opt in fix.options"
              :key="opt.value"
              type="button"
              class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
              @click="emitFix(fix, opt)"
            >
              {{ opt.label }}
            </button>
          </div>

          <!-- Item price / Margin adjust / Amount -->
          <div
            v-else-if="fix.type === 'item_price' || fix.type === 'margin_adjust' || fix.type === 'amount'"
            class="flex flex-wrap items-center gap-2"
          >
            <div class="inline-flex items-center overflow-hidden rounded-xl border border-wala-divider bg-wala-surface">
              <span class="px-2.5 font-mono text-xs text-wala-ink-muted">S/</span>
              <input
                type="number"
                step="0.01"
                min="0"
                :value="getNumericDraft(fix)"
                class="wala-focus w-24 py-1.5 pr-2 font-mono text-xs tabular-nums text-wala-ink focus:outline-none"
                @input="setNumericDraft(fix, $event.target.value)"
                @keyup.enter="commitNumericFix(fix)"
              />
            </div>
            <button
              type="button"
              class="wala-focus min-h-[34px] rounded-xl bg-wala-ink px-3 py-1 text-xs font-semibold text-wala-surface hover:opacity-90"
              @click="commitNumericFix(fix)"
            >
              Aplicar
            </button>
            <button
              v-if="fix.floorPrice"
              type="button"
              class="wala-focus min-h-[34px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
              @click="emitFix(fix, Number(fix.floorPrice))"
            >
              Usar piso {{ formatVoiceMoney(fix.floorPrice) }}
            </button>
          </div>

          <!-- Product match (top-3 + live local search) -->
          <div v-else-if="fix.type === 'product_match'" class="space-y-2">
            <div v-if="fix.candidates?.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in fix.candidates"
                :key="`${cand.productId}-${cand.variantId || ''}`"
                type="button"
                class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-left text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
                @click="emitFix(fix, cand)"
              >
                {{ cand.description }}
                <span v-if="cand.variantLabel" class="text-wala-ink-muted"> ({{ cand.variantLabel }})</span>
                <span v-if="cand.price" class="ml-1 font-mono tabular-nums text-wala-ink-muted">
                  {{ formatVoiceMoney(cand.price) }}
                </span>
              </button>
            </div>

            <input
              type="text"
              data-preserve-case="true"
              :value="getSearchQuery(fix)"
              placeholder="Buscar producto en tu catálogo..."
              class="wala-focus w-full rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs text-wala-ink"
              @input="setSearchQuery(fix, $event.target.value)"
            />

            <div v-if="getLiveMatches(fix, 'product').length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in getLiveMatches(fix, 'product')"
                :key="`live-${cand.productId}-${cand.variantId || ''}`"
                type="button"
                class="wala-focus rounded-xl border border-wala-system/30 bg-wala-system-soft px-2.5 py-1 text-xs font-semibold text-wala-system"
                @click="emitFix(fix, cand)"
              >
                {{ cand.description }}
              </button>
            </div>

            <div class="flex flex-wrap gap-2">
              <button
                v-if="fix.allowCreateNew"
                type="button"
                class="wala-focus inline-flex items-center gap-1 rounded-xl border border-wala-divider bg-wala-surface px-2.5 py-1.5 text-[11px] font-semibold text-wala-ink hover:bg-wala-muted"
                @click="emitFix(fix, { createNew: true })"
              >
                <Plus class="h-3.5 w-3.5" />
                Crear como producto nuevo
              </button>
              <button
                v-if="fix.canOpenManualForNewEntity || (!fix.candidates?.length && !getLiveMatches(fix, 'product').length)"
                type="button"
                class="wala-focus inline-flex items-center gap-1 text-[11px] font-semibold text-wala-primary underline"
                @click="$emit('open-manual', index)"
              >
                ¿No está en catálogo? Abrir en flujo completo
              </button>
            </div>
          </div>

          <!-- Variant chips -->
          <div v-else-if="fix.type === 'variant'" class="flex flex-wrap gap-1.5">
            <button
              v-for="v in fix.variants"
              :key="v.id"
              type="button"
              class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
              @click="emitFix(fix, v)"
            >
              {{ v.label }}
              <span class="ml-1 font-mono text-[10px] tabular-nums text-wala-ink-muted">stock {{ v.stock }}</span>
            </button>
          </div>

          <!-- Client match (top-3 + live local search) -->
          <div v-else-if="fix.type === 'client'" class="space-y-2">
            <div v-if="fix.candidates?.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in fix.candidates"
                :key="cand.id"
                type="button"
                class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
                @click="emitFix(fix, cand)"
              >
                {{ cand.name }}
              </button>
            </div>
            <input
              type="text"
              data-preserve-case="true"
              :value="getSearchQuery(fix)"
              placeholder="Buscar cliente por nombre o teléfono..."
              class="wala-focus w-full rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs text-wala-ink"
              @input="setSearchQuery(fix, $event.target.value)"
            />
            <div v-if="getLiveMatches(fix, 'client').length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in getLiveMatches(fix, 'client')"
                :key="`cli-${cand.id}`"
                type="button"
                class="wala-focus rounded-xl border border-wala-system/30 bg-wala-system-soft px-2.5 py-1 text-xs font-semibold text-wala-system"
                @click="emitFix(fix, cand)"
              >
                {{ cand.name }}
              </button>
            </div>
            <button
              v-if="fix.canOpenManualForNewEntity || (!fix.candidates?.length && !getLiveMatches(fix, 'client').length)"
              type="button"
              class="wala-focus text-[11px] font-semibold text-wala-primary underline"
              @click="$emit('open-manual', index)"
            >
              Crear cliente en flujo completo
            </button>
          </div>

          <!-- Delivery address -->
          <div v-else-if="fix.type === 'delivery_address'" class="flex gap-2">
            <input
              type="text"
              data-preserve-case="true"
              :value="getTextDraft(fix)"
              placeholder="Ej. Av. Larco 450, Miraflores"
              class="wala-focus flex-1 rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs text-wala-ink"
              @input="setTextDraft(fix, $event.target.value)"
              @keyup.enter="emitFix(fix, getTextDraft(fix))"
            />
            <button
              type="button"
              class="wala-focus rounded-xl bg-wala-ink px-3 py-1.5 text-xs font-semibold text-wala-surface hover:opacity-90"
              @click="emitFix(fix, getTextDraft(fix))"
            >
              Listo
            </button>
          </div>

          <!-- Sales channel / Delivery platform -->
          <div v-else-if="fix.type === 'sales_channel'" class="space-y-2">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="ch in fix.channels"
                :key="ch.value"
                type="button"
                class="wala-focus rounded-xl border px-3 py-1.5 text-xs font-semibold"
                :class="
                  tx?.salesChannel === ch.value
                    ? 'border-wala-primary bg-wala-primary-soft text-wala-primary'
                    : 'border-wala-divider bg-wala-surface text-wala-ink hover:bg-wala-muted'
                "
                @click="emitFix(fix, { salesChannel: ch.value })"
              >
                {{ ch.label }}
              </button>
            </div>
            <div v-if="fix.platforms?.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="plat in fix.platforms"
                :key="plat.id"
                type="button"
                class="wala-focus rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
                @click="emitFix(fix, { salesChannel: 'DELIVERY', deliveryPlatform: plat.id })"
              >
                {{ plat.name }}
              </button>
            </div>
          </div>

          <!-- Supplier match (top-3 + live local search) -->
          <div v-else-if="fix.type === 'supplier'" class="space-y-2">
            <div v-if="fix.candidates?.length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in fix.candidates"
                :key="cand.id"
                type="button"
                class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
                @click="emitFix(fix, cand)"
              >
                {{ cand.name }}
              </button>
            </div>
            <input
              type="text"
              data-preserve-case="true"
              :value="getSearchQuery(fix)"
              placeholder="Buscar proveedor en tu catálogo..."
              class="wala-focus w-full rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs text-wala-ink"
              @input="setSearchQuery(fix, $event.target.value)"
            />
            <div v-if="getLiveMatches(fix, 'supplier').length" class="flex flex-wrap gap-1.5">
              <button
                v-for="cand in getLiveMatches(fix, 'supplier')"
                :key="`sup-${cand.id}`"
                type="button"
                class="wala-focus rounded-xl border border-wala-system/30 bg-wala-system-soft px-2.5 py-1 text-xs font-semibold text-wala-system"
                @click="emitFix(fix, cand)"
              >
                {{ cand.name }}
              </button>
            </div>
            <button
              v-if="fix.canOpenManualForNewEntity || (!fix.candidates?.length && !getLiveMatches(fix, 'supplier').length)"
              type="button"
              class="wala-focus text-[11px] font-semibold text-wala-primary underline"
              @click="$emit('open-manual', index)"
            >
              Crear proveedor en flujo completo
            </button>
          </div>

          <!-- Labor role -->
          <div v-else-if="fix.type === 'paylabor'" class="flex flex-wrap gap-1.5">
            <button
              v-for="opt in fix.options"
              :key="opt.value"
              type="button"
              class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
              @click="emitFix(fix, opt)"
            >
              {{ opt.label }}
            </button>
          </div>

          <!-- Overhead usage + MIXED presets -->
          <div v-else-if="fix.type === 'overhead_usage'" class="space-y-2">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="opt in fix.options"
                :key="opt.value"
                type="button"
                class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
                @click="emitFix(fix, opt)"
              >
                {{ opt.label }}
              </button>
            </div>
            <div v-if="fix.splitPresets?.length" class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] text-wala-ink-muted">Mixto rápido:</span>
              <button
                v-for="preset in fix.splitPresets"
                :key="preset.label"
                type="button"
                class="wala-focus rounded-lg border border-wala-divider bg-wala-surface px-2.5 py-1 font-mono text-[11px] font-semibold text-wala-ink hover:bg-wala-muted"
                @click="emitFix(fix, { value: 'MIXED', producePercentage: preset.producePercentage })"
              >
                {{ preset.label }}
              </button>
            </div>
          </div>

          <!-- Transfer direction -->
          <div v-else-if="fix.type === 'transfer_direction'" class="flex flex-wrap gap-1.5">
            <button
              v-for="(opt, oIdx) in fix.options"
              :key="oIdx"
              type="button"
              class="wala-focus min-h-[36px] rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:border-wala-primary hover:bg-wala-primary-soft"
              @click="emitFix(fix, opt)"
            >
              {{ opt.label }}
            </button>
          </div>

          <!-- Stock confirm toggle -->
          <label
            v-else-if="fix.type === 'stock_confirm'"
            class="flex cursor-pointer items-start gap-2 rounded-xl border border-wala-divider bg-wala-surface p-2.5 text-xs font-medium text-wala-ink"
          >
            <input
              type="checkbox"
              class="mt-0.5 h-4 w-4 accent-wala-primary"
              @change="emitFix(fix, $event.target.checked)"
            />
            <span>Confirmar venta igual (descontar hasta 0).</span>
          </label>

          <!-- Low confidence confirm -->
          <button
            v-else-if="fix.type === 'low_confidence'"
            type="button"
            class="wala-focus inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-wala-divider bg-wala-surface px-3 py-1.5 text-xs font-semibold text-wala-ink hover:bg-wala-muted"
            @click="emitFix(fix, true)"
          >
            <Check class="h-3.5 w-3.5" />
            Los datos se ven bien
          </button>
        </div>
      </div>

      <!-- Footer -->
      <div class="flex flex-wrap items-center justify-between gap-2 border-t border-wala-divider/60 pt-2.5">
        <button
          type="button"
          class="wala-focus inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-wala-ink-secondary hover:bg-wala-muted hover:text-wala-ink"
          @click="$emit('open-manual', index)"
        >
          <EditPencil class="h-3.5 w-3.5" />
          Editar en flujo completo
        </button>
        <button
          v-if="item.saveStatus !== 'saved'"
          type="button"
          class="wala-focus inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-wala-ink-muted hover:bg-wala-out-soft hover:text-wala-out"
          @click="$emit('remove', index)"
        >
          <Trash class="h-3.5 w-3.5" />
          Descartar
        </button>
      </div>
    </div>
  </article>
</template>

<script setup>
import { ref, computed } from 'vue';
import {
  Check,
  CheckCircle,
  WarningTriangle,
  WarningCircle,
  EditPencil,
  Trash,
  Plus,
} from '@iconoir/vue';
import {
  formatVoiceMoney,
  formatAccountLabel,
  formatPaymentStatusLabel,
  formatSalesChannelLabel,
  getOperationTypeBadge,
  getReadinessBadge,
  buildInlinePatchFromFix,
  filterLocalCatalogMatches,
} from '@/services/voice/voiceUiHelpers.js';

const props = defineProps({
  item: {
    type: Object,
    required: true,
  },
  index: {
    type: Number,
    required: true,
  },
  multiMode: {
    type: Boolean,
    default: false,
  },
  catalog: {
    type: Object,
    default: () => ({}),
  },
  deliveryPlatforms: {
    type: Array,
    default: () => [],
  },
});

const emit = defineEmits(['patch', 'toggle-select', 'remove', 'open-manual']);

const numericDrafts = ref({});
const textDrafts = ref({});
const searchQueries = ref({});

const tx = computed(() => props.item?.hydratedPayload || null);
const typeBadge = computed(() => getOperationTypeBadge(props.item?.type));
const readinessBadge = computed(() =>
  getReadinessBadge(props.item?.readiness, props.item?.saveStatus)
);

const cardBorderClass = computed(() => {
  if (props.item?.saveStatus === 'saved') return 'border-wala-in/40';
  if (props.item?.saveStatus === 'failed' || props.item?.readiness === 'blocked') {
    return 'border-wala-out/40';
  }
  return 'border-wala-divider';
});

const displayPaymentMethod = computed(() => {
  const rawMethod = props.item?.rawPayload?.paymentInput?.method;
  return rawMethod || tx.value?.payments?.[0]?.account || tx.value?.account || null;
});

const showInlineFixes = computed(
  () =>
    props.item?.saveStatus !== 'saved' &&
    Array.isArray(props.item?.inlineFixes) &&
    props.item.inlineFixes.length > 0
);

function fixKey(fix) {
  return `${fix.type}:${fix.field}:${fix.itemIndex ?? ''}`;
}

function getNumericDraft(fix) {
  const key = fixKey(fix);
  if (Object.prototype.hasOwnProperty.call(numericDrafts.value, key)) {
    return numericDrafts.value[key];
  }
  return fix.currentValue > 0 ? fix.currentValue : '';
}

function setNumericDraft(fix, val) {
  numericDrafts.value = { ...numericDrafts.value, [fixKey(fix)]: val };
}

function commitNumericFix(fix) {
  const raw = getNumericDraft(fix);
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    emitFix(fix, num);
  }
}

function getTextDraft(fix) {
  const key = fixKey(fix);
  if (Object.prototype.hasOwnProperty.call(textDrafts.value, key)) {
    return textDrafts.value[key];
  }
  return fix.currentValue || '';
}

function setTextDraft(fix, val) {
  textDrafts.value = { ...textDrafts.value, [fixKey(fix)]: val };
}

function getSearchQuery(fix) {
  return searchQueries.value[fixKey(fix)] || '';
}

function setSearchQuery(fix, val) {
  searchQueries.value = { ...searchQueries.value, [fixKey(fix)]: val };
}

function getLiveMatches(fix, kind) {
  const query = getSearchQuery(fix);
  if (!query || query.trim().length < 2) return [];
  const source =
    kind === 'product'
      ? props.catalog?.productsById
      : kind === 'client'
        ? props.catalog?.clientsById
        : props.catalog?.suppliersById;
  return filterLocalCatalogMatches(source, query, {
    kind,
    excludeAnonymous: Boolean(fix.excludeAnonymous),
    limit: 5,
  });
}

function emitFix(fix, value) {
  const patch = buildInlinePatchFromFix(fix, value);
  if (patch) {
    emit('patch', patch);
  }
}

function formatExpenseCategory(cat) {
  switch (cat) {
    case 'materials':
      return 'Insumos';
    case 'labor':
      return 'Personal';
    case 'overhead':
      return 'Gasto general';
    case 'owner_draw':
      return 'Retiro de dueño';
    default:
      return cat;
  }
}

function formatLaborRole(role) {
  switch (role) {
    case 'DIRECT_SERVICE':
      return 'Atención directa';
    case 'PRODUCTION_SUPPORT':
      return 'Producción';
    case 'ADMIN_SUPPORT':
      return 'Administración';
    default:
      return role;
  }
}

function formatOverheadUsage(usage, splits) {
  if (usage === 'PRODUCE') return 'Producción';
  if (usage === 'ADMIN') return 'Administración';
  if (usage === 'MIXED') {
    if (Array.isArray(splits) && splits.length === 2) {
      const p = Math.round(Number(splits[0]?.percentage || 0.5) * 100);
      return `Mixto ${p}/${100 - p}`;
    }
    return 'Mixto';
  }
  return usage;
}
</script>
