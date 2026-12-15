<template>
  <section
    id="faq-section"
    class="scroll-mt-16 border-b border-wala-divider py-14 md:py-24 px-4 md:px-6"
    :class="surface === 'paper' ? 'bg-wala-paper' : 'bg-wala-surface'"
  >
    <div class="max-w-4xl mx-auto">
      <div class="text-center space-y-4 mb-12">
        <EditorialEyebrow tone="neutral">
          Preguntas Frecuentes
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-5xl text-wala-ink leading-[1.1] tracking-[-0.02em] max-w-2xl mx-auto [text-wrap:balance]"
        >
          Resolvemos tus <span class="text-wala-primary">dudas</span> antes de
          empezar
        </h2>
        <p class="text-base md:text-lg text-wala-ink-secondary max-w-xl mx-auto">
          Todo lo que necesitas saber sobre la aplicación y el acompañamiento
          del Método WALA.
        </p>
      </div>

      <!-- Acordeón abierto con divisores 1px (cero tarjetas individuales) -->
      <div class="divide-y divide-wala-divider border-y border-wala-divider mb-10">
        <div v-for="(item, index) in faqs" :key="item.question" class="py-1">
          <button
            type="button"
            class="w-full min-h-[56px] py-4 flex items-center justify-between gap-4 text-left cursor-pointer wala-focus rounded-lg"
            :aria-expanded="openQuestion === index"
            :aria-controls="`faq-panel-${index}`"
            @click="toggleQuestion(index)"
          >
            <span
              class="font-display text-base sm:text-lg font-bold leading-snug"
              :class="
                openQuestion === index ? 'text-wala-primary' : 'text-wala-ink'
              "
            >
              {{ item.question }}
            </span>
            <NavArrowDown
              class="w-5 h-5 shrink-0 stroke-[2] transition-transform duration-200"
              :class="
                openQuestion === index
                  ? 'rotate-180 text-wala-primary'
                  : 'text-wala-ink-muted'
              "
            />
          </button>

          <div
            v-show="openQuestion === index"
            :id="`faq-panel-${index}`"
            class="pb-5 pr-8 text-sm sm:text-base text-wala-ink-secondary leading-relaxed"
          >
            <p>{{ item.answer }}</p>
          </div>
        </div>
      </div>

      <!-- Banda inline de ayuda por WhatsApp -->
      <div
        class="bg-wala-quote rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div class="space-y-1">
          <h3 class="font-display text-lg font-bold text-wala-ink">
            ¿Tienes otra pregunta sobre tu negocio?
          </h3>
          <p class="text-sm text-wala-ink-secondary">
            El equipo WALA responde tus consultas por WhatsApp.
          </p>
        </div>

        <WalaButton
          :href="soporteWhatsAppUrl"
          external
          variant="outline"
          size="md"
          class="w-full sm:w-auto shrink-0"
        >
          <span>Escribir por WhatsApp</span>
          <ArrowRight class="w-4 h-4 stroke-[2]" />
        </WalaButton>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue';
import { ArrowRight, NavArrowDown } from '@iconoir/vue';
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';
import WalaButton from '@/components/ui/editorial/WalaButton.vue';
import { buildWhatsAppUrl, DEFAULT_SOPORTE_MESSAGE } from '@/config/ctaLinks';

defineProps({
  surface: {
    type: String,
    default: 'surface',
    validator: (v) => ['surface', 'paper'].includes(v),
  },
});

const openQuestion = ref(0);
const soporteWhatsAppUrl = buildWhatsAppUrl(DEFAULT_SOPORTE_MESSAGE);

const faqs = [
  {
    question: '¿Necesito saber contabilidad o Excel para usar WALA?',
    answer:
      'No. WALA traduce tus movimientos diarios en mensajes claros para que sepas cuánto vendes, cuánto gastas y cuánto te queda sin tecnicismos.',
  },
  {
    question:
      '¿Cuál es la diferencia entre WALA Gratis, WALA Pro y el Acompañamiento 1:1?',
    answer:
      'Freemium te permite salir del cuaderno; WALA Pro te da reportes y alertas automáticas para ver tu negocio claro; el Acompañamiento 1:1 suma el criterio de un asesor durante 2 meses (3 ciclos / 7 sesiones) sobre tus 3 áreas críticas con WALA Pro incluido.',
  },
  {
    question: '¿El diagnóstico de 30 minutos tiene algún costo o compromiso?',
    answer:
      'Ninguno. Es 100% gratuito. Al terminar conoces tu estado actual en las 7 áreas y decides si te basta con la app o si te conviene entrar al programa 1:1.',
  },
  {
    question: '¿Tengo que descargar una aplicación pesada en mi celular?',
    answer:
      'No. Funciona directo desde el navegador de tu celular o computadora, sin ocupar memoria.',
  },
];

const toggleQuestion = (index) => {
  openQuestion.value = openQuestion.value === index ? null : index;
};
</script>
