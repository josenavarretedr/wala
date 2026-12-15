<template>
  <section class="bg-wala-surface border-b border-wala-divider py-14 md:py-24 px-4 md:px-6">
    <div class="max-w-5xl mx-auto">
      <h2
        class="font-display font-extrabold text-3xl md:text-4xl text-wala-ink leading-[1.1] tracking-[-0.02em] text-center mb-10 md:mb-12 [text-wrap:balance]"
      >
        ¿Este diagnóstico es para tu negocio hoy?
      </h2>

      <!-- 2 columnas abiertas separadas por border-wala-divider (cero cajas pesadas) -->
      <div
        class="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-wala-divider border-y border-wala-divider"
      >
        <div class="py-7 md:py-8 md:pr-8 space-y-5">
          <div class="flex items-center gap-3">
            <div
              class="w-9 h-9 rounded-lg bg-wala-system-soft text-wala-system flex items-center justify-center shrink-0"
            >
              <CheckCircle class="w-5 h-5 stroke-[1.8]" />
            </div>
            <h3 class="font-display font-bold text-lg text-wala-ink">
              Sí es para ti si:
            </h3>
          </div>

          <ul class="space-y-3.5 text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
            <li
              v-for="item in fitItems"
              :key="item"
              class="flex items-start gap-2.5"
            >
              <Check class="w-4 h-4 text-wala-system stroke-[2.2] shrink-0 mt-1" />
              <span>{{ item }}</span>
            </li>
          </ul>
        </div>

        <div class="py-7 md:py-8 md:pl-8 space-y-5">
          <div class="flex items-center gap-3">
            <div
              class="w-9 h-9 rounded-lg bg-wala-muted text-wala-ink-muted flex items-center justify-center shrink-0"
            >
              <XmarkCircle class="w-5 h-5 stroke-[1.8]" />
            </div>
            <h3 class="font-display font-bold text-lg text-wala-ink">
              Aún no es el momento si:
            </h3>
          </div>

          <ul class="space-y-4 text-sm sm:text-base text-wala-ink-muted leading-relaxed">
            <li class="flex items-start gap-2.5">
              <Minus class="w-4 h-4 text-wala-ink-muted stroke-[2] shrink-0 mt-1" />
              <div>
                <p>Todavía estás en fase de idea o aún no tienes ventas constantes.</p>
                <router-link
                  :to="REGISTER_PATH"
                  class="inline-block mt-1.5 text-sm font-semibold text-wala-primary hover:text-wala-primary-hover underline underline-offset-4 wala-focus rounded"
                >
                  Empieza gratis ordenando tus primeras ventas en WALA →
                </router-link>
              </div>
            </li>
            <li class="flex items-start gap-2.5">
              <Minus class="w-4 h-4 text-wala-ink-muted stroke-[2] shrink-0 mt-1" />
              <span>
                Buscas motivación genérica o fórmulas rápidas sin cambiar cómo registras y decides.
              </span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { Check, CheckCircle, Minus, XmarkCircle } from '@iconoir/vue';
import { REGISTER_PATH } from '@/config/ctaLinks';

const fitItems = [
  'Tu negocio ya factura de forma recurrente (local, operación digital, equipo o inventario).',
  'Sientes que vendes, pero la utilidad no se refleja en caja o dependes de tu fuerza bruta para que todo camine.',
  'Estás dispuesto a mirar tus números reales con honestidad para tomar decisiones concretas.',
];
</script>
