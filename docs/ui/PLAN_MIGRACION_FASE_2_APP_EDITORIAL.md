# Plan de Migración — Fase 2: App Operativa Interna ("Utilidad Editorial Serena")

> **Fuente de verdad visual:** `wala-app-v2-preview.html` (v2.1 aprobada)  
> **Capa base:** `apps/web/tailwind.config.js` y `apps/web/src/style.css` (tokens `wala-*` de Capa 0)  
> **Estado general:** ✅ Completada — Bloques 2A, 2B, 2C y 2D implementados y verificados (`2026-12-15`)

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
| **2B** | `DashboardRedirect` + `Dashboard/` + `HistorialRecords/` + `TrialActivationBanner` | ✅ Completado | ✅ `npm run build` OK (1m 5s) |
| **2C** | `BasicAccountingRecordsWrapper` + `transactionFlow/` + `basicAccountingRecordsBook/` | ✅ Completado | ✅ `npm run build` OK (1m 2s) |
| **2D** | `Inventory/ProductDetails/` | ✅ Completado | ✅ `npm run build` OK (1m 10s) |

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

- [x] `apps/web/src/views/dashboard/DashboardRedirect.vue`: retirar `bg-white/80` sin blur, CSS scoped `.card-hover`/`.aspect-square` y dock inferior plano `border-t border-wala-divider` (`z-40`).
- [x] `apps/web/src/components/subscription/TrialActivationBanner.vue`: mínimo `12px`, sin `animate-pulse`, paleta `wala-*` (`wala-system`, `wala-in`, `wala-primary`, `wala-highlight`), `<NavArrowRight>` y `.wala-focus`.
- [x] `apps/web/src/components/Dashboard/StreakWidget.vue`: sobre `bg-wala-surface border border-wala-divider rounded-xl`, cifra `Outfit 800 tabular-nums` + acento `wala-primary`, sin `animate-ping-slow`, sin emojis ni `red-500`.
- [x] `apps/web/src/components/Dashboard/MicroApps.vue`: plantilla única responsiva `grid-cols-4 rounded-xl`, eliminar pastel `-300`/SVG inline/emojis y migrar bottom-sheet a `bg-wala-surface rounded-t-2xl` agrupado en **Operación diaria** y **Gestión y cuentas** con `@iconoir/vue`.
- [x] `apps/web/src/components/HistorialRecords/ResumenDay.vue`: mostrar `Saldo actual` + badge del resultado incluso colapsado; expandido plano con `divide-x divide-wala-divider`, cero cajas tintadas anidadas; limpiar CSS muerto `.expand-*` y selectores amplios.
- [x] `apps/web/src/components/HistorialRecords/ListRecordByDay.vue` + `CardStandard.vue`, `CardOpening.vue`, `CardClosure.vue`, `CardTransfer.vue`, `CardViewAllRecords.vue`: libro abierto `divide-y divide-wala-divider`, soporte `:flat="true"` en las tarjetas de fila, icono `wala-ink`, `AppSkeleton` en carga, doodle `multiply` en estado vacío y semántica unificada para `Efectivo` (`wala-in`) y `Yape / Plin` (`wala-system`).
- [x] `apps/web/src/components/Dashboard/MainBtns.vue` + `AccountBalanceBtn.vue` + `NewRecordBtn.vue`: dock plano `2:3` con exactamente 1 botón `bg-wala-primary` activo según estado del día (`APERTURAR` vs `REGISTRAR`), `CERRAR` en outline limpio y `REGISTRAR` bloqueado con `<Lock>` en `bg-wala-muted` (sin púrpura ni gradiente azul).

---

## Bloque 2C — Flujo Transaccional (`basicAccountingRecords/` + `transactionFlow/` + `basicAccountingRecordsBook/`)

- [x] `apps/web/src/views/basicAccountingRecords/BasicAccountingRecordsWrapper.vue`: full-bleed sobre `bg-wala-paper` en `< sm`; hoja `max-w-2xl bg-wala-surface sm:border sm:border-wala-divider sm:rounded-xl` en `sm:`+.
- [x] `apps/web/src/components/basicAccountingRecordsBook/NavigationBtnBARB.vue` + `AutocompleteLocal.vue`: `bg-wala-paper/95 border-t border-wala-divider`, `Atrás` ligero sin borde grueso, `Siguiente` en `wala-ink`, `Finalizar` en `wala-system`, errores visibles sin depender de `group-hover`, foco `.wala-focus` en `AutocompleteLocal`.
- [x] `apps/web/src/components/transactionFlow/StepIncomeOrExpense.vue`: iconos directos sin cajitas internas en los 3 roles (`wala-in`, `wala-out`, `wala-system`).
- [x] `apps/web/src/components/transactionFlow/StepCashOrBank.vue`, `StepPaymentMethod.vue`, `StepPaymentMethodExpense.vue`: semántica unificada (`Efectivo` en `wala-in`, `Yape / Plin` en `wala-system`), saldo disponible visible y mínimo `12px`.
- [x] `apps/web/src/components/transactionFlow/StepAddExpenseDetails.vue`, `StepAddIncomeDetails.vue`, `StepTransferDetails.vue`, `StepAttachClient.vue`, `StepAttachSupplier.vue`, `SearchExpenseAsync.vue`, `SearchProductForExpenseAsync.vue`, `MarginGuard.vue`: `.wala-focus`, flujo multi-ítem con subtotal en vivo, en `sm:`+ usar `sm:bg-transparent sm:border-0 sm:p-0` con `border-t` para evitar doble caja, preservar `data-preserve-case="true"` en campos de texto libre/búsqueda/notas, `MarginGuard` sin emojis y eliminar CSS amplio/duplicado (`@keyframes spin`, `button:not(:disabled):hover`). *(Nota: `StepAddDetails.vue` es un placeholder de 5 líneas sin uso.)*
- [x] `apps/web/src/components/transactionFlow/StepSalesChannel.vue` y `StepExpenseType.vue`: alineado a `wala-system` / `wala-out`.
- [x] Cierres/Resúmenes (`StepAddIncomePreview.vue`, `StepAddExpensePreview.vue`, `StepTransferPreview.vue`, `StepOrderPreview.vue`, `StepAddQuotePreview.vue`) y Detalles históricos (`RecordsDetails.vue`, `IncomeDetails.vue`, `ExpenseDetails.vue`): doodle `.doodle-multiply` + recibo editorial `divide-y` completo en jerarquía de 5 niveles (Total + pills -> Metadata `Medio de pago` / `Cliente` / `Proveedor` -> Bloque prioritario de Ítems / Materiales / Gasto -> Pagos/cuotas al final cuando hay saldo parcial o múltiples pagos, sin gradientes ni `rounded-3xl shadow-2xl`). *(Nota: `StepSummary.vue` es un placeholder de 5 líneas sin uso.)*

---

## Bloque 2D — Detalle de Producto (`Inventory/ProductDetails/`)

- [x] `apps/web/src/views/Inventory/ProductDetails.vue`: sobre `bg-wala-paper` (sin `bg-white/80 shadow-2xl rounded-3xl`), jerarquía plana 2 columnas, dock inferior plano `bg-wala-paper/95 border-t border-wala-divider`, y eliminación de `@keyframes spin` local / CSS heredado.
- [x] `apps/web/src/components/Inventory/ProductDetails/ProductHeader.vue`: sin gradientes ni patrón de puntos ni SVGs inline ni `text-[10px]`, 100% `@iconoir/vue`.
- [x] `ProductStockAlert.vue`, `ProductBalanceCard.vue`, `ProductMetricsCard.vue`: cero gradientes ni emojis, `divide-x divide-wala-divider`, alerta media en `wala-highlight`, mínimo `12px`, cero SVG Heroicons inline.
- [x] `CardStandarMove.vue`, `ProductMoves.vue`, `ProductMovesGrouped.vue`, `CardInventoryCount.vue`, `ResumenMoves.vue`, `ProductoNoStock.vue`, `ProductComposition.vue`, `ProductEconomicInfo.vue`: filas `divide-y` (soporte `:flat="true"` en `CardStandarMove` / `CardInventoryCount`), doodle `.doodle-multiply` en `ProductoNoStock`, mínimo `12px` y eliminación de `@keyframes`/CSS amplio heredado. *(Nota: `ProductDetailsBasic.vue` está vacío y `ProductInformation.vue` es solo un wrapper deprecated hacia `ProductEconomicInfo.vue`.)*
- [x] `NavigationBtnProductDetails.vue`: acciones en `wala-system` (`INVENTARIO`), `wala-in` (`INGRESO`), `wala-out` (`SALIDA`), `rounded-xl`, `min-h-[44px]`, `.wala-focus`.
