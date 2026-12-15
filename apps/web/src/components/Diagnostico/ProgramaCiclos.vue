<template>
  <section class="bg-wala-surface border-b border-wala-divider py-14 md:py-24 px-4 md:px-6">
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-12 md:mb-14">
        <EditorialEyebrow tone="alert">
          Si decides continuar acompañado
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-4xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Así funciona el acompañamiento 1:1 del Método WALA
        </h2>
        <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
          Dos meses de trabajo focalizado en tus 3 áreas críticas para pasar de apagar incendios a operar con números claros.
        </p>
      </div>

      <!-- Layout editorial 2 columnas: Foto acompañamiento real + 3 ciclos abiertos -->
      <div class="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-12 items-center">
        <figure class="m-0">
          <div class="aspect-[4/3] rounded-xl overflow-hidden border border-wala-divider bg-wala-muted">
            <img
              :src="LANDING_ASSETS.acompanamientoSalon"
              alt="Acompañamiento 1:1 de José Navarrete en negocio real en Chiclayo"
              loading="lazy"
              decoding="async"
              class="w-full h-full object-cover object-center saturate-[0.9] contrast-[1.04]"
            />
          </div>
          <figcaption class="mt-2.5 font-mono text-xs text-wala-ink-muted">
            FIG. 04 · Seguimiento 1:1 en negocio real — Chiclayo
          </figcaption>
        </figure>

        <div class="divide-y divide-wala-divider border-y border-wala-divider">
          <div
            v-for="cycle in cycles"
            :key="cycle.num"
            class="py-5 space-y-1.5"
          >
            <div class="flex items-center gap-2.5">
              <span class="font-mono text-xs font-semibold text-wala-primary tabular-nums">
                {{ cycle.num }}
              </span>
              <span class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink-muted">
                {{ cycle.kicker }}
              </span>
            </div>
            <h3 class="font-display font-bold text-lg text-wala-ink leading-snug">
              {{ cycle.title }}
            </h3>
            <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
              {{ cycle.description }}
            </p>
          </div>
        </div>
      </div>

      <!-- Garantía alineada con Nivel 3 de Home.vue -->
      <div
        class="mt-10 bg-wala-quote border-t border-wala-divider rounded-xl p-6 space-y-2 text-sm sm:text-base text-wala-ink-secondary leading-relaxed"
      >
        <p class="font-medium text-wala-ink">
          Incluye: 7 sesiones privadas en 2 meses + acceso completo a WALA Pro + Expediente de Seguimiento con trazabilidad.
        </p>
        <p>
          <strong class="font-semibold text-wala-ink">Garantía de Claridad Total:</strong>
          Si tras 2 meses de acompañamiento no tienes más claridad sobre tu negocio que hoy, no te cobramos.
        </p>
      </div>
    </div>
  </section>
</template>

<script setup>
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import { LANDING_ASSETS } from '@/config/landingAssets';

const cycles = [
  {
    num: '01',
    kicker: 'Ciclo 1',
    title: 'Comprensión y arranque',
    description:
      'Bajamos a tierra tus 3 frenos críticos y co-diseñamos tu primer plan de acción sobre tu operación real.',
  },
  {
    num: '02',
    kicker: 'Ciclo 2',
    title: 'Ajuste y consolidación',
    description:
      'Medimos cumplimiento sesión a sesión, corregimos desvíos en caja, costos o stock y fortalecemos el hábito.',
  },
  {
    num: '03',
    kicker: 'Ciclo 3',
    title: 'Autonomía y cierre',
    description:
      'Reevaluamos tus 21 indicadores (comparativa Pre vs. Post) para dejarte operando de forma autónoma con tu Expediente WALA.',
  },
];
</script>
