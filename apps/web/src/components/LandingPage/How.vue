<template>
  <section
    id="how-section"
    class="scroll-mt-16 bg-wala-surface border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-10 md:mb-14">
        <EditorialEyebrow tone="system">
          Diagnóstico Gratuito
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          ¿Qué pasa si decides empezar con el diagnóstico de
          <span class="text-wala-system">30 minutos</span>?
        </h2>
        <p class="text-base md:text-lg text-wala-ink-secondary max-w-xl mx-auto leading-relaxed">
          Una sesión privada 1:1 para radiografiar tu negocio sin presiones
          comerciales.
        </p>
      </div>

      <!-- Doodle checklist + cronómetro en mix-blend-mode: multiply -->
      <div class="flex justify-center mb-8 md:mb-10 doodle-multiply" aria-hidden="true">
        <svg width="150" height="98" viewBox="0 0 260 170" fill="none">
          <rect width="260" height="170" fill="#FFFFFF" />
          <path
            d="M 34 26 Q 94 22 146 26 L 144 150 Q 90 154 32 150 Z"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
            stroke-linejoin="round"
          />
          <rect
            x="66"
            y="14"
            width="46"
            height="20"
            rx="5"
            fill="#E7F2F2"
            stroke="#111827"
            stroke-width="5"
          />
          <path
            d="M 50 62 L 58 70 L 72 54 M 84 62 Q 108 60 128 62"
            stroke="#2F6F73"
            stroke-width="5.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            d="M 50 96 L 58 104 L 72 88 M 84 96 Q 108 94 128 96"
            stroke="#111827"
            stroke-width="5.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <path
            d="M 50 128 L 58 136 L 72 120 M 84 128 Q 106 126 122 128"
            stroke="#111827"
            stroke-width="5.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          <circle
            cx="198"
            cy="100"
            r="46"
            fill="#FFFFFF"
            stroke="#111827"
            stroke-width="6"
          />
          <path
            d="M 184 42 L 212 42 M 198 42 L 198 54"
            stroke="#111827"
            stroke-width="6"
            stroke-linecap="round"
          />
          <path
            d="M 198 100 L 198 72 M 198 100 L 222 112"
            stroke="#2F6F73"
            stroke-width="6"
            stroke-linecap="round"
          />
        </svg>
      </div>

      <!-- Flujo abierto 01 -> 02 -> 03 con ScrollTrigger individual en cada conector -->
      <div
        class="grid grid-cols-1 lg:grid-cols-[1fr_64px_1fr_64px_1fr] gap-6 lg:gap-4 items-start border-t border-wala-divider pt-8"
      >
        <!-- Paso 01 -->
        <div class="space-y-3" data-motion-group="how">
          <div class="flex items-center gap-3">
            <span
              class="font-display text-3xl md:text-4xl font-extrabold text-wala-system tabular-nums"
            >
              01
            </span>
            <EditorialEyebrow tone="neutral" variant="kicker">
              Registro breve
            </EditorialEyebrow>
          </div>
          <h3 class="font-display text-xl font-bold text-wala-ink">
            Cuéntanos tu situación
          </h3>
          <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
            Completas un filtro rápido de 1 minuto en
            <span class="font-semibold text-wala-system">wala.lat/diagnostico</span>
            y coordinas tu horario de videollamada por WhatsApp.
          </p>
        </div>

        <!-- Conector 1 -> 2 -->
        <div class="flex justify-center lg:pt-8">
          <OrganicConnector variant="arrow" orientation="responsive" />
        </div>

        <!-- Paso 02 -->
        <div class="space-y-3" data-motion-group="how">
          <div class="flex items-center gap-3">
            <span
              class="font-display text-3xl md:text-4xl font-extrabold text-wala-system tabular-nums"
            >
              02
            </span>
            <EditorialEyebrow tone="neutral" variant="kicker">
              Auditoría en 30 min
            </EditorialEyebrow>
          </div>
          <h3 class="font-display text-xl font-bold text-wala-ink">
            Evaluamos las 7 áreas
          </h3>
          <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
            Revisamos tus números y operación sobre la matriz del Método WALA
            para detectar exactamente tus
            <strong class="font-semibold text-wala-ink">3 frenos críticos</strong>.
          </p>
        </div>

        <!-- Conector 2 -> 3 -->
        <div class="flex justify-center lg:pt-8">
          <OrganicConnector variant="arrow" orientation="responsive" />
        </div>

        <!-- Paso 03 -->
        <div class="space-y-3" data-motion-group="how">
          <div class="flex items-center gap-3">
            <span
              class="font-display text-3xl md:text-4xl font-extrabold text-wala-system tabular-nums"
            >
              03
            </span>
            <EditorialEyebrow tone="neutral" variant="kicker">
              Decisión clara
            </EditorialEyebrow>
          </div>
          <h3 class="font-display text-xl font-bold text-wala-ink">
            Te llevas tu ruta
          </h3>
          <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
            Sales con un plan concreto y decides libremente entre dos salidas:
            ordenar por tu cuenta con
            <strong class="font-semibold text-wala-ink">WALA Pro</strong>
            o avanzar al
            <strong class="font-semibold text-wala-system">Programa 1:1 de 2 meses</strong>.
          </p>
        </div>
      </div>

      <!-- Firma editorial del fundador -->
      <div
        class="border-t border-wala-divider pt-6 mt-10 flex flex-col sm:flex-row items-center justify-between gap-4"
      >
        <div class="flex items-center gap-4 text-left">
          <img
            :src="LANDING_ASSETS.joseAvatar"
            alt="José Navarrete, Consultor certificado OIT y Fundador de WALA"
            loading="lazy"
            decoding="async"
            class="w-16 h-16 rounded-full object-cover object-center border border-wala-divider shrink-0 saturate-[0.9] contrast-[1.04]"
          />
          <div>
            <p class="font-display text-base font-bold text-wala-ink">
              Sesión directa 1:1 con José Navarrete
            </p>
            <p class="text-sm text-wala-ink-secondary">
              Consultor certificado OIT · Fundador de WALA
            </p>
          </div>
        </div>

        <WalaButton
          :to="DIAGNOSTICO_PATH"
          variant="outline-system"
          size="md"
          class="w-full sm:w-auto shrink-0"
        >
          <span>Reservar diagnóstico gratuito</span>
          <ArrowRight class="w-4 h-4 stroke-[2]" />
        </WalaButton>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ArrowRight } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import OrganicConnector from '@/components/ui/editorial/OrganicConnector.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { DIAGNOSTICO_PATH } from '@/config/ctaLinks';
import { LANDING_ASSETS } from '@/config/landingAssets';
</script>
