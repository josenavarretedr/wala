<template>
  <div class="min-h-screen bg-[#FAFAFA] text-neutral-900 font-sans antialiased selection:bg-neutral-950 selection:text-white print:bg-white">
    <!-- Top Editorial Bar -->
    <header class="sticky top-0 z-20 bg-[#FAFAFA]/85 backdrop-blur-md border-b border-black/[0.05] print:static print:bg-white print:border-neutral-200">
      <div class="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
        <div class="flex items-center gap-3 min-w-0">
          <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-neutral-950 font-mono text-xs font-semibold tracking-tight text-white">
            W
          </span>
          <div class="flex items-center gap-2 truncate">
            <span class="font-sans text-xs font-semibold tracking-wide text-neutral-950 uppercase">
              WALA
            </span>
            <span class="text-neutral-300" aria-hidden="true">/</span>
            <span class="font-mono text-[11px] uppercase tracking-[0.16em] text-neutral-500 truncate">
              Propuesta de Consultoría
            </span>
          </div>
        </div>

        <button
          v-if="proposal"
          type="button"
          class="print:hidden inline-flex items-center gap-2 rounded-lg bg-neutral-950 px-3.5 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-white shadow-[0_2px_8px_rgba(0,0,0,0.14)] transition-all duration-200 hover:bg-neutral-800 hover:-translate-y-px active:translate-y-0 cursor-pointer shrink-0"
          @click="handlePrint"
        >
          <svg
            class="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polyline points="6 9 6 2 18 2 18 9" />
            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          <span class="hidden sm:inline">Imprimir / Guardar PDF</span>
          <span class="sm:hidden">PDF</span>
        </button>
      </div>
    </header>

    <!-- Not Found State -->
    <main v-if="!proposal" class="mx-auto max-w-2xl px-5 py-24 text-center sm:px-8">
      <div class="rounded-2xl bg-white p-10 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_18px_40px_-16px_rgba(0,0,0,0.08)]">
        <p class="font-mono text-xs uppercase tracking-[0.2em] text-neutral-400">404 · Documento</p>
        <h1 class="mt-3 font-serif text-3xl font-medium tracking-tight text-neutral-950">
          Propuesta no encontrada
        </h1>
        <p class="mt-3 text-sm leading-relaxed text-neutral-600">
          El enlace solicitado no corresponde a una propuesta activa en este espacio.
        </p>
        <router-link
          to="/"
          class="mt-6 inline-flex items-center rounded-lg bg-neutral-950 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800"
        >
          Volver al inicio
        </router-link>
      </div>
    </main>

    <!-- Proposal Document -->
    <main v-else class="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14 print:px-0 print:py-6">
      <!-- Cover / Hero Sheet -->
      <section class="rounded-2xl bg-white p-7 sm:p-11 md:p-12 shadow-[0_1px_3px_rgba(0,0,0,0.03),0_20px_48px_-20px_rgba(0,0,0,0.09)] print:shadow-none print:p-0 print:pb-8 print:border-b print:border-neutral-200 print:rounded-none">
        <p
          v-if="proposal.eyebrow"
          class="font-mono text-[11px] font-medium uppercase tracking-[0.24em] text-neutral-500"
        >
          {{ proposal.eyebrow }}
        </p>

        <h1 class="mt-4 font-serif text-[1.75rem] font-medium leading-[1.15] tracking-[-0.02em] text-neutral-950 sm:text-[2.45rem] md:text-[2.75rem]">
          {{ proposal.headline }}
        </h1>

        <!-- Metadata Grid -->
        <dl
          v-if="proposal.meta.length"
          class="mt-8 grid grid-cols-1 gap-x-8 gap-y-5 border-t border-neutral-100 pt-7 sm:grid-cols-2"
        >
          <div
            v-for="(item, idx) in proposal.meta"
            :key="idx"
            class="space-y-1"
          >
            <dt class="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-neutral-400">
              {{ item.label }}
            </dt>
            <dd class="text-[14.5px] font-medium leading-snug text-neutral-900">
              <ProposalRichText :segments="item.segments" />
            </dd>
          </div>
        </dl>
      </section>

      <!-- Document Sections -->
      <div class="mt-12 space-y-14 sm:mt-16 sm:space-y-16 print:mt-8 print:space-y-10">
        <section
          v-for="section in proposal.sections"
          :key="section.id"
          class="space-y-6"
        >
          <!-- Section Heading -->
          <header class="flex flex-col gap-2 border-b border-neutral-200/80 pb-4 sm:flex-row sm:items-baseline sm:gap-5">
            <span
              v-if="section.indexLabel"
              class="font-mono text-xs font-medium tracking-[0.2em] text-neutral-400 shrink-0"
            >
              {{ section.indexLabel }}
            </span>
            <h2 class="font-serif text-2xl font-medium tracking-[-0.015em] text-neutral-950 sm:text-[1.95rem] leading-tight">
              {{ section.title }}
            </h2>
          </header>

          <!-- Section Blocks -->
          <div class="space-y-6">
            <template v-for="(block, bIdx) in section.blocks" :key="bIdx">
              <!-- Paragraph -->
              <p
                v-if="block.type === 'paragraph'"
                class="text-[15.5px] leading-[1.75] text-neutral-700 sm:text-[16px] max-w-[70ch]"
              >
                <ProposalRichText :segments="block.segments" />
              </p>

              <!-- Section-level List -->
              <ul
                v-else-if="block.type === 'list'"
                class="space-y-3"
              >
                <li
                  v-for="(item, iIdx) in block.items"
                  :key="iIdx"
                  class="flex items-start gap-3 text-[15px] leading-[1.68] text-neutral-700"
                >
                  <span class="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-950" aria-hidden="true"></span>
                  <span>
                    <strong v-if="item.label" class="font-semibold text-neutral-950">{{ item.label }}: </strong>
                    <ProposalRichText :segments="item.segments" />
                  </span>
                </li>
              </ul>

              <!-- Callout (Exclusiones / Incluye) -->
              <aside
                v-else-if="block.type === 'callout'"
                class="rounded-xl bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(0,0,0,0.025),0_10px_28px_-12px_rgba(0,0,0,0.06)] print:shadow-none print:border print:border-neutral-200"
              >
                <p class="text-[14.5px] leading-[1.7] text-neutral-700">
                  <span class="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-950 mr-2">
                    {{ block.label }}:
                  </span>
                  <ProposalRichText :segments="block.segments" />
                </p>
              </aside>

              <!-- Subsection Card (Phase) -->
              <article
                v-else-if="block.type === 'subsection'"
                class="rounded-2xl bg-white p-6 sm:p-9 shadow-[0_1px_2px_rgba(0,0,0,0.03),0_14px_38px_-16px_rgba(0,0,0,0.08)] transition-shadow duration-300 hover:shadow-[0_2px_4px_rgba(0,0,0,0.04),0_22px_48px_-16px_rgba(0,0,0,0.11)] print:shadow-none print:border print:border-neutral-200 print:break-inside-avoid"
              >
                <!-- Phase Header -->
                <div class="pb-5 border-b border-neutral-100">
                  <span
                    v-if="block.eyebrow"
                    class="inline-block rounded bg-neutral-950 px-2.5 py-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.18em] text-white"
                  >
                    {{ block.eyebrow }}
                  </span>
                  <h3 class="mt-3 font-serif text-[1.4rem] font-medium leading-snug tracking-[-0.015em] text-neutral-950 sm:text-[1.65rem]">
                    {{ block.title }}
                  </h3>
                </div>

                <!-- Phase Leading Specs (Propósito, Duración, Dinámica...) -->
                <dl
                  v-if="block.specs.length"
                  class="mt-5 grid grid-cols-1 gap-4 rounded-xl bg-[#FAFAFA] p-4 sm:p-5"
                >
                  <div
                    v-for="(spec, sIdx) in block.specs"
                    :key="sIdx"
                    class="grid grid-cols-1 gap-1 sm:grid-cols-[170px_1fr] sm:gap-4"
                  >
                    <dt class="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-neutral-500 sm:pt-0.5">
                      {{ spec.label }}
                    </dt>
                    <dd class="text-[14.5px] leading-[1.65] text-neutral-800">
                      <ProposalRichText :segments="spec.segments" />
                    </dd>
                  </div>
                </dl>

                <!-- Phase Body Blocks -->
                <div class="mt-6 space-y-5">
                  <template v-for="(subBlock, sbIdx) in block.blocks" :key="sbIdx">
                    <h4
                      v-if="subBlock.type === 'subheading'"
                      class="pt-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500"
                    >
                      {{ subBlock.text }}
                    </h4>

                    <p
                      v-else-if="subBlock.type === 'paragraph'"
                      class="text-[15px] leading-[1.7] text-neutral-700"
                    >
                      <ProposalRichText :segments="subBlock.segments" />
                    </p>

                    <ul
                      v-else-if="subBlock.type === 'list'"
                      class="divide-y divide-neutral-100"
                    >
                      <li
                        v-for="(item, liIdx) in subBlock.items"
                        :key="liIdx"
                        class="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3.5"
                      >
                        <span class="mt-0.5 font-mono text-[11px] font-medium text-neutral-400 select-none shrink-0 w-5">
                          {{ String(liIdx + 1).padStart(2, '0') }}
                        </span>
                        <div class="text-[14.75px] leading-[1.68] text-neutral-700">
                          <strong v-if="item.label" class="font-semibold text-neutral-950">{{ item.label }}: </strong>
                          <ProposalRichText :segments="item.segments" />
                        </div>
                      </li>
                    </ul>

                    <div
                      v-else-if="subBlock.type === 'callout'"
                      class="rounded-xl bg-neutral-950 px-5 py-4 text-white"
                    >
                      <p class="text-[14px] leading-relaxed text-neutral-100">
                        <span class="font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-300 mr-2">
                          {{ subBlock.label }}:
                        </span>
                        <ProposalRichText
                          :segments="subBlock.segments"
                          class="[&_strong]:text-white [&_em]:text-neutral-200"
                        />
                      </p>
                    </div>
                  </template>
                </div>
              </article>

              <!-- Data / Matrix Table -->
              <div
                v-else-if="block.type === 'table'"
                class="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03),0_14px_36px_-16px_rgba(0,0,0,0.08)] print:shadow-none print:border print:border-neutral-200"
              >
                <!-- Desktop & Tablet Table -->
                <div class="hidden sm:block overflow-x-auto">
                  <table class="w-full border-collapse text-left">
                    <thead>
                      <tr class="bg-neutral-950 text-white">
                        <th
                          v-for="(header, hIdx) in block.headers"
                          :key="hIdx"
                          scope="col"
                          class="px-5 py-4 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-100 align-bottom"
                        >
                          {{ header }}
                        </th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-neutral-100">
                      <tr
                        v-for="(row, rIdx) in block.rows"
                        :key="rIdx"
                        class="bg-white transition-colors hover:bg-neutral-50/80"
                      >
                        <td
                          v-for="(cell, cIdx) in row"
                          :key="cIdx"
                          :class="[
                            'px-5 py-4 align-top text-[14.25px] leading-[1.6]',
                            getCellClass(block.headers[cIdx], cell.raw, cIdx)
                          ]"
                        >
                          <ProposalRichText :segments="cell.segments" />
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <!-- Mobile Responsive Stack -->
                <div class="sm:hidden divide-y divide-neutral-200">
                  <div
                    v-for="(row, rIdx) in block.rows"
                    :key="rIdx"
                    class="bg-white p-5 space-y-3"
                  >
                    <div
                      v-for="(cell, cIdx) in row"
                      :key="cIdx"
                      class="space-y-1"
                    >
                      <p class="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-neutral-400">
                        {{ block.headers[cIdx] }}
                      </p>
                      <p
                        :class="[
                          'text-[14.25px] leading-[1.6]',
                          getCellClass(block.headers[cIdx], cell.raw, cIdx)
                        ]"
                      >
                        <ProposalRichText :segments="cell.segments" />
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </div>
        </section>
      </div>

      <!-- Editorial Footer -->
      <footer class="mt-16 border-t border-neutral-200/80 pt-7 pb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-neutral-500 print:mt-10">
        <p class="font-mono text-[11px] uppercase tracking-[0.16em] text-neutral-500">
          WALA · Claridad financiera y operativa
        </p>
        <p class="font-serif italic text-sm text-neutral-500">
          Documento preparado para revisión privada.
        </p>
      </footer>
    </main>
  </div>
</template>

<script setup>
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getProposalBySlug } from '@/utils/proposalLoader'
import ProposalRichText from '@/components/propuestas/ProposalRichText.vue'

const route = useRoute()

const proposal = computed(() => getProposalBySlug(route.params.slug))

const syncDocumentTitle = (doc) => {
  if (doc?.headline) {
    document.title = `${doc.headline} | WALA`
  } else {
    document.title = 'Propuesta no encontrada | WALA'
  }
}

watch(proposal, syncDocumentTitle, { immediate: true })

const handlePrint = () => {
  window.print()
}

const getCellClass = (header = '', rawText = '', colIdx = 0) => {
  const isInvestmentCol = /inversi[oó]n/i.test(header) || /^\s*S\/\s*\d/.test(rawText)
  if (isInvestmentCol) {
    return 'font-mono font-semibold text-neutral-950 whitespace-nowrap tabular-nums'
  }
  if (colIdx === 0 && /(fase|paso|opci[oó]n pack|servicio adicional)/i.test(rawText)) {
    return 'font-medium text-neutral-950'
  }
  return 'text-neutral-700'
}
</script>

<style scoped>
@media print {
  @page {
    margin: 16mm 14mm;
  }
}
</style>
