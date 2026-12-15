<template>
  <section
    id="pain-section"
    class="scroll-mt-16 bg-dot-grid border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-12 md:mb-16">
        <EditorialEyebrow tone="alert">
          Síntomas de Caos
        </EditorialEyebrow>

        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Trabajas todos los días. Pero
          <span class="text-wala-primary">algo no cuadra</span>.
        </h2>

        <p
          class="text-base md:text-lg text-wala-ink-secondary max-w-2xl mx-auto leading-relaxed"
        >
          Vendes y mueves dinero, pero a fin de mes no sabes con certeza cuánto
          quedó en tu bolsillo ni dónde está la fuga.
        </p>
      </div>

      <!-- Lista editorial abierta: solo 01 / 02 / 03 (sin iconos de esquina, cero tarjetas) -->
      <div
        class="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-wala-divider border-y border-wala-divider"
      >
        <article
          v-for="item in symptoms"
          :key="item.num"
          class="py-7 md:py-8 space-y-3"
          :class="item.padClass"
          data-motion-group="pain"
        >
          <span
            class="block font-display text-3xl md:text-4xl font-extrabold text-wala-primary tabular-nums"
          >
            {{ item.num }}
          </span>
          <h3 class="font-display text-xl font-bold text-wala-ink">
            {{ item.title }}
          </h3>
          <p class="text-sm md:text-base text-wala-ink-secondary leading-relaxed">
            {{ item.description }}
          </p>
        </article>
      </div>

      <!-- Remate editorial + Doodle balde con fuga en mix-blend-mode: multiply -->
      <div
        class="mt-10 md:mt-12 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10 max-w-3xl mx-auto text-center md:text-left"
      >
        <div class="doodle-multiply shrink-0" aria-hidden="true">
          <svg width="136" height="114" viewBox="0 0 260 220" fill="none">
            <rect width="260" height="220" fill="#FFFFFF" />
            <path
              d="M 62 62 Q 130 12 198 62"
              stroke="#111827"
              stroke-width="6"
              stroke-linecap="round"
              fill="none"
            />
            <path
              d="M 56 64 Q 130 78 204 64 L 182 162 Q 130 176 78 162 Z"
              fill="#FFFFFF"
              stroke="#111827"
              stroke-width="6.5"
              stroke-linejoin="round"
            />
            <ellipse
              cx="130"
              cy="64"
              rx="74"
              ry="15"
              fill="#FFF2EE"
              stroke="#111827"
              stroke-width="6"
            />
            <path
              d="M 64 102 Q 130 115 196 102"
              stroke="#111827"
              stroke-width="5"
              stroke-linecap="round"
            />
            <path
              d="M 72 136 Q 130 148 188 136"
              stroke="#111827"
              stroke-width="5"
              stroke-linecap="round"
            />
            <path
              d="M 104 128 Q 98 144 106 164"
              stroke="#E35336"
              stroke-width="5.5"
              stroke-linecap="round"
            />
            <path
              d="M 156 122 Q 162 142 153 164"
              stroke="#E35336"
              stroke-width="5.5"
              stroke-linecap="round"
            />
            <path
              d="M 104 178 Q 112 196 104 206 Q 94 196 104 178 Z"
              fill="#E35336"
              stroke="#111827"
              stroke-width="4"
            />
            <path
              d="M 154 174 Q 164 196 154 208 Q 144 196 154 174 Z"
              fill="#E35336"
              stroke="#111827"
              stroke-width="4"
            />
            <circle
              cx="130"
              cy="196"
              r="9"
              fill="#E35336"
              stroke="#111827"
              stroke-width="4"
            />
          </svg>
        </div>

        <div class="space-y-2">
          <OrganicConnector variant="line" size="lg" class="mx-auto md:mx-0" />
          <p class="font-display text-xl md:text-2xl font-bold text-wala-ink leading-snug">
            No es falta de esfuerzo. Es
            <EditorialHighlight class="font-extrabold">
              falta de visibilidad y método
            </EditorialHighlight>.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import EditorialHighlight from '@/components/ui/editorial/EditorialHighlight.vue';
import OrganicConnector from '@/components/ui/editorial/OrganicConnector.vue';

const symptoms = [
  {
    num: '01',
    padClass: 'md:pr-8',
    title: 'El dinero se esfuma',
    description:
      'Vendes todos los días, pero al cerrar el mes no sabes si realmente ganaste o solo sobreviviste moviendo efectivo y Yape.',
  },
  {
    num: '02',
    padClass: 'md:px-8',
    title: 'Cuentas mezcladas',
    description:
      'Sacas plata del negocio para gastos personales sin un sueldo definido y sin registrar el costo real de tu tiempo.',
  },
  {
    num: '03',
    padClass: 'md:pl-8',
    title: 'Decisiones a ojo',
    description:
      'Fijas precios por intuición, compras mercadería sin medir rotación o ya anotas datos sueltos pero no sabes qué decisión tomar.',
  },
];
</script>
