<template>
  <section
    v-if="SHOW_CASES_SECTION && activeCases.length > 0"
    id="testimonials-section"
    class="scroll-mt-16 bg-dot-grid border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
  >
    <div class="max-w-4xl mx-auto">
      <div class="text-center space-y-4 mb-12">
        <EditorialEyebrow tone="alert">
          Prueba Social
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] max-w-2xl mx-auto [text-wrap:balance]"
        >
          Lo que dicen los emprendedores que
          <span class="text-wala-primary">ya pasaron por esto</span>
        </h2>
        <p class="text-base md:text-lg text-wala-ink-secondary max-w-md mx-auto">
          Casos reales de claridad y transformación que empezaron con una
          sesión de 30 minutos.
        </p>
      </div>

      <!-- 1 sola hoja editorial -->
      <div
        class="bg-wala-surface border border-wala-divider rounded-xl p-6 sm:p-8 space-y-6"
      >
        <transition name="fade-slide" mode="out-in">
          <div
            :key="currentCase.id || currentIndex"
            class="space-y-6"
            aria-live="polite"
          >
            <!-- Cabecera con doodle del rubro en mix-blend-mode: multiply -->
            <div class="flex items-center gap-3 pb-4 border-b border-wala-divider">
              <div class="doodle-multiply shrink-0" aria-hidden="true">
                <!-- Salón de Belleza -->
                <svg
                  v-if="sectorKind === 'salon'"
                  width="46"
                  height="46"
                  viewBox="0 0 64 64"
                  fill="none"
                >
                  <rect width="64" height="64" fill="#FFFFFF" />
                  <circle cx="20" cy="44" r="8" stroke="#111827" stroke-width="3.2" />
                  <circle cx="44" cy="44" r="8" stroke="#111827" stroke-width="3.2" />
                  <path
                    d="M 24 38 L 44 14 M 40 38 L 20 14"
                    stroke="#E35336"
                    stroke-width="3.4"
                    stroke-linecap="round"
                  />
                </svg>

                <!-- Minimarket -->
                <svg
                  v-else-if="sectorKind === 'minimarket'"
                  width="46"
                  height="46"
                  viewBox="0 0 64 64"
                  fill="none"
                >
                  <rect width="64" height="64" fill="#FFFFFF" />
                  <path
                    d="M 14 26 L 50 26 L 46 50 L 18 50 Z"
                    fill="#FFF2EE"
                    stroke="#111827"
                    stroke-width="3.2"
                    stroke-linejoin="round"
                  />
                  <path
                    d="M 22 26 L 28 14 M 42 26 L 36 14"
                    stroke="#111827"
                    stroke-width="3.2"
                    stroke-linecap="round"
                  />
                  <path
                    d="M 26 35 L 26 42 M 38 35 L 38 42"
                    stroke="#E35336"
                    stroke-width="3.2"
                    stroke-linecap="round"
                  />
                </svg>

                <!-- Ropa / Comercio general -->
                <svg v-else width="46" height="46" viewBox="0 0 64 64" fill="none">
                  <rect width="64" height="64" fill="#FFFFFF" />
                  <path
                    d="M 32 14 C 36 14 37 19 32 21 L 32 25 L 52 38 Q 54 42 49 44 L 15 44 Q 10 42 12 38 L 32 25"
                    fill="#E7F2F2"
                    stroke="#111827"
                    stroke-width="3.2"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>

              <div>
                <p class="font-display text-base font-bold text-wala-ink">
                  {{ currentCase.rubro }}
                </p>
                <p class="text-xs text-wala-ink-muted">
                  {{ currentCase.ciudad }}
                </p>
              </div>
            </div>

            <!-- Secuencia abierta Síntoma -> Hallazgo -> Cambio -->
            <div
              class="grid grid-cols-1 md:grid-cols-[1fr_28px_1fr_28px_1fr] gap-4 md:gap-2 items-start"
            >
              <div class="space-y-1">
                <p
                  class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-primary"
                >
                  Síntoma
                </p>
                <p class="text-sm text-wala-ink-secondary leading-snug">
                  {{ currentCase.sintoma }}
                </p>
              </div>

              <div class="flex justify-center md:pt-4 text-wala-ink">
                <OrganicConnector
                  variant="arrow"
                  size="sm"
                  orientation="responsive"
                  :animate="false"
                />
              </div>

              <div class="space-y-1">
                <p
                  class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink"
                >
                  Hallazgo
                </p>
                <p class="text-sm font-medium text-wala-ink leading-snug">
                  <EditorialHighlight :animate="false">
                    {{ currentCase.hallazgo }}
                  </EditorialHighlight>
                </p>
              </div>

              <div class="flex justify-center md:pt-4 text-wala-ink">
                <OrganicConnector
                  variant="arrow"
                  size="sm"
                  orientation="responsive"
                  :animate="false"
                />
              </div>

              <div class="space-y-1">
                <p
                  class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-system"
                >
                  Cambio
                </p>
                <p class="text-sm font-medium text-wala-ink leading-snug">
                  {{ currentCase.cambio }}
                </p>
              </div>
            </div>

            <blockquote
              class="bg-wala-quote border-l-2 border-wala-ink px-4 py-3 text-sm sm:text-base text-wala-ink-secondary italic leading-relaxed"
            >
              “{{ currentCase.cita }}”
            </blockquote>

            <p class="font-display text-sm font-bold text-wala-ink">
              — {{ currentCase.autor }}
            </p>
          </div>
        </transition>

        <EditorialCarouselControls
          :total="activeCases.length"
          :current-index="currentIndex"
          tone="primary"
          prev-label="Caso anterior"
          next-label="Siguiente caso"
          @prev="prevCase"
          @next="nextCase"
          @select="(idx) => (currentIndex = idx)"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import EditorialCarouselControls from '@/components/ui/editorial/EditorialCarouselControls.vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import EditorialHighlight from '@/components/ui/editorial/EditorialHighlight.vue';
import OrganicConnector from '@/components/ui/editorial/OrganicConnector.vue';
import { LANDING_CASES, SHOW_CASES_SECTION } from '@/config/landingCases';

const currentIndex = ref(0);
const activeCases = computed(() =>
  Array.isArray(LANDING_CASES) ? LANDING_CASES : []
);

const currentCase = computed(() => activeCases.value[currentIndex.value] || {});

const sectorKind = computed(() => {
  const rubro = (currentCase.value.rubro || '').toLowerCase();
  if (rubro.includes('salón') || rubro.includes('salon') || rubro.includes('belleza')) {
    return 'salon';
  }
  if (rubro.includes('market') || rubro.includes('bodega') || rubro.includes('tienda')) {
    return 'minimarket';
  }
  return 'ropa';
});

const nextCase = () => {
  if (!activeCases.value.length) return;
  currentIndex.value = (currentIndex.value + 1) % activeCases.value.length;
};

const prevCase = () => {
  if (!activeCases.value.length) return;
  currentIndex.value =
    (currentIndex.value - 1 + activeCases.value.length) % activeCases.value.length;
};
</script>

<style scoped>
.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity 0.25s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}

.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(6px);
}

.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .fade-slide-enter-active,
  .fade-slide-leave-active {
    transition: none;
  }
}
</style>
