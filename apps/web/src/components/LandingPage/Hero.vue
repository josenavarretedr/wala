<template>
  <section
    id="hero-section"
    class="scroll-mt-16 bg-dot-grid border-b border-wala-divider py-12 md:py-20 lg:py-24 px-4 md:px-6"
  >
    <div class="max-w-6xl mx-auto">
      <div
        class="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-12 items-center"
      >
        <!-- Columna izquierda: Copy & CTAs (visible en primer paint para proteger LCP) -->
        <div class="text-center lg:text-left space-y-6 min-w-0">
          <EditorialEyebrow tone="alert">
            <template #icon>
              <Rocket class="w-4 h-4 stroke-[1.8] shrink-0" />
            </template>
            Software + Metodología MESUN · OIT
          </EditorialEyebrow>

          <h1
            class="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl text-wala-ink leading-[1.06] tracking-[-0.025em] [text-wrap:balance]"
          >
            ¿Sabes realmente
            <OrganicUnderline immediate tone="primary">
              cuánto gana
            </OrganicUnderline>
            tu negocio?
          </h1>

          <p
            class="text-base sm:text-lg text-wala-ink-secondary leading-relaxed max-w-xl mx-auto lg:mx-0"
          >
            Deja de decidir a ciegas. Ordena tu caja, tus costos y tu inventario
            desde el celular con WALA — por tu cuenta o acompañado paso a paso
            con el Método WALA.
          </p>

          <!-- CTAs -->
          <div
            class="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center lg:justify-start items-stretch sm:items-start pt-1"
          >
            <div class="flex flex-col items-center lg:items-start">
              <WalaButton
                :to="REGISTER_PATH"
                variant="primary"
                size="lg"
                class="w-full sm:w-auto"
              >
                <span>Crear cuenta gratis</span>
                <ArrowRight class="w-4 h-4 stroke-[2] shrink-0" />
              </WalaButton>
              <span class="mt-2 text-xs text-wala-ink-muted font-medium">
                Sin tarjeta de crédito · Empieza en 2 minutos
              </span>
            </div>

            <WalaButton
              :to="DIAGNOSTICO_PATH"
              variant="outline"
              size="lg"
              class="w-full sm:w-auto"
            >
              <span>Agendar diagnóstico (30 min)</span>
            </WalaButton>
          </div>
        </div>

        <!-- Columna derecha: Panel Interactivo Plano (1 solo nivel de contención) -->
        <div class="w-full min-w-0">
          <div
            ref="panelContainerRef"
            class="bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-6"
          >
            <!-- Tabs selector -->
            <div
              class="grid grid-cols-2 gap-1 p-1 bg-wala-muted rounded-lg mb-5"
              role="tablist"
              aria-label="Vistas de WALA"
            >
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'app'"
                class="min-h-[44px] px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer wala-focus truncate"
                :class="
                  activeTab === 'app'
                    ? 'bg-wala-surface text-wala-ink border border-wala-divider'
                    : 'text-wala-ink-muted hover:text-wala-ink'
                "
                @click="switchTab('app')"
              >
                Tu día en WALA
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'diagnostico'"
                class="min-h-[44px] px-3 rounded-lg text-sm font-semibold transition-colors cursor-pointer wala-focus truncate"
                :class="
                  activeTab === 'diagnostico'
                    ? 'bg-wala-surface text-wala-ink border border-wala-divider'
                    : 'text-wala-ink-muted hover:text-wala-ink'
                "
                @click="switchTab('diagnostico')"
              >
                Diagnóstico 7 Áreas
              </button>
            </div>

            <!-- Tab 1: Tu día en WALA -->
            <div v-show="activeTab === 'app'" ref="appTabRef" class="space-y-4">
              <img
                v-if="LANDING_ASSETS.appCaja && !appImgError"
                :src="LANDING_ASSETS.appCaja"
                alt="Vista diaria de caja en WALA"
                loading="lazy"
                decoding="async"
                class="w-full h-auto rounded-lg object-cover border border-wala-divider"
                @error="appImgError = true"
              />

              <template v-else>
                <div
                  class="flex items-center justify-between gap-3 pb-3 border-b border-wala-divider"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <Wallet class="w-5 h-5 text-wala-system stroke-[1.8] shrink-0" />
                    <div class="min-w-0">
                      <p
                        class="font-display text-xs font-bold uppercase tracking-[0.1em] text-wala-ink truncate"
                      >
                        Caja Diaria · WALA
                      </p>
                      <p class="text-xs text-wala-ink-muted truncate">
                        Control desde el celular
                      </p>
                    </div>
                  </div>
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-wala-in-soft text-wala-in text-xs font-semibold shrink-0"
                  >
                    <span class="w-1.5 h-1.5 rounded-full bg-wala-in"></span>
                    Hoy · Al día
                  </span>
                </div>

                <!-- Métricas abiertas divididas por 1px -->
                <div class="grid grid-cols-2 divide-x divide-wala-divider py-1">
                  <div class="pr-4 min-w-0">
                    <span class="block text-xs font-medium text-wala-ink-muted">
                      Efectivo en caja
                    </span>
                    <span
                      class="block font-display text-xl sm:text-2xl font-extrabold text-wala-ink tabular-nums mt-1"
                      data-count-target="480"
                      data-count-prefix="S/ "
                      data-count-decimals="2"
                    >
                      S/ 480.00
                    </span>
                  </div>
                  <div class="pl-4 min-w-0">
                    <span class="block text-xs font-medium text-wala-ink-muted">
                      Yape / Plin
                    </span>
                    <span
                      class="block font-display text-xl sm:text-2xl font-extrabold text-wala-ink tabular-nums mt-1"
                      data-count-target="340"
                      data-count-prefix="S/ "
                      data-count-decimals="2"
                    >
                      S/ 340.00
                    </span>
                  </div>
                </div>

                <!-- Gastos -->
                <div
                  class="flex items-center justify-between gap-3 py-3 border-y border-wala-divider"
                >
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-wala-ink truncate">
                      Gastos fijos e insumos
                    </p>
                    <p class="text-xs text-wala-ink-muted truncate">
                      Separados de tu caja personal
                    </p>
                  </div>
                  <span
                    class="font-display text-base font-bold text-wala-out tabular-nums shrink-0"
                  >
                    -S/ 215.00
                  </span>
                </div>

                <!-- Foco dominante único (<3s) -->
                <div class="flex items-center justify-between gap-3 pt-1">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span
                      class="w-7 h-7 rounded-full bg-wala-in-soft text-wala-in flex items-center justify-center shrink-0"
                    >
                      <Check class="w-4 h-4 stroke-[2.2]" />
                    </span>
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-wala-ink truncate">
                        Resultado claro del día
                      </p>
                      <p class="text-xs text-wala-ink-muted truncate">
                        Sabes cuánto quedó hoy
                      </p>
                    </div>
                  </div>
                  <span
                    class="font-display text-2xl sm:text-3xl font-extrabold text-wala-in tabular-nums shrink-0"
                    data-count-target="605"
                    data-count-prefix="+S/ "
                    data-count-decimals="2"
                  >
                    +S/ 605.00
                  </span>
                </div>
              </template>
            </div>

            <!-- Tab 2: Diagnóstico 7 Áreas -->
            <div
              v-show="activeTab === 'diagnostico'"
              ref="diagTabRef"
              class="space-y-4"
            >
              <div
                class="flex items-center justify-between gap-3 pb-3 border-b border-wala-divider"
              >
                <div class="flex items-center gap-2.5 min-w-0">
                  <GraphUp class="w-5 h-5 text-wala-primary stroke-[1.8] shrink-0" />
                  <div class="min-w-0">
                    <p
                      class="font-display text-xs font-bold uppercase tracking-[0.1em] text-wala-ink truncate"
                    >
                      Asesoría WALA
                    </p>
                    <p class="text-xs text-wala-ink-muted truncate">
                      Radiografía en 7 áreas
                    </p>
                  </div>
                </div>
                <span
                  class="inline-flex items-center px-2.5 py-1 rounded-full bg-wala-system-soft text-wala-system text-xs font-semibold shrink-0"
                >
                  Activo
                </span>
              </div>

              <!-- Barra limpia de madurez -->
              <div class="space-y-2">
                <div class="flex items-baseline justify-between">
                  <span class="text-sm font-medium text-wala-ink-secondary">
                    Madurez del Negocio
                  </span>
                  <span
                    class="font-display text-2xl font-extrabold text-wala-primary tabular-nums"
                    data-count-target="68"
                    data-count-suffix="%"
                    data-count-decimals="0"
                  >
                    68%
                  </span>
                </div>
                <div class="w-full h-2.5 bg-wala-muted rounded-full overflow-hidden">
                  <div
                    class="h-full bg-wala-primary rounded-full transition-all duration-500"
                    style="width: 68%"
                  ></div>
                </div>
              </div>

              <!-- Lista abierta de 3 frenos -->
              <div class="pt-1">
                <p
                  class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink-muted mb-2"
                >
                  3 Frenos Priorizados
                </p>
                <ul class="divide-y divide-wala-divider border-t border-wala-divider">
                  <li class="py-2.5 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-wala-ink truncate">
                        Estructura de Costeos
                      </p>
                      <p class="text-xs text-wala-ink-muted">Prioridad 1</p>
                    </div>
                    <span
                      class="text-xs font-display font-bold uppercase tracking-wider text-wala-primary bg-wala-primary-soft px-2.5 py-1 rounded-lg shrink-0"
                    >
                      1er Freno
                    </span>
                  </li>
                  <li class="py-2.5 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-wala-ink truncate">
                        Control de Inventarios
                      </p>
                      <p class="text-xs text-wala-ink-muted">Prioridad 2</p>
                    </div>
                    <span
                      class="text-xs font-display font-bold uppercase tracking-wider text-wala-ink-secondary bg-wala-muted px-2.5 py-1 rounded-lg shrink-0"
                    >
                      2do Freno
                    </span>
                  </li>
                  <li class="pt-2.5 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-wala-ink truncate">
                        Flujo de Caja Real
                      </p>
                      <p class="text-xs text-wala-ink-muted">Prioridad 3</p>
                    </div>
                    <span
                      class="text-xs font-display font-bold uppercase tracking-wider text-wala-system bg-wala-system-soft px-2.5 py-1 rounded-lg shrink-0"
                    >
                      3er Freno
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { inject, nextTick, ref } from 'vue';
import { ArrowRight, Check, GraphUp, Rocket, Wallet } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import OrganicUnderline from '@/components/ui/editorial/OrganicUnderline.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { REGISTER_PATH, DIAGNOSTICO_PATH } from '@/config/ctaLinks';
import { LANDING_ASSETS } from '@/config/landingAssets';

const activeTab = ref('app');
const appImgError = ref(false);
const appTabRef = ref(null);
const diagTabRef = ref(null);
const animateNumbersIn = inject('animateLandingNumbers', null);

const switchTab = async (tab) => {
  if (activeTab.value === tab) return;
  activeTab.value = tab;
  await nextTick();
  const target = tab === 'app' ? appTabRef.value : diagTabRef.value;
  if (typeof animateNumbersIn === 'function' && target) {
    animateNumbersIn(target);
  }
};
</script>
