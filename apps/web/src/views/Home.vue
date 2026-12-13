<template>
  <div
    ref="landingRoot"
    class="min-h-screen bg-wala-paper text-wala-ink font-sans overflow-x-hidden"
  >
    <NavbarLanding variant="home" />

    <main>
      <Hero />

      <InstitutionalValidation variant="home" />

      <Pain />

      <Funcionalidades />

      <EscaleraValor />

      <How />

      <PruebaSocial />

      <FAQ :surface="SHOW_CASES_SECTION ? 'surface' : 'paper'" />

      <CTA />
    </main>

    <FooterLandingPage />
  </div>
</template>

<script setup>
import { provide, ref } from 'vue';
import NavbarLanding from '@/components/LandingPage/NavbarLanding.vue';
import Hero from '@/components/LandingPage/Hero.vue';
import InstitutionalValidation from '@/components/LandingPage/InstitutionalValidation.vue';
import Pain from '@/components/LandingPage/Pain.vue';
import Funcionalidades from '@/components/LandingPage/Funcionalidades.vue';
import EscaleraValor from '@/components/LandingPage/EscaleraValor.vue';
import How from '@/components/LandingPage/How.vue';
import PruebaSocial from '@/components/LandingPage/PruebaSocial.vue';
import FAQ from '@/components/LandingPage/FAQ.vue';
import CTA from '@/components/LandingPage/CTA.vue';
import FooterLandingPage from '@/components/LandingPage/FooterLandingPage.vue';
import { SHOW_CASES_SECTION } from '@/config/landingCases';
import { useLandingMotion } from '@/composables/useLandingMotion';

const landingRoot = ref(null);
const { animateNumbersIn } = useLandingMotion(landingRoot);

provide('animateLandingNumbers', animateNumbersIn);
</script>
