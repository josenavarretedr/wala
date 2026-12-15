<template>
  <section class="bg-wala-paper border-b border-wala-divider py-14 md:py-24 px-4 md:px-6">
    <div class="max-w-6xl mx-auto">
      <div class="max-w-3xl mx-auto text-center space-y-4 mb-12">
        <EditorialEyebrow tone="system">
          Estructura de la Sesión
        </EditorialEyebrow>
        <h2
          class="font-display font-extrabold text-3xl md:text-4xl text-wala-ink leading-[1.1] tracking-[-0.02em] [text-wrap:balance]"
        >
          Qué evaluamos en tus 30 minutos de diagnóstico
        </h2>
        <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
          No es una charla improvisada. Evaluamos tu comportamiento operativo real en una matriz de 7 áreas y 21 indicadores (escala 0 a 3).
        </p>
      </div>

      <!-- Grilla editorial abierta con divisores 1px y numeración 01..07 -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8">
        <div
          v-for="area in areas"
          :key="area.num"
          class="border-t border-wala-divider py-5 space-y-2"
        >
          <span class="block font-mono text-xs font-semibold text-wala-system tabular-nums">
            {{ area.num }}
          </span>
          <h3 class="font-display font-bold text-base text-wala-ink">
            {{ area.title }}
          </h3>
          <p class="text-sm text-wala-ink-secondary leading-relaxed">
            {{ area.description }}
          </p>
        </div>
      </div>

      <!-- 2 salidas -->
      <div class="mt-10 pt-10 border-t border-wala-divider space-y-6">
        <h3 class="font-display text-xl sm:text-2xl font-extrabold text-wala-ink text-center">
          Las 2 únicas salidas al terminar la llamada
        </h3>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="bg-wala-surface border border-wala-divider rounded-xl p-6 space-y-2">
            <span class="block font-mono text-xs font-semibold text-wala-ink-muted uppercase">
              Salida 01 · Ruta Autónoma
            </span>
            <h4 class="font-display font-bold text-lg text-wala-ink">
              WALA Pro por tu cuenta
            </h4>
            <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
              Si tu diagnóstico muestra que solo necesitas orden y visibilidad diaria, te activas en WALA Pro y sigues por tu cuenta.
            </p>
          </div>

          <div class="bg-wala-surface border border-wala-system rounded-xl p-6 space-y-2">
            <span class="block font-mono text-xs font-semibold text-wala-system uppercase">
              Salida 02 · Ruta Acompañada
            </span>
            <h4 class="font-display font-bold text-lg text-wala-ink">
              Programa 1:1 de 2 meses
            </h4>
            <p class="text-sm sm:text-base text-wala-ink-secondary leading-relaxed">
              Si necesitas destrabar cuellos de botella con criterio e interpretación semanal, te presentamos cómo funciona el acompañamiento.
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import EditorialEyebrow from '@/components/ui/editorial/EditorialEyebrow.vue';

const areas = [
  {
    num: '01',
    title: 'Negocios y Familia',
    description: 'Sueldo del dueño, retiros y separación de cuentas.',
  },
  {
    num: '02',
    title: 'Marketing y Precios',
    description: 'Conocimiento del cliente, canales y fijación de precio.',
  },
  {
    num: '03',
    title: 'Compras',
    description: 'Comparación de proveedores y reposición con datos.',
  },
  {
    num: '04',
    title: 'Control de Stock',
    description: 'Rotación, quiebres de inventario y mermas.',
  },
  {
    num: '05',
    title: 'Costeo',
    description: 'Materiales directos, mano de obra y costos indirectos.',
  },
  {
    num: '06',
    title: 'Mantenimiento de Registros',
    description: 'Ingresos diarios, cuentas por cobrar y cierre.',
  },
  {
    num: '07',
    title: 'Planificación',
    description: 'Proyección de ventas, costos y flujo de caja.',
  },
];
</script>
