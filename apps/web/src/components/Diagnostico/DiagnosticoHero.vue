<template>
  <section class="bg-dot-grid border-b border-wala-divider py-14 sm:py-20 px-4 md:px-6">
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center max-w-6xl mx-auto">
      <div class="lg:col-span-7 space-y-6">
        <EditorialEyebrow tone="alert">
          Sesión Diagnóstica 1:1 · Cupos limitados por mes
        </EditorialEyebrow>

        <h1
          class="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl text-wala-ink leading-[1.08] tracking-[-0.025em] [text-wrap:balance]"
        >
          Encuentra en 30 minutos exactamente dónde está perdiendo
          <OrganicUnderline tone="primary">
            plata y control
          </OrganicUnderline>
          tu negocio.
        </h1>

        <p class="text-base sm:text-lg text-wala-ink-secondary leading-relaxed max-w-2xl">
          Una auditoría operativa 1:1 con José Navarrete sobre las 7 áreas
          críticas de gestión. Sales sabiendo dónde estás parado, cuáles son tus
          3 frenos prioritarios y qué corregir primero.
        </p>

        <div class="space-y-3 pt-1">
          <WalaButton
            href="#agendar"
            variant="primary"
            size="lg"
            class="w-full sm:w-auto"
          >
            <span>Solicitar mi diagnóstico gratuito (30 min)</span>
            <ArrowRight class="w-4 h-4 stroke-[2] shrink-0" />
          </WalaButton>

          <p class="text-xs sm:text-sm text-wala-ink-muted">
            Videollamada privada · Sin compromiso comercial · Metodología alineada a OIT.
          </p>
        </div>
      </div>

      <!-- Tarjeta de credencial (1 solo nivel, cero sombra inflada) -->
      <div class="lg:col-span-5">
        <div class="bg-wala-surface border border-wala-divider rounded-xl p-6 space-y-5">
          <div class="flex items-center gap-4">
            <img
              :src="LANDING_ASSETS.joseOitCredencial"
              alt="José Navarrete frente al emblema de la OIT"
              loading="lazy"
              decoding="async"
              class="w-16 h-16 rounded-xl object-cover border border-wala-divider shrink-0 saturate-[0.9] contrast-[1.04]"
            />

            <div class="min-w-0">
              <h2 class="font-display font-bold text-lg text-wala-ink leading-snug">
                José Navarrete
              </h2>
              <p class="text-sm text-wala-ink-secondary">
                Fundador de WALA · Metodólogo Empresarial
              </p>
            </div>
          </div>

          <div class="border-t border-wala-divider pt-4 space-y-3">
            <div
              v-for="credential in credentials"
              :key="credential"
              class="flex items-start gap-2.5 text-sm text-wala-ink-secondary leading-relaxed"
            >
              <Check class="w-4 h-4 text-wala-system stroke-[2.2] shrink-0 mt-0.5" />
              <span>{{ credential }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ArrowRight, Check } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import OrganicUnderline from '@/components/ui/editorial/OrganicUnderline.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { LANDING_ASSETS } from '@/config/landingAssets';

const credentials = [
  'Metodología alineada a SIYB / MESUN (OIT)',
  'Fundador de WALA, plataforma financiera y operativa para negocios en LATAM',
  'Jurado en programas de fortalecimiento empresarial (Crece Emprendedora · UE / Cooperación Alemana)',
];
</script>
