<template>
  <header
    class="sticky top-0 z-40 bg-wala-paper/95 backdrop-blur-sm border-b border-wala-divider"
  >
    <nav
      class="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-3"
      aria-label="Navegación principal"
    >
      <!-- Home variant -->
      <template v-if="variant === 'home'">
        <router-link
          to="/"
          class="flex items-center shrink-0 wala-focus rounded-lg py-1"
        >
          <WalaLogo label="WALA" />
        </router-link>

        <div
          class="hidden md:flex items-center gap-7 text-sm font-medium text-wala-ink-secondary"
        >
          <router-link
            :to="{ path: '/', hash: '#producto' }"
            class="hover:text-wala-primary transition-colors whitespace-nowrap wala-focus rounded px-1 py-1"
          >
            La App
          </router-link>
          <router-link
            :to="{ path: '/', hash: '#escalera' }"
            class="hover:text-wala-primary transition-colors whitespace-nowrap wala-focus rounded px-1 py-1"
          >
            Planes y Método
          </router-link>
          <router-link
            :to="DIAGNOSTICO_PATH"
            class="hover:text-wala-primary transition-colors whitespace-nowrap wala-focus rounded px-1 py-1"
          >
            Diagnóstico 1:1
          </router-link>
        </div>

        <div class="flex items-center gap-2 sm:gap-3 shrink-0">
          <WalaButton :to="LOGIN_PATH" variant="ghost" size="sm">
            <span class="hidden sm:inline">Iniciar sesión</span>
            <span class="sm:hidden">Ingresar</span>
          </WalaButton>
          <WalaButton :to="REGISTER_PATH" variant="primary" size="sm">
            <span class="hidden sm:inline">Crear cuenta gratis</span>
            <span class="sm:hidden">Gratis</span>
          </WalaButton>
        </div>
      </template>

      <!-- Diagnostico variant -->
      <template v-else>
        <router-link
          to="/"
          class="flex items-center shrink-0 wala-focus rounded-lg py-1"
        >
          <WalaLogo label="WALA · Método" size="sm" />
        </router-link>

        <div class="flex items-center gap-2 sm:gap-4 shrink-0">
          <WalaButton to="/" variant="ghost" size="sm">
            <span class="hidden sm:inline">¿Buscas solo la app gratuita?</span>
            <span class="sm:hidden">Ver app</span>
          </WalaButton>
          <WalaButton href="#agendar" variant="primary" size="sm">
            Solicitar diagnóstico
          </WalaButton>
        </div>
      </template>
    </nav>
  </header>
</template>

<script setup>
import WalaLogo from '@/components/ui/editorial/WalaLogo.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import {
  REGISTER_PATH,
  LOGIN_PATH,
  DIAGNOSTICO_PATH,
} from '@/config/ctaLinks';

defineProps({
  variant: {
    type: String,
    default: 'home',
    validator: (value) => ['home', 'diagnostico'].includes(value),
  },
});
</script>
