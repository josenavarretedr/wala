<template>
  <section id="agendar" class="scroll-mt-16 bg-dot-grid border-b border-wala-divider py-14 md:py-24 px-4 md:px-6">
    <div class="max-w-2xl mx-auto bg-wala-surface border border-wala-divider rounded-xl p-6 sm:p-10">
      <div class="space-y-4">
        <div class="flex items-center gap-3.5">
          <img
            :src="LANDING_ASSETS.joseAvatar"
            alt="José Navarrete, Fundador de WALA"
            loading="lazy"
            decoding="async"
            class="w-10 h-10 rounded-full object-cover object-center border border-wala-divider shrink-0 saturate-[0.9] contrast-[1.04]"
          />
          <span class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-system">
            Sesión directa 1:1 con José Navarrete
          </span>
        </div>

        <h2
          class="font-display font-extrabold text-2xl sm:text-3xl text-wala-ink leading-[1.15] tracking-[-0.02em]"
        >
          Solicita tu diagnóstico gratuito de 30 minutos
        </h2>
        <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
          Responde estos 4 datos breves para confirmar si el diagnóstico 1:1 es la mejor opción para tu etapa actual.
        </p>
      </div>

      <form class="mt-8 space-y-6" @submit.prevent="handleSubmit">
        <div class="space-y-1.5">
          <label for="diag-nombre" class="block text-sm font-medium text-wala-ink">
            Tu nombre
          </label>
          <input
            id="diag-nombre"
            v-model="form.nombre"
            type="text"
            required
            data-preserve-case="true"
            placeholder="Ej. María Mendoza"
            class="w-full rounded-xl border border-wala-divider bg-wala-surface px-4 py-3 text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus"
          />
        </div>

        <div class="space-y-1.5">
          <label for="diag-negocio" class="block text-sm font-medium text-wala-ink">
            Rubro de tu negocio y ciudad
          </label>
          <input
            id="diag-negocio"
            v-model="form.negocio"
            type="text"
            required
            data-preserve-case="true"
            placeholder="Ej. Distribuidora de insumos, Chiclayo"
            class="w-full rounded-xl border border-wala-divider bg-wala-surface px-4 py-3 text-sm text-wala-ink placeholder:text-wala-ink-muted focus:border-wala-primary wala-focus"
          />
        </div>

        <fieldset class="space-y-2.5">
          <legend class="block text-sm font-medium text-wala-ink">
            Situación actual de tu negocio
          </legend>
          <div class="space-y-2.5">
            <label
              v-for="option in etapas"
              :key="option.value"
              class="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-wala-primary/40"
              :class="
                form.etapa === option.value
                  ? 'border-wala-primary bg-wala-primary-soft/70'
                  : 'border-wala-divider hover:border-wala-ink-muted bg-wala-surface'
              "
            >
              <input
                v-model="form.etapa"
                type="radio"
                name="etapa"
                :value="option.value"
                required
                class="mt-1 accent-wala-primary shrink-0 wala-focus"
              />
              <span class="text-sm text-wala-ink leading-snug">
                {{ option.label }}
              </span>
            </label>
          </div>
        </fieldset>

        <div class="space-y-1.5">
          <label for="diag-freno" class="block text-sm font-medium text-wala-ink">
            Principal freno hoy
          </label>
          <select
            id="diag-freno"
            v-model="form.freno"
            required
            class="w-full rounded-xl border border-wala-divider bg-wala-surface px-4 py-3 text-sm text-wala-ink focus:border-wala-primary wala-focus"
          >
            <option value="" disabled>Selecciona una opción</option>
            <option v-for="option in frenos" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </div>

        <!-- Aviso etapa_0 en bg-wala-quote -->
        <div
          v-if="form.etapa === 'etapa_0'"
          class="bg-wala-quote border border-wala-divider rounded-xl p-5 space-y-4"
        >
          <p class="text-sm text-wala-ink-secondary leading-relaxed">
            Por la etapa actual de tu negocio, lo más rentable para ti hoy no es una consultoría 1:1, sino empezar a registrar tus primeras ventas y gastos sin complicarte. Te recomendamos crear tu cuenta gratis en WALA y cuando tengas movimiento constante, agendamos tu diagnóstico.
          </p>

          <WalaButton
            :to="REGISTER_PATH"
            variant="primary"
            size="lg"
            full-width
          >
            Crear mi cuenta gratis en WALA →
          </WalaButton>

          <div class="text-center">
            <a
              :href="buildWhatsAppUrl(DEFAULT_ETAPA0_CONSULTA_MESSAGE)"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-block text-xs sm:text-sm text-wala-ink-secondary hover:text-wala-ink underline underline-offset-4 wala-focus rounded"
            >
              Igual tengo una consulta rápida por WhatsApp
            </a>
          </div>
        </div>

        <WalaButton
          v-else
          type="submit"
          variant="primary"
          size="lg"
          full-width
          :disabled="!isFormValid"
        >
          Agendar mi diagnóstico de 30 min por WhatsApp →
        </WalaButton>
      </form>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive } from 'vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import {
  DEFAULT_ETAPA0_CONSULTA_MESSAGE,
  REGISTER_PATH,
  buildWhatsAppUrl,
} from '@/config/ctaLinks';
import { LANDING_ASSETS } from '@/config/landingAssets';

const etapas = [
  {
    value: 'etapa_0',
    label: 'Aún estoy por empezar o todavía no tengo ventas constantes',
  },
  {
    value: 'etapa_1',
    label: 'Ya facturo todos los meses (operación personal o equipo pequeño) y siento desorden',
  },
  {
    value: 'etapa_2',
    label: 'Ya facturo con equipo o inventario y necesito ordenar utilidad, costos y control',
  },
];

const frenos = [
  'Vendo pero no sé cuánto gano realmente / cuentas mezcladas',
  'Precios y costeo a ojo (no sé si cubro todos mis gastos)',
  'Inventario, compras o cuentas por cobrar sin control',
  'Falta de planificación / vivo apagando incendios cada semana',
];

const form = reactive({
  nombre: '',
  negocio: '',
  etapa: '',
  freno: '',
});

const isFormValid = computed(() => {
  return Boolean(
    form.nombre.trim() &&
      form.negocio.trim() &&
      (form.etapa === 'etapa_1' || form.etapa === 'etapa_2') &&
      form.freno
  );
});

function handleSubmit() {
  if (!isFormValid.value) return;

  const selectedEtapa = etapas.find((item) => item.value === form.etapa);
  const etapaLabel = selectedEtapa ? selectedEtapa.label : '';

  const message = [
    'Hola José, solicito mi diagnóstico gratuito de 30 minutos desde wala.lat/diagnostico.',
    `• Nombre: ${form.nombre.trim()}`,
    `• Negocio/Ciudad: ${form.negocio.trim()}`,
    `• Situación actual: ${etapaLabel}`,
    `• Principal freno hoy: ${form.freno}`,
    '¿Qué horarios tienes disponibles esta semana?',
  ].join('\n');

  window.open(buildWhatsAppUrl(message), '_blank', 'noopener,noreferrer');
}
</script>
