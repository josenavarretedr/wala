<template>
  <section
    id="cta-section"
    class="scroll-mt-16 bg-wala-ink text-white py-16 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-4xl mx-auto text-center space-y-8">
      <div class="space-y-4">
        <EditorialEyebrow tone="dark">
          Empieza Hoy
        </EditorialEyebrow>

        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-white leading-[1.1] tracking-[-0.02em] max-w-2xl mx-auto [text-wrap:balance]"
        >
          Tu negocio ya exige suficiente trabajo.
          <OrganicUnderline tone="primary-dark">
            WALA pone la claridad.
          </OrganicUnderline>
        </h2>

        <p
          class="text-base md:text-lg text-wala-divider max-w-lg mx-auto leading-relaxed pt-2"
        >
          Empieza hoy gratis con la herramienta o reserva tu diagnóstico de 30
          minutos.
        </p>
      </div>

      <div
        class="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center items-stretch sm:items-center pt-1"
      >
        <WalaButton
          :to="REGISTER_PATH"
          variant="primary"
          size="lg"
          class="w-full sm:w-auto"
        >
          <span>Crear cuenta gratis</span>
          <ArrowRight class="w-4 h-4 stroke-[2]" />
        </WalaButton>

        <WalaButton
          :to="DIAGNOSTICO_PATH"
          variant="outline-dark"
          size="lg"
          class="w-full sm:w-auto"
        >
          <span>Ver diagnóstico 1:1</span>
        </WalaButton>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ArrowRight } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import OrganicUnderline from '@/components/ui/editorial/OrganicUnderline.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { DIAGNOSTICO_PATH, REGISTER_PATH } from '@/config/ctaLinks';
</script>
