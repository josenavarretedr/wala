# Plan de Migración — Fase 2: App Operativa Interna ("Utilidad Editorial Serena")

> **Fuente de verdad visual:** `wala-app-v2-preview.html` (v2.1 aprobada)  
> **Capa base:** `apps/web/tailwind.config.js` y `apps/web/src/style.css` (tokens `wala-*` de Capa 0)  
> **Estado general:** En progreso — Bloque 2A completado (`2026-12-13`), siguiente: Bloque 2B

---

## Principios No Negociables de la Fase 2

1. **Lienzo limpio sin textura ni GSAP:** fondo sólido `bg-wala-paper` (`#FAF8F5`). Prohibido `.bg-dot-grid` y prohibido importar `gsap` en rutas operativas.
2. **Transiciones unificadas:** únicamente 3 animaciones CSS en `src/style.css` (`wala-fade`, `wala-slide`, `wala-sheet`, `150–220 ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) y un único `@keyframes wala-spin` / `.wala-spin`. Cero `@keyframes spin` duplicados o selectores amplios (`button:hover`, `.cursor-pointer:hover`, `.space-y-3 > *:hover`).
3. **5 roles semánticos únicos (cero gradientes, incluso en `PremiumBadge`):**
   - `wala-ink` (`#111827`): texto principal, iconos UI, `Siguiente`, `Cerrar día` secundario.
   - `wala-primary` (`#E35336`): marca, único CTA hero activo en dock, `+ Más Apps`, racha en `StreakWidget`, foco accesible (`.wala-focus`) y `Plan Pro`.
   - `wala-system` (`#2F6F73`): inventario, transferencias, `Yape / Plin`, `Finalizar` y `ProgressIndicator`.
   - `wala-in` (`#059669` / `wala-in-soft`): entradas de dinero (`+S/`), `Efectivo`, entradas de stock, toast `success`.
   - `wala-out` (`#DC2626` / `wala-out-soft`): salidas (`-S/`), gasto/egreso, salidas de stock, toast `error`.
   - `wala-highlight` (`#FBECC8`): advertencias (`MarginGuard`, stock medio, toast `warning`) y texto sobre `wala-ink` en `Plan Max`.
4. **Jerarquía plana:** máximo 1 nivel de contención visual (`bg-wala-surface border border-wala-divider rounded-xl`), radios unificados (`rounded-xl` tarjetas/CTAs, `rounded-lg` controles/badges, `rounded-full` pills de estado), texto mínimo `12px` (`text-xs`).
5. **Doodles (`mix-blend-mode: multiply`):** permitidos únicamente en `FullScreenLoader`, estados vacíos (`ListRecordByDay`, `ProductoNoStock`), `FeatureGate` y cierres transaccionales (`StepAddIncomePreview`, `StepAddExpensePreview`/`StepTransferPreview`/`StepOrderPreview`).

---

## Bitácora de Progreso por Bloques

| Bloque | Alcance | Estado | Verificación `npm run build` |
| --- | --- | --- | --- |
| **2A** | CSS global, `components/ui/`, `MainLayout`, `Header`, `Sidebar`, retiro FAB | ✅ Completado | ✅ `npm run build` OK (20.99s) |
| **2B** | `DashboardRedirect` + `Dashboard/` + `HistorialRecords/` + `TrialActivationBanner` | 🔄 Siguiente | Pendiente |
| **2C** | `BasicAccountingRecordsWrapper` + `transactionFlow/` + `basicAccountingRecordsBook/` | ⏳ Pendiente | Pendiente |
| **2D** | `Inventory/ProductDetails/` | ⏳ Pendiente | Pendiente |

---

## Bloque 2A — UI Core, CSS Global y Shell (`MainLayout` + `Header` + `Sidebar` + `components/ui/`)

- [x] `apps/web/src/style.css`: consolidar `.wala-fade`, `.wala-slide`, `.wala-sheet` (`150–220ms`), `.wala-spin` (`@keyframes wala-spin`), `#sentry-feedback { display: none !important }` y preservar `input[type="text"]:not([data-preserve-case="true"])`.
- [x] `apps/web/src/components/ui/AppSkeleton.vue` *(nuevo)*: skeleton editorial limpio sobre `bg-wala-muted` con variantes `rows` / `card`.
- [x] `apps/web/src/components/ui/FullScreenLoader.vue`: migrar fondo a `bg-wala-paper` (`#FAF8F5`), doodle en `multiply`, eliminar `#6366f1` y `@keyframes spin` local, mapear pasos a `wala-system` (loading) y `wala-in` (completed).
- [x] `apps/web/src/components/ui/FeatureGate.vue`: eliminar gradientes/emojis (`🔒`, `⚡`, `✨`), usar doodle candado en `multiply` y CTA `bg-wala-primary`.
- [x] `apps/web/src/components/ui/ToastNotification.vue`: mapear 4 variantes semánticas (`success` -> `wala-in`, `error` -> `wala-out`, `warning` -> `wala-highlight`, `info` -> `wala-system`; `premium` -> `wala-primary-soft`) con radios `rounded-xl` y borde `border`.
- [x] `apps/web/src/components/ui/PremiumBadge.vue`: **cero degradados**: `Plan Pro` en `bg-wala-primary text-white`, `Plan Max` en `bg-wala-ink text-wala-highlight`, `Trial` en `bg-wala-primary-soft text-wala-primary` y `Free` en `bg-wala-muted text-wala-ink-secondary`, con `BrightCrown` / `Crown` de `@iconoir/vue`.
- [x] `apps/web/src/components/ui/SpinnerIcon.vue` y `Loader.vue`: unificar spinner con `.wala-spin` y paleta `wala-*`.
- [x] `apps/web/src/components/ui/ProgressIndicator.vue` y `apps/web/src/composables/useProgressIndicator.js`: unificar indicadores al rol `wala-system` (`bg-wala-system`, `bg-wala-system-soft`, `text-wala-system`).
- [x] `apps/web/src/components/ui/CloseBtn.vue` y `BackBtn.vue`: `.wala-focus`, hit-area `min-w-[44px] min-h-[44px]`, tonos `wala-ink*` y sin tooltips dependientes únicamente de hover crítico.
- [x] `apps/web/src/components/LayoutCmpts/Header.vue` + `apps/web/src/components/Dashboard/FeedbackModal.vue`: `h-14 sm:h-16 bg-wala-paper/95 backdrop-blur-sm border-b border-wala-divider` (0 sombra), ícono `Menu` (`@iconoir/vue`) en `wala-ink`, badge `BrightCrown` editorial y menú derecho de Ayuda/Soporte (absorbe `FeedbackModal` y tour de `QuickActionBtn`).
- [x] `apps/web/src/components/layout/SidebarContent.vue` + `SidebarItem.vue`: `bg-wala-surface border-r border-wala-divider`, avatar limpio sin gradiente azul, ítem activo con `bg-wala-muted/70 text-wala-ink font-semibold rounded-lg` e ícono `text-wala-primary` (**sin `border-l-2`**), 100% `@iconoir/vue`.
- [x] `apps/web/src/layouts/MainLayout.vue`: fondo sólido `bg-wala-paper`, eliminar `.dashboard-bg` (`bgWall`) y retirar `<FloatingActionButtons>`.

---

## Bloque 2B — Dashboard Puerta de Entrada (`DashboardRedirect.vue`)

- [ ] `apps/web/src/views/dashboard/DashboardRedirect.vue`: retirar `bg-white/80` sin blur, CSS scoped `.card-hover`/`.aspect-square` y `@keyframes spin`; dock inferior plano `border-t border-wala-divider`.
- [ ] `apps/web/src/components/subscription/TrialActivationBanner.vue`: mínimo `12px`, sin `animate-pulse`, paleta `wala-*` + `BrightCrown`.
- [ ] `apps/web/src/components/Dashboard/StreakWidget.vue`: sobre `bg-wala-surface border border-wala-divider rounded-xl`, cifra `Outfit 800 tabular-nums` + acento `wala-primary`, sin `animate-ping-slow` ni `red-500`.
- [ ] `apps/web/src/components/Dashboard/MicroApps.vue`: plantilla única responsiva `grid-cols-4 rounded-xl`, eliminar pastel `-300`/SVG inline/emojis y migrar bottom-sheet a `bg-wala-surface rounded-t-2xl` agrupado en **Operación diaria** y **Gestión y cuentas** con `@iconoir/vue`.
- [ ] `apps/web/src/components/HistorialRecords/ResumenDay.vue`: mostrar `Saldo actual` + badge del resultado incluso colapsado; expandido plano con `divide-x divide-wala-divider`, cero cajas tintadas anidadas; limpiar CSS muerto `.expand-*` y selectores amplios.
- [ ] `apps/web/src/components/HistorialRecords/ListRecordByDay.vue` + `CardStandard.vue`: libro abierto `divide-y divide-wala-divider`, icono `wala-ink`, `AppSkeleton` en carga, doodle `multiply` en estado vacío y semántica unificada para `Efectivo` y `Yape / Plin`.
- [ ] `apps/web/src/components/Dashboard/MainBtns.vue` + `AccountBalanceBtn.vue` + `NewRecordBtn.vue`: dock plano `2:3` con exactamente 1 botón `bg-wala-primary` activo según estado del día (`APERTURAR` vs `REGISTRAR`), sin púrpura ni gradiente azul.

---

## Bloque 2C — Flujo Transaccional (`basicAccountingRecords/` + `transactionFlow/` + `basicAccountingRecordsBook/`)

- [ ] `apps/web/src/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue`: full-bleed sobre `bg-wala-paper` en `< sm`; hoja `max-w-2xl bg-wala-surface sm:border sm:border-wala-divider sm:rounded-xl` en `sm:`+.
- [ ] `apps/web/src/components/basicAccountingRecordsBook/NavigationBtnBARB.vue` + `AutocompleteLocal.vue`: `bg-wala-paper/95 border-t border-wala-divider`, `Atrás` ligero sin borde grueso, `Siguiente` en `wala-ink`, `Finalizar` en `wala-system`, errores visibles sin depender de `group-hover`, foco `.wala-focus` en `AutocompleteLocal`.
- [ ] `apps/web/src/components/transactionFlow/StepIncomeOrExpense.vue`: iconos directos sin cajitas internas en los 3 roles (`wala-in`, `wala-out`, `wala-system`).
- [ ] `apps/web/src/components/transactionFlow/StepCashOrBank.vue`, `StepPaymentMethod.vue`, `StepPaymentMethodExpense.vue`: semántica unificada (`Efectivo` en `wala-in`, `Yape / Plin` en `wala-system`, `Tarjeta` en `wala-ink`), saldo disponible visible y mínimo `12px`.
- [ ] `apps/web/src/components/transactionFlow/StepAddExpenseDetails.vue`, `StepAddIncomeDetails.vue`, `StepAddDetails.vue`, `StepTransferDetails.vue`, `StepAttachClient.vue`, `StepAttachSupplier.vue`, `SearchExpenseAsync.vue`, `SearchProductForExpenseAsync.vue`, `MarginGuard.vue`: `.wala-focus`, flujo multi-ítem con subtotal en vivo, sin doble `+` en botón *Agregar a la venta*, en `sm:`+ usar `sm:bg-transparent sm:border-0 sm:p-0` con `border-t` para evitar doble caja, preservar `data-preserve-case="true"` cuando corresponda, `MarginGuard` sin emojis y eliminar CSS amplio/duplicado.
- [ ] `apps/web/src/components/transactionFlow/StepSalesChannel.vue` y `StepExpenseType.vue`: alineado a `wala-system` / `wala-out`.
- [ ] Cierres/Resúmenes (`StepAddIncomePreview.vue`, `StepTransferPreview.vue`, `StepOrderPreview.vue`, `StepAddQuotePreview.vue`, `StepSummary.vue` y cierre de gasto): doodle `multiply` + recibo editorial `divide-y` completo (ítems, cliente, medio de pago, canal y pill de estado dinámico según tipo).

---

## Bloque 2D — Detalle de Producto (`Inventory/ProductDetails/`)

- [ ] `apps/web/src/views/Inventory/ProductDetails.vue`: `bg-wala-paper`, jerarquía plana 2 columnas, eliminar `@keyframes spin` local.
- [ ] `apps/web/src/components/Inventory/ProductDetails/ProductHeader.vue`: sin gradientes ni patrón de puntos ni `text-[10px]`, 100% `@iconoir/vue`.
- [ ] `ProductStockAlert.vue`, `ProductBalanceCard.vue`, `ProductMetricsCard.vue`: cero gradientes, `divide-x divide-wala-divider`, alerta media en `wala-highlight`, mínimo `12px`, cero SVG Heroicons inline.
- [ ] `CardStandarMove.vue`, `ProductMoves.vue`, `ProductMovesGrouped.vue`, `CardInventoryCount.vue`, `ResumenMoves.vue`, `ProductoNoStock.vue`, `ProductComposition.vue`, `ProductDetailsBasic.vue`, `ProductEconomicInfo.vue`, `ProductInformation.vue`: filas `divide-y`, doodle `multiply` en `ProductoNoStock`, mínimo `12px`.
- [ ] `NavigationBtnProductDetails.vue`: acciones en `wala-system` (`INVENTARIO`), `wala-in` (`+ INGRESO`), `wala-out` (`- SALIDA`), `rounded-xl`, `min-h-[44px]`, `.wala-focus`.
