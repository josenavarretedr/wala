<template>
  <section
    id="respaldo-section"
    class="scroll-mt-16 bg-wala-surface py-14 md:py-24 px-4 md:px-6"
    :class="
      variant === 'diagnostico'
        ? 'border-y border-wala-divider'
        : 'border-b border-wala-divider'
    "
  >
    <div class="max-w-6xl mx-auto">
      <div class="text-center mb-10 md:mb-14 space-y-4 max-w-3xl mx-auto">
        <EditorialEyebrow tone="system">
          Respaldo Metodológico
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Una metodología <span class="text-wala-system">probada en campo</span>,
          no teoría de escritorio
        </h2>
        <p class="text-base md:text-lg text-wala-ink-secondary leading-relaxed">
          El Método WALA adapta estándares internacionales a la realidad diaria
          de emprendedores y negocios en crecimiento, validado en programas
          municipales y de cooperación.
        </p>
      </div>

      <!-- Layout editorial: Ficha fotográfica 4:3 + Lista abierta (Desktop) / Tabs compactas debajo de la foto (Móvil < md) -->
      <div
        class="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 lg:gap-12 items-center"
      >
        <!-- Izquierda: Ficha fotográfica única (1 nivel, 0 sombra blur) -->
        <div>
          <figure class="m-0">
            <div
              class="aspect-[4/3] rounded-xl overflow-hidden border border-wala-divider bg-wala-muted relative"
            >
              <img
                :src="activeItem.photo"
                :alt="activeItem.alt"
                loading="lazy"
                decoding="async"
                class="w-full h-full object-cover object-center saturate-[0.9] contrast-[1.04] transition-opacity duration-300"
                :class="isFading ? 'opacity-20' : 'opacity-100'"
              />
            </div>
            <figcaption class="mt-2.5 font-mono text-xs text-wala-ink-muted">
              {{ activeItem.caption }}
            </figcaption>
          </figure>

          <!-- Móvil (< md): pestañas compactas justo debajo de la foto para que la imagen nunca salga del viewport -->
          <div class="md:hidden mt-4 space-y-4">
            <div
              class="grid grid-cols-3 gap-1 p-1 bg-wala-muted rounded-lg"
              role="tablist"
              aria-label="Evidencia de respaldo en campo"
            >
              <button
                v-for="(item, idx) in items"
                :key="item.num"
                type="button"
                role="tab"
                :aria-selected="activeIndex === idx"
                class="min-h-[44px] px-2 rounded-lg font-display text-xs font-bold transition-colors cursor-pointer wala-focus truncate"
                :class="
                  activeIndex === idx
                    ? 'bg-wala-surface text-wala-system border border-wala-divider'
                    : 'text-wala-ink-muted hover:text-wala-ink'
                "
                @click="selectItem(idx)"
              >
                {{ item.mobileTab }}
              </button>
            </div>

            <div class="pt-3 border-t border-wala-divider space-y-1.5">
              <p
                class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-system"
              >
                {{ activeItem.num }} · {{ activeItem.kicker }}
              </p>
              <h3 class="font-display text-lg font-bold text-wala-ink leading-snug">
                {{ activeItem.title }}
              </h3>
              <p class="text-sm text-wala-ink-secondary leading-relaxed">
                {{ activeItem.desc }}
              </p>
            </div>
          </div>
        </div>

        <!-- Desktop / Tablet (>= md): 3 respaldos visibles simultáneamente en lista abierta -->
        <div
          class="hidden md:block divide-y divide-wala-divider border-y border-wala-divider"
          role="tablist"
          aria-label="Evidencia de respaldo en campo"
        >
          <button
            v-for="(item, idx) in items"
            :key="item.num"
            type="button"
            role="tab"
            :aria-selected="activeIndex === idx"
            class="w-full min-h-[48px] py-4 pr-3 text-left transition-colors cursor-pointer wala-focus border-l-2 pl-4"
            :class="
              activeIndex === idx
                ? 'border-wala-system bg-wala-paper/70'
                : 'border-transparent hover:bg-wala-paper/40'
            "
            @click="selectItem(idx)"
          >
            <div class="flex items-center gap-2.5 mb-1">
              <span
                class="font-mono text-xs font-semibold"
                :class="
                  activeIndex === idx ? 'text-wala-system' : 'text-wala-ink-muted'
                "
              >
                {{ item.num }}
              </span>
              <span
                class="font-display text-xs font-bold uppercase tracking-[0.12em]"
                :class="
                  activeIndex === idx ? 'text-wala-system' : 'text-wala-ink-muted'
                "
              >
                {{ item.kicker }}
              </span>
            </div>
            <p class="font-display text-lg font-bold text-wala-ink leading-snug">
              {{ item.title }}
            </p>
            <p class="text-sm text-wala-ink-secondary leading-relaxed mt-1">
              {{ item.desc }}
            </p>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onUnmounted, ref } from 'vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import { LANDING_ASSETS } from '@/config/landingAssets';

defineProps({
  variant: {
    type: String,
    default: 'home',
    validator: (value) => ['home', 'diagnostico'].includes(value),
  },
});

const items = [
  {
    num: '01',
    mobileTab: '01 OIT',
    kicker: 'MESUN · OIT',
    title: 'Metodología alineada con MESUN · OIT',
    desc: 'Aplicamos el mismo estándar técnico internacional utilizado en los programas de fortalecimiento empresarial de mayor impacto en América Latina, traducido a indicadores accionables.',
    photo: LANDING_ASSETS.respaldoMesun,
    caption: 'FIG. 01 · Certificación de facilitadores IMESUN — OIT',
    alt: 'Certificación de facilitadores metodología IMESUN - OIT',
  },
  {
    num: '02',
    mobileTab: '02 Campo',
    kicker: 'Implementación en campo',
    title: 'Programas municipales y de cooperación',
    desc: 'Trabajamos junto a gobiernos locales y programas de cooperación internacional para impulsar el desarrollo económico local con herramientas digitales y seguimiento práctico.',
    photo: LANDING_ASSETS.respaldoCampo,
    caption: 'FIG. 02 · Taller de planificación y producción — UNOPS / UE',
    alt: 'Taller de planificación y producción UNOPS y Unión Europea',
  },
  {
    num: '03',
    mobileTab: '03 WALA',
    kicker: 'Software + criterio',
    title: 'Ecosistema emprendedor con herramientas simples',
    desc: 'Construimos bases sólidas conectando a dueños de negocios con software simple y criterio metodológico para una gestión profesional y sostenible.',
    photo: LANDING_ASSETS.respaldoWala,
    caption: 'FIG. 03 · Presentación en vivo de WALA con emprendedores',
    alt: 'Presentación en vivo de WALA con emprendedores',
  },
];

const activeIndex = ref(0);
const isFading = ref(false);
let fadeTimer = null;

const activeItem = computed(() => items[activeIndex.value] || items[0]);

const selectItem = (idx) => {
  if (idx === activeIndex.value) return;
  clearTimeout(fadeTimer);
  isFading.value = true;
  fadeTimer = setTimeout(() => {
    activeIndex.value = idx;
    isFading.value = false;
  }, 120);
};

onUnmounted(() => {
  clearTimeout(fadeTimer);
});
</script>
