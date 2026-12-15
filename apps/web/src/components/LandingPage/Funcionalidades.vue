<template>
  <section
    id="producto"
    class="scroll-mt-16 bg-wala-surface border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-12 md:mb-16">
        <EditorialEyebrow tone="system">
          Tu Copiloto Diario
        </EditorialEyebrow>

        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Así se ve tu negocio
          <span class="text-wala-system">ordenado en minutos</span>
        </h2>

        <p class="text-base md:text-lg text-wala-ink-secondary leading-relaxed">
          Sin Excel complicados ni lenguaje contable. Hecho para la operación
          real desde tu celular.
        </p>
      </div>

      <!-- 3 bloques abiertos: 1 solo contenedor por preview + copy libre debajo -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-8">
        <!-- Bloque 1: Caja diaria -->
        <article class="space-y-4" data-motion-group="func">
          <div
            class="bg-wala-paper border border-wala-divider rounded-xl p-4 space-y-3"
          >
            <img
              v-if="LANDING_ASSETS.appCaja && !imgErrors.appCaja"
              :src="LANDING_ASSETS.appCaja"
              alt="Caja diaria en WALA"
              loading="lazy"
              decoding="async"
              class="w-full aspect-[16/10] object-cover rounded-lg"
              @error="imgErrors.appCaja = true"
            />
            <template v-else>
              <div
                class="flex items-center justify-between border-b border-wala-divider pb-2.5"
              >
                <span
                  class="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink"
                >
                  <Cash class="w-4 h-4 text-wala-system stroke-[1.8]" />
                  Venta rápida
                </span>
                <span
                  class="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-wala-system-soft text-wala-system"
                >
                  9 seg
                </span>
              </div>
              <div class="grid grid-cols-2 divide-x divide-wala-divider">
                <div class="pr-3">
                  <span class="block text-xs text-wala-ink-muted">Efectivo</span>
                  <span class="font-display text-base font-extrabold text-wala-ink tabular-nums">
                    S/ 310.00
                  </span>
                </div>
                <div class="pl-3">
                  <span class="block text-xs text-wala-ink-muted">Yape / Transf.</span>
                  <span class="font-display text-base font-extrabold text-wala-ink tabular-nums">
                    S/ 245.00
                  </span>
                </div>
              </div>
              <div
                class="flex items-center justify-between pt-2.5 border-t border-wala-divider text-xs font-bold text-wala-in"
              >
                <span>Total conciliado</span>
                <span class="font-display text-sm tabular-nums">S/ 555.00</span>
              </div>
            </template>
          </div>

          <div class="space-y-1.5">
            <h3 class="font-display text-xl font-bold text-wala-ink">
              Caja diaria sin confusiones
            </h3>
            <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
              Registra ventas y separa efectivo de Yape o transferencias en
              menos de 10 segundos.
            </p>
          </div>
        </article>

        <!-- Bloque 2: Costos y gastos -->
        <article class="space-y-4" data-motion-group="func">
          <div
            class="bg-wala-paper border border-wala-divider rounded-xl p-4 space-y-3"
          >
            <img
              v-if="LANDING_ASSETS.appGastos && !imgErrors.appGastos"
              :src="LANDING_ASSETS.appGastos"
              alt="Costos y gastos bajo control en WALA"
              loading="lazy"
              decoding="async"
              class="w-full aspect-[16/10] object-cover rounded-lg"
              @error="imgErrors.appGastos = true"
            />
            <template v-else>
              <div
                class="flex items-center justify-between border-b border-wala-divider pb-2.5"
              >
                <span
                  class="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink"
                >
                  <Wallet class="w-4 h-4 text-wala-system stroke-[1.8]" />
                  Gastos clasificados
                </span>
                <span
                  class="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-wala-muted text-wala-ink-secondary"
                >
                  Mes actual
                </span>
              </div>
              <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between">
                  <span class="text-wala-ink-secondary">Insumos y mercadería</span>
                  <span class="font-display font-bold text-wala-ink tabular-nums">
                    S/ 1,450
                  </span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-wala-ink-secondary">Alquiler, luz y fijos</span>
                  <span class="font-display font-bold text-wala-ink tabular-nums">
                    S/ 980
                  </span>
                </div>
              </div>
              <div
                class="flex items-center justify-between pt-2.5 border-t border-wala-divider text-xs font-bold text-wala-primary"
              >
                <span>Retiro personal separado</span>
                <span class="font-display text-sm tabular-nums">S/ 600</span>
              </div>
            </template>
          </div>

          <div class="space-y-1.5">
            <h3 class="font-display text-xl font-bold text-wala-ink">
              Costos y gastos bajo control
            </h3>
            <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
              Separa retiros personales, alquiler, luz e insumos para saber
              cuánto necesitas cubrir antes de ganar.
            </p>
          </div>
        </article>

        <!-- Bloque 3: Inventario y reportes -->
        <article class="space-y-4" data-motion-group="func">
          <div
            class="bg-wala-paper border border-wala-divider rounded-xl p-4 space-y-3"
          >
            <img
              v-if="LANDING_ASSETS.appReporte && !imgErrors.appReporte"
              :src="LANDING_ASSETS.appReporte"
              alt="Inventario y reportes claros en WALA"
              loading="lazy"
              decoding="async"
              class="w-full aspect-[16/10] object-cover rounded-lg"
              @error="imgErrors.appReporte = true"
            />
            <template v-else>
              <div
                class="flex items-center justify-between border-b border-wala-divider pb-2.5"
              >
                <span
                  class="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-wala-ink"
                >
                  <Package class="w-4 h-4 text-wala-system stroke-[1.8]" />
                  Stock y cierre semanal
                </span>
                <span
                  class="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-wala-in-soft text-wala-in"
                >
                  En positivo
                </span>
              </div>
              <div class="space-y-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="text-wala-ink-secondary">Stock en unidad real</span>
                  <span class="font-display font-bold text-wala-ink tabular-nums">
                    12.5 kg disp.
                  </span>
                </div>
                <div class="w-full h-2 bg-wala-muted rounded-full overflow-hidden">
                  <div class="h-full bg-wala-system rounded-full w-3/4"></div>
                </div>
              </div>
              <div
                class="flex items-center justify-between pt-2.5 border-t border-wala-divider text-xs font-bold text-wala-in"
              >
                <span>Resultado de la semana</span>
                <span class="font-display text-sm tabular-nums">+S/ 1,420</span>
              </div>
            </template>
          </div>

          <div class="space-y-1.5">
            <h3 class="font-display text-xl font-bold text-wala-ink">
              Inventario y reportes claros
            </h3>
            <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
              Controla stock por unidad real de venta (incluso fraccionada) y
              revisa si tu semana cerró en positivo.
            </p>
          </div>
        </article>
      </div>

      <!-- Micro-CTA -->
      <div class="text-center mt-10 md:mt-12">
        <WalaButton
          :to="REGISTER_PATH"
          variant="ghost"
          size="md"
          class="!text-wala-system hover:!text-wala-system-hover"
        >
          <span>Explorar la app gratis hoy</span>
          <ArrowRight class="w-4 h-4 stroke-[2]" />
        </WalaButton>
      </div>
    </div>
  </section>
</template>

<script setup>
import { reactive } from 'vue';
import { ArrowRight, Cash, Package, Wallet } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { REGISTER_PATH } from '@/config/ctaLinks';
import { LANDING_ASSETS } from '@/config/landingAssets';

const imgErrors = reactive({
  appCaja: false,
  appGastos: false,
  appReporte: false,
});
</script>
