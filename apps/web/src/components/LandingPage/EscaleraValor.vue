<template>
  <section
    id="escalera"
    class="scroll-mt-16 bg-dot-grid border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-12 md:mb-16">
        <EditorialEyebrow tone="alert">
          Crece a Tu Ritmo
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Un solo sistema, <span class="text-wala-primary">tres niveles</span> de
          claridad
        </h2>
        <p class="text-base md:text-lg text-wala-ink-secondary leading-relaxed">
          Empieza ordenando tu día a día gratis, activa reportes avanzados
          cuando necesites precisión o trabaja 1:1 para destrabar tu negocio en
          2 meses.
        </p>
      </div>

      <!-- Grid de 3 niveles: botón relleno únicamente en Nivel 3 -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <!-- Nivel 1 · WALA Freemium -->
        <div
          class="bg-wala-surface border border-wala-divider rounded-xl p-6 sm:p-7 flex flex-col justify-between"
          data-motion-group="plan"
        >
          <div class="space-y-5">
            <div class="space-y-1.5">
              <span
                class="block font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink-muted"
              >
                Nivel 1
              </span>
              <h3 class="font-display text-2xl font-extrabold text-wala-ink">
                WALA Freemium
              </h3>
              <p class="font-display text-lg font-bold text-wala-system">
                Gratis para siempre
              </p>
              <p class="text-sm text-wala-ink-secondary leading-relaxed pt-1">
                Quieres salir del cuaderno y registrar tu operación hoy.
              </p>
            </div>

            <ul
              class="space-y-3 pt-4 border-t border-wala-divider text-sm text-wala-ink-secondary"
            >
              <li
                v-for="item in freemiumBullets"
                :key="item"
                class="flex items-start gap-2.5"
              >
                <Check class="w-4 h-4 text-wala-system stroke-[2.2] shrink-0 mt-0.5" />
                <span>{{ item }}</span>
              </li>
            </ul>
          </div>

          <div class="mt-8 space-y-2.5">
            <p class="text-xs text-wala-ink-muted text-center">
              Sin tarjeta de crédito.
            </p>
            <WalaButton :to="REGISTER_PATH" variant="outline" size="lg" full-width>
              <span>Crear cuenta gratis</span>
              <ArrowRight class="w-4 h-4 stroke-[2]" />
            </WalaButton>
          </div>
        </div>

        <!-- Nivel 2 · WALA Pro -->
        <div
          class="bg-wala-surface border border-wala-divider rounded-xl p-6 sm:p-7 flex flex-col justify-between"
          data-motion-group="plan"
        >
          <div class="space-y-5">
            <div class="space-y-1.5">
              <span
                class="block font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink-muted"
              >
                Nivel 2
              </span>
              <h3 class="font-display text-2xl font-extrabold text-wala-ink">
                WALA Pro
              </h3>
              <p class="font-display text-lg font-bold text-wala-ink">
                Prueba 7 días gratis
              </p>
              <p class="text-sm text-wala-ink-secondary leading-relaxed pt-1">
                Ya registras datos y necesitas reportes, alertas y visibilidad
                real.
              </p>
            </div>

            <ul
              class="space-y-3 pt-4 border-t border-wala-divider text-sm text-wala-ink-secondary"
            >
              <li
                v-for="(item, idx) in proBullets"
                :key="item"
                class="flex items-start gap-2.5"
              >
                <Check class="w-4 h-4 text-wala-system stroke-[2.2] shrink-0 mt-0.5" />
                <span :class="idx === 0 ? 'font-semibold text-wala-ink' : ''">
                  {{ item }}
                </span>
              </li>
            </ul>
          </div>

          <div class="mt-8 space-y-2.5">
            <p class="text-xs text-wala-ink-muted text-center">
              Cancela cuando quieras.
            </p>
            <WalaButton
              :to="`${REGISTER_PATH}?plan=pro`"
              variant="outline-system"
              size="lg"
              full-width
            >
              <span>Probar 7 días gratis</span>
              <ArrowRight class="w-4 h-4 stroke-[2]" />
            </WalaButton>
          </div>
        </div>

        <!-- Nivel 3 · Acompañamiento 1:1 (Destacada — ÚNICO botón relleno) -->
        <div
          class="relative bg-wala-surface border-2 border-wala-primary rounded-xl p-6 sm:p-7 flex flex-col justify-between"
          data-motion-group="plan"
        >
          <span
            class="absolute -top-3.5 right-5 px-3 py-1 rounded-full bg-wala-primary text-white font-display text-xs font-bold uppercase tracking-[0.12em]"
          >
            Método WALA
          </span>

          <div class="space-y-5">
            <div class="space-y-1.5">
              <span
                class="block font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-primary"
              >
                Nivel 3
              </span>
              <h3 class="font-display text-2xl font-extrabold text-wala-ink">
                Acompañamiento 1:1
              </h3>
              <div>
                <p class="font-display text-lg font-bold text-wala-ink">
                  Programa de 2 meses
                </p>
                <p class="text-xs font-semibold text-wala-primary">
                  Postulación vía diagnóstico gratuito
                </p>
              </div>
              <p class="text-sm text-wala-ink-secondary leading-relaxed pt-1">
                Ya facturas, sientes fugas o desorden y quieres criterio
                directivo 1:1.
              </p>
            </div>

            <ul
              class="space-y-3 pt-4 border-t border-wala-divider text-sm text-wala-ink-secondary"
            >
              <li
                v-for="item in acompBullets"
                :key="item"
                class="flex items-start gap-2.5"
              >
                <Check class="w-4 h-4 text-wala-system stroke-[2.2] shrink-0 mt-0.5" />
                <span>{{ item }}</span>
              </li>
            </ul>
          </div>

          <div class="mt-7 space-y-4">
            <div
              class="bg-wala-quote border-t border-wala-divider px-4 py-3 rounded-lg text-xs text-wala-ink-secondary leading-relaxed"
            >
              <strong class="text-wala-ink font-semibold">
                Garantía de claridad:
              </strong>
              si en 2 meses de acompañamiento no tienes más claridad sobre tu
              negocio que hoy, no te cobramos.
            </div>

            <WalaButton
              :to="DIAGNOSTICO_PATH"
              variant="primary"
              size="lg"
              full-width
            >
              <span>Agendar diagnóstico (30 min)</span>
              <ArrowRight class="w-4 h-4 stroke-[2]" />
            </WalaButton>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ArrowRight, Check } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { DIAGNOSTICO_PATH, REGISTER_PATH } from '@/config/ctaLinks';

const freemiumBullets = [
  'Registro diario de ventas y gastos',
  'Separación de cuentas y retiros personales',
  'Control básico de stock y clientes',
  '100% web móvil, sin instalar nada',
];

const proBullets = [
  'Todo lo de Freemium, más:',
  'Reportes semanales y mensuales claros',
  'Alertas de stock bajo y flujo proyectado',
  'Comparativa de resultados mes a mes',
  'Visibilidad real de márgenes por producto',
];

const acompBullets = [
  'Diagnóstico inicial en 7 áreas y 21 indicadores',
  '3 ciclos / 7 sesiones 1:1 con José Navarrete',
  'Plan de acción focalizado en tus 3 frenos críticos',
  'WALA Pro incluido durante todo el programa',
];
</script>
