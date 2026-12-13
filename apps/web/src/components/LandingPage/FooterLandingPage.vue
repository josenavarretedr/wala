<template>
  <footer class="bg-wala-surface py-12 md:py-16 px-4 md:px-6">
    <div class="max-w-6xl mx-auto">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 mb-10">
        <!-- Marca (logo unificado idéntico a NavbarLanding) -->
        <div class="lg:col-span-2 space-y-3">
          <router-link
            to="/"
            class="inline-flex items-center wala-focus rounded-lg py-1"
          >
            <WalaLogo label="WALA" />
          </router-link>
          <p class="text-sm text-wala-ink-secondary leading-relaxed max-w-sm">
            Software y metodología de claridad financiera y operativa para
            negocios en Latinoamérica.
          </p>
          <p class="text-sm font-medium text-wala-ink">
            Construimos inclusión financiera desde abajo.
          </p>
        </div>

        <!-- Secciones -->
        <div>
          <h4
            class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink mb-4"
          >
            Secciones
          </h4>
          <nav class="space-y-2.5 text-sm text-wala-ink-secondary">
            <router-link
              :to="{ path: '/', hash: '#producto' }"
              class="block hover:text-wala-primary transition-colors"
            >
              La App
            </router-link>
            <router-link
              :to="{ path: '/', hash: '#escalera' }"
              class="block hover:text-wala-primary transition-colors"
            >
              Planes y Método
            </router-link>
            <router-link
              :to="{ path: '/', hash: '#how-section' }"
              class="block hover:text-wala-primary transition-colors"
            >
              Cómo funciona
            </router-link>
            <router-link
              :to="{ path: '/', hash: '#faq-section' }"
              class="block hover:text-wala-primary transition-colors"
            >
              Preguntas frecuentes
            </router-link>
            <router-link
              :to="DIAGNOSTICO_PATH"
              class="block hover:text-wala-primary transition-colors"
            >
              Diagnóstico 1:1
            </router-link>
          </nav>
        </div>

        <!-- Contacto -->
        <div>
          <h4
            class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink mb-4"
          >
            Contacto
          </h4>
          <nav class="space-y-2.5 text-sm text-wala-ink-secondary">
            <a
              href="mailto:hola@wala.lat"
              class="block hover:text-wala-primary transition-colors"
            >
              Escríbenos por correo
            </a>
            <router-link
              :to="DIAGNOSTICO_PATH"
              class="block hover:text-wala-primary transition-colors"
            >
              Diagnóstico 30 min
            </router-link>
            <a
              :href="soporteWhatsAppUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="block hover:text-wala-primary transition-colors"
            >
              Soporte por WhatsApp
            </a>
            <router-link
              :to="LOGIN_PATH"
              class="block hover:text-wala-primary transition-colors"
            >
              Iniciar sesión
            </router-link>
          </nav>
        </div>

        <!-- Legal -->
        <div>
          <h4
            class="font-display text-xs font-bold uppercase tracking-[0.12em] text-wala-ink mb-4"
          >
            Legal
          </h4>
          <nav class="space-y-2.5 text-sm text-wala-ink-secondary">
            <router-link
              to="/legal/politica-privacidad"
              class="block hover:text-wala-primary transition-colors"
            >
              Política de privacidad
            </router-link>
            <router-link
              to="/legal/terminos-condiciones"
              class="block hover:text-wala-primary transition-colors"
            >
              Términos de servicio
            </router-link>
            <router-link
              to="/legal/politica-privacidad"
              class="block hover:text-wala-primary transition-colors"
            >
              Uso responsable de datos
            </router-link>
          </nav>
        </div>
      </div>

      <!-- Soporte plano (cero tarjeta / cero sombra) -->
      <div
        class="border-t border-wala-divider py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm"
      >
        <span class="text-wala-ink-secondary">
          ¿Necesitas soporte técnico o estratégico? Escríbenos a:
        </span>
        <a
          href="mailto:hola@wala.lat"
          class="font-display font-bold text-wala-primary hover:text-wala-primary-hover transition-colors"
        >
          hola@wala.lat
        </a>
      </div>

      <div
        class="border-t border-wala-divider pt-6 flex flex-col sm:flex-row justify-between items-center gap-3 text-xs sm:text-sm text-wala-ink-muted"
      >
        <p>© 2026 WALA. Todos los derechos reservados.</p>
        <p>Hecho en Perú para Latinoamérica</p>
      </div>
    </div>
  </footer>
</template>

<script setup>
import WalaLogo from '@/components/ui/editorial/WalaLogo.vue';
import {
  buildWhatsAppUrl,
  DEFAULT_SOPORTE_MESSAGE,
  DIAGNOSTICO_PATH,
  LOGIN_PATH,
} from '@/config/ctaLinks';

const soporteWhatsAppUrl = buildWhatsAppUrl(DEFAULT_SOPORTE_MESSAGE);
</script>
