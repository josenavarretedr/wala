# WALA Design System — Manual de Estilos Web & App Operativa (v2.1)

> **Fuente de verdad única** para el desarrollo y mantenimiento de `apps/web` (Vue 3 + Tailwind CSS 3.4).
> Toda vista, componente o refactor nuevo en WALA **debe** adherirse estrictamente a este documento para preservar la homogeneidad con el ecosistema de marca (Carruseles v3, Motion Workbook v2.2, Fast YAP v3, `Home.vue`, `/diagnostico` y App Operativa).

---

## 1. Filosofía y Dos Modos del Ecosistema

WALA comparte un solo ADN editorial cálido, aplicado en **dos niveles de intensidad** según el contexto del usuario:

| Dimensión         | Modo A · Marketing & Conversión (`Home.vue`, `/diagnostico`)                                | Modo B · App Operativa ("Utilidad Editorial Serena")                             |
| :---------------- | :------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------- |
| **Objetivo**      | Captar atención, comunicar método y convertir en < 3 segundos.                              | Registrar ventas, gastos e inventario en 10–15 s sin fatiga visual.              |
| **Fondo base**    | Bandas alternas: `.bg-dot-grid` (`#FAF8F5` + puntos `#E5DFD3`) ↔ `#FFFFFF`.                 | Fondo sólido **`bg-wala-paper` (`#FAF8F5`)**. **PROHIBIDO `.bg-dot-grid`**.      |
| **Ilustraciones** | Doodles a rotulador (`multiply`) + fotos reales curadas (`4:3` WebP + pie `IBM Plex Mono`). | Doodles (`multiply`) **solo en 4 momentos emocionales**; 0 fotos decorativas.    |
| **Animaciones**   | GSAP + ScrollTrigger (aislado solo a `Home.vue`; `/diagnostico` sin GSAP).                  | **PROHIBIDO GSAP**. Solo 3 transiciones CSS centralizadas (`150–220 ms`).        |
| **Primitivas**    | `WalaButton`, `EditorialEyebrow`, `OrganicUnderline`, `OrganicConnector`, `WalaLogo`.       | Componentes planos `wala-*`, `AppSkeleton`, `ToastNotification`, `PremiumBadge`. |

---

## 2. Sistema de Color: Superficies y 5 Roles Semánticos

**Regla de oro:** En `apps/web` están **PROHIBIDOS** los colores Tailwind arbitrarios fuera de la paleta `wala-*` (nada de `blue-*`, `purple-*`, `indigo-*`, `slate-*` o hex hardcodeados como `#E35336` o `#6366f1`).

### 2.1 Superficies, Bordes y Tinta (Base Editorial)

| Token Tailwind       | Hex       | Uso obligatorio                                                                                                             |
| :------------------- | :-------- | :-------------------------------------------------------------------------------------------------------------------------- |
| `wala-paper`         | `#FAF8F5` | Fondo global de la App, Header sticky, contenedores de comprobante/recibo, inputs dentro de hojas blancas.                  |
| `wala-surface`       | `#FFFFFF` | Tarjetas de nivel 1 (`Dashboard`, hojas desktop `max-w-2xl`, Sidebar, Bottom-Sheet, modales).                               |
| `wala-quote`         | `#F4EFE6` | Bandas de énfasis suave: fila `Total` acumulada, barra de modo granel, bloques de garantía/aviso neutro.                    |
| `wala-muted`         | `#EFECE6` | `AppSkeleton`, hover neutro de botones secundarios, ítem activo del Sidebar (`bg-wala-muted/70`), estados deshabilitados.   |
| `wala-divider`       | `#D6CFC4` | **Único color de borde y divisor (`1px`)** en toda la aplicación (`border-wala-divider`, `divide-wala-divider`).            |
| `wala-ink`           | `#111827` | Títulos `h1–h4`, texto principal, íconos de UI neutros, botón `Siguiente`, botón secundario `Cerrar día`, badge `Plan Max`. |
| `wala-ink-secondary` | `#374151` | Párrafos de apoyo, subtítulos de paso, nombres de cuenta secundarios, enlaces del Sidebar.                                  |
| `wala-ink-muted`     | `#6B7280` | Timestamps, metadatos, contadores (`10 reg.`), placeholders, ítems pendientes de racha.                                     |

### 2.2 Los 5 Roles Semánticos (Mapeo Único por Concepto de Negocio)

Nunca cambies el significado de un color entre pantallas:

| Rol                          | Tokens (`bg` / `soft` / `hover`)                                                                | Significado único en WALA                                                                                                                                                                                                                                        |
| :--------------------------- | :---------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Tinta (`ink`)**         | `#111827` (`wala-ink`)                                                                          | Navegación estándar (`Siguiente`), acción secundaria neutra (`Cerrar`), Tarjeta/POS, sello `Plan Max` (`bg-wala-ink text-wala-highlight`).                                                                                                                       |
| **2. Marca (`primary`)**     | `#E35336` (`wala-primary`) · `#FFF2EE` (`wala-primary-soft`) · `#C2412B` (`wala-primary-hover`) | **ÚNICO CTA principal activo por pantalla** (`REGISTRAR` o `APERTURAR` en dock, `+ Agregar a la venta`), `+ Más Apps`, racha activa (`StreakWidget`), `Plan Pro`, ícono activo del Sidebar y **único color de foco accesible** (`.wala-focus`).                  |
| **3. Sistema (`system`)**    | `#2F6F73` (`wala-system`) · `#E7F2F2` (`wala-system-soft`) · `#245659` (`wala-system-hover`)    | Inventario/Stock, Transferencias entre cuentas, **Yape / Plin / Billetera digital**, Canales de venta (`En Local`, `Delivery`), `ProgressIndicator`, modo seleccionado en controles segmentados (`Por kg`), botón `Finalizar`, badge `Existente` y toast `Info`. |
| **4. Entrada (`in`)**        | `#059669` (`wala-in`) · `#ECFDF5` (`wala-in-soft`)                                              | **EXCLUSIVO para dinero o stock que ENTRA**: Pedido/Venta (`+S/`), **Efectivo**, Entradas de stock, estado `Pagado`, saldo positivo del día y toast `Success`.                                                                                                   |
| **5. Salida (`out`)**        | `#DC2626` (`wala-out`) · `#FEF2F2` (`wala-out-soft`)                                            | **EXCLUSIVO para dinero o stock que SALE**: Gastos/Egresos (`-S/`), Salidas de stock, acciones destructivas (`Eliminar Venta`, `Cerrar sesión`), sin stock y toast `Error`.                                                                                      |
| **Resaltador (`highlight`)** | `#FBECC8` (`wala-highlight`)                                                                    | Advertencias operativas (`MarginGuard` margen bajo, stock medio, descuadres), toast `Warning` y texto sobre `Plan Max`.                                                                                                                                          |

> **Regla de 1 solo `wala-primary` visible por pantalla:** Nunca muestres dos botones sólidos `#E35336` compitiendo en el mismo viewport. Ejemplo: si un paso de formulario tiene `+ Agregar a la venta` en `bg-wala-primary`, el botón `Siguiente` del dock inferior va en `bg-wala-ink` (y `Finalizar` en `bg-wala-system`).

---

## 3. Tipografía, Escala y Reglas Numéricas

### 3.1 Familias y Roles

- **`font-display` (`Outfit`, pesos 600, 700, 800):** Exclusivamente para títulos de pantalla (`h1–h3`), nombre del negocio en `Header`, cifras protagonísticas (`Saldo actual`, `+S/ 9.50`, contador de racha), etiquetas de botones principales (`REGISTRAR`, `CERRAR`) y kickers en mayúsculas (`PRODUCTOS`).
- **`font-sans` (`Inter`, pesos 400, 500, 600, 700):** Todo el cuerpo de texto, formularios, labels, listas de movimientos, badges y ayudas.
- **`font-mono` (`IBM Plex Mono`, 400, 500, 600):** Contadores de registros (`10 reg.`, `/ 6`), fechas técnicas de comprobante (`15/12/2026, 08:04 p. m.`), SKUs (`SKU-048`), pisos de precio (`Piso: S/ 6.88`) y pies de foto editoriales (`FIG. 01`).

### 3.2 Escala Mínima y Reglas Obligatorias

| Rol                                   | Clases Tailwind estándar                                                            | Regla crítica                                                                       |
| :------------------------------------ | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| **Cifra Hero / Total Comprobante**    | `font-display text-3xl sm:text-4xl font-extrabold tabular-nums`                     | Máximo **1 cifra protagonista** por pantalla (Regla de 3 segundos).                 |
| **Título de Paso (`h1` flujo)**       | `font-display text-2xl sm:text-3xl font-extrabold text-wala-ink tracking-[-0.02em]` | Siempre centrado en pasos de flujo, alineado a la izquierda en vistas de detalle.   |
| **Título de Tarjeta / Módulo (`h3`)** | `font-display text-base font-bold text-wala-ink`                                    | Sin abuso de `font-black`.                                                          |
| **Texto de cuerpo / Listas / Inputs** | `text-sm sm:text-base text-wala-ink` (`16px` en inputs móvil para evitar zoom iOS)  | Labels en `text-sm font-medium text-wala-ink`.                                      |
| **Metadatos, badges y kickers**       | `text-xs` (`12px`)                                                                  | **PISO ABSOLUTO `>= 12px`**. Prohibido `text-[9px]`, `text-[10px]` o `text-[11px]`. |
| **Cifras monetarias y cantidades**    | **Siempre** incluir `.tabular-nums`                                                 | Formato estándar Perú: `S/ 1,425.00`, `+S/ 9.50`, `-S/ 100.00`.                     |

> **Regla `data-preserve-case`:** El proyecto aplica mayúsculas automáticas en `input[type="text"]` mediante `style.css` y `main.js`. En campos donde la capitalización natural importa (nombres de personas/clientes, correos, notas, descripciones largas), incluir siempre `data-preserve-case="true"`.

---

## 4. Layout, Radios y Regla Anti-"Muñeca Rusa"

### 4.1 Jerarquía Plana (Máximo 1 Nivel de Contención)

- **Prohibido anidar tarjeta dentro de tarjeta dentro de un wrapper con sombra.**
- Separar bloques internos, filas de movimientos, desgloses de métricas y líneas de recibo usando **`divide-y divide-wala-divider`** o **`divide-x divide-wala-divider`** (`1px solid #D6CFC4`), jamás sub-tarjetas de colores pastel.
- **Mobile-First real (`< sm` · `360–430 px`):**
  - El flujo transaccional corre **directo sobre `bg-wala-paper`** con un único margen `px-4`, sin tarjeta envolvente externa `rounded-3xl shadow-2xl`.
  - En Desktop (`sm:` / `lg:`): los flujos paso a paso se centran en una hoja limpia `max-w-2xl bg-wala-surface border border-wala-divider rounded-2xl p-6 sm:p-8`; el Dashboard usa `max-w-7xl mx-auto px-4 md:px-6` con `grid-cols-1 lg:grid-cols-2 gap-5 items-start`.

### 4.2 Escala Estricta de Radios, Sombras y Áreas Táctiles

- **Hoja externa desktop / Bottom-Sheet superior:** `rounded-2xl` (o `rounded-t-2xl` en móvil).
- **Tarjetas principales, inputs, botones CTA, tiles de `MicroApps`, recibos y alertas:** `rounded-xl` (`12px`).
- **Controles internos, íconos enmarcados del Header/Resumen, badges de tipo (`Venta`, `Salida`), botones segmentados:** `rounded-lg` (`8px`).
- **Pills de estado (`Pro`, `Pagado`, `En Local`, `Existente`, `+S/ 15218.00`), puntos de progreso y avatares:** `rounded-full`.
- **Sombras:** **CERO sombras difusas pesadas (`shadow-lg`, `shadow-xl`, `shadow-2xl`, `shadow-blue-500/25`)** y **CERO gradientes en botones/tarjetas**. Toda elevación se resuelve con contraste de superficie (`wala-paper` vs `wala-surface`) y borde `1px border-wala-divider`.
- **Áreas táctiles:** Mínimo **`min-h-[44px]`** en controles/botones de header y **`min-h-[48px]`** en botones de dock y CTAs principales.

---

## 5. Recetas de Componentes Aprobados (Estándar de Producción)

### 5.1 Shell Global (`MainLayout`, `Header`, `Sidebar`)

- **`Header`:** `sticky top-0 z-40 h-14 sm:h-16 bg-wala-paper/95 backdrop-blur-sm border-b border-wala-divider px-4 md:px-6`. Izquierda: `Menu` (`@iconoir/vue`) en `wala-ink`. Centro: nombre del negocio en `font-display font-extrabold` + `PremiumBadge` con `BrightCrown`. Derecha: ícono `?` (Ayuda/Soporte).
- **Sin FAB flotante:** Está **prohibido** montar botones flotantes sobre el cuadrante inferior derecho (`bottom-28 right-4`) que choquen con el dock.
- **`Sidebar`:** `bg-wala-surface border-r border-wala-divider`.
  - Ítem activo: **`bg-wala-muted/70 text-wala-ink font-semibold rounded-lg`** con el ícono en `text-wala-primary`.
  - **PROHIBIDO `border-l-2` o `border-l-4`** en ítems de menú o tarjetas (evita el borde lateral artificial estilo IA).

### 5.2 Tarjetas del Dashboard (`StreakWidget`, `MicroApps`, `ResumenDay`, `ListRecordByDay`)

- **`StreakWidget`:** `bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5`. Llama (`FireFlame`) + número `font-display text-3xl font-extrabold tabular-nums` en `wala-primary` a la izquierda; divisor vertical `border-r border-wala-divider`; 3 líneas de checklist con puntos `w-2 h-2 rounded-full` (`bg-wala-primary` cumplido / `bg-wala-divider` pendiente). Sin `animate-ping-slow`.
- **`MicroApps`:** Única grilla responsiva `grid-cols-4 gap-2.5 sm:gap-3.5`. Tiles `bg-wala-surface border border-wala-divider rounded-xl` con ícono `@iconoir/vue` coloreado según los 5 roles (`Ventas` → `wala-in`, `Gastos` → `wala-out`, `Inventario` → `wala-system`) y 4.º tile `+ Más Apps` en `bg-wala-primary-soft border-wala-primary/30 text-wala-primary`. El bottom-sheet de `Más Apps` **siempre lleva íconos `@iconoir/vue`** y agrupa módulos en 2 secciones separadas por `border-t border-wala-divider` (_Operación diaria_ y _Gestión y cuentas_).
- **`ResumenDay`:**
  - **Colapsado (Regla de 3 segundos):** Muestra ícono en `bg-wala-paper border-wala-divider rounded-lg`, título/subtítulo a la izquierda, y **siempre visible a la derecha**: `Saldo actual` (`font-display font-extrabold tabular-nums`) + pill de variación (`+S/ ...` en `bg-wala-in-soft text-wala-in` o `-S/ ...` en `bg-wala-out-soft text-wala-out`).
  - **Expandido:** 1 cifra protagonista (`Saldo actual`) + fila horizontal `grid-cols-3 divide-x divide-wala-divider border-y border-wala-divider` (`Saldo inicial | Ingresos | Salidas`) + pills de cuentas en `bg-wala-paper border-wala-divider`.
- **`ListRecordByDay` (Patrón Libro Contable):**
  - 1 sola tarjeta `bg-wala-surface border border-wala-divider rounded-xl` con filas abiertas separadas por `divide-y divide-wala-divider`.
  - Cada fila: pill de tipo (`Venta` `wala-in-soft/in`, `Salida` `wala-out-soft/out`, `Transferencia` `wala-system-soft/system`) + indicador de cuenta (`Yape / Plin` en `wala-system`, `Efectivo` en `wala-in`) + timestamp/entidad en `text-xs text-wala-ink-muted` + descripción opcional en `text-sm text-wala-ink`; a la derecha monto `font-display font-bold tabular-nums` + botón `InfoCircle` discreto.
  - Carga: `AppSkeleton` en `bg-wala-muted`. Vacío: doodle en `mix-blend-mode: multiply` + texto breve.

### 5.3 Dock Inferior y Jerarquía de Botones (`MainBtns`, `NavigationBtnBARB`)

- **Contenedor dock:** `fixed bottom-0 left-0 right-0 z-40 bg-wala-surface/95 backdrop-blur-sm border-t border-wala-divider px-4 py-3` (en flujos sobre papel: `bg-wala-paper/95`).
- **`MainBtns` (Proporción `2 : 3`):**
  - Día sin abrir → `APERTURAR` (`bg-wala-primary text-white`) + `REGISTRAR` (`bg-wala-muted text-wala-ink-muted cursor-not-allowed`).
  - Día abierto → `CERRAR` (`border border-wala-divider bg-wala-surface text-wala-ink hover:bg-wala-muted`) + `REGISTRAR` (`bg-wala-primary hover:bg-wala-primary-hover text-white`).
- **`NavigationBtnBARB`:** `Atrás` ligero (`text-wala-ink-secondary hover:bg-wala-muted`, sin borde pesado), `Siguiente` sólido (`bg-wala-ink text-white`), `Finalizar` sólido (`bg-wala-system hover:bg-wala-system-hover text-white`).
- **Acción Destructiva (`Eliminar Venta`, etc.):** Outline de ancho completo o secundario en `border border-wala-out/40 text-wala-out hover:bg-wala-out-soft rounded-xl min-h-[44px]` con ícono `Trash`, separado del contenido por `border-t border-wala-divider`.

### 5.4 Tarjetas de Selección, Formularios y Comprobantes

- **Tarjetas de selección (`StepIncomeOrExpense`, `StepCashOrBank`, `StepSalesChannel`):**
  - Reposo: `bg-wala-surface border border-wala-divider rounded-xl p-4 sm:p-5`. Ícono `@iconoir/vue` **directo (sin caja interior envolvente)**, título `font-display font-bold` y 1 línea corta descriptiva siempre visible (**cero tooltips `group-hover`**).
  - Activo: `border-2` + fondo `-soft/60` del rol semántico correspondiente (`wala-in` para Pedido/Efectivo, `wala-out` para Gasto, `wala-system` para Transferencia/Yape-Plin/Canales, `wala-ink` + `bg-wala-quote` para Tarjeta). En cuentas, mostrar siempre `Disponible: S/ ...` en `font-mono text-xs tabular-nums`.
- **Formularios e Inputs (`StepAddExpenseDetails`, `AutocompleteLocal`):**
  - Inputs: `rounded-xl border border-wala-divider bg-wala-paper px-3.5 py-2.5 text-base sm:text-sm text-wala-ink focus:border-wala-primary wala-focus`.
  - Controles segmentados (ej. `Por kg` / `Por dinero (S/)`): contenedor `bg-wala-surface border border-wala-divider rounded-lg p-0.5`, opción activa en `bg-wala-system text-white font-semibold rounded-md`.
  - **`MarginGuard` (inline):** `bg-wala-highlight border border-wala-divider rounded-xl px-3.5 py-2.5 text-xs` con ícono `WarningTriangle` en `text-wala-primary`, dato numérico en `tabular-nums` y mensaje breve a la derecha.
  - **Multi-ítem + Total:** Separar el formulario de la lista de ítems con `border-t border-wala-divider`; cada ítem en `bg-wala-paper border border-wala-divider rounded-xl px-4 py-3` con botón `×` táctil, y fila final `Total` en `bg-wala-quote border border-wala-divider rounded-xl` con cifra en `font-display font-extrabold text-wala-in tabular-nums`.
- **Comprobante / Resumen (`SummaryOfRegister`):**
  - Arriba: doodle minimalista de recibo (`mix-blend-mode: multiply`), título `font-display font-extrabold`, fecha `font-mono text-xs text-wala-ink-muted` y acción `Compartir` discreta a la derecha.
  - Contenedor único de recibo (`bg-wala-paper border border-wala-divider rounded-xl divide-y divide-wala-divider`):
    1. Cabecera centrada: pills de estado y canal (`Pagado` `wala-in-soft/in` + `En Local` `wala-system-soft/system`) + cifra hero (`+S/ 9.50` en `Outfit 800`) + label `Total de la venta`.
    2. Fila `Medio de pago` (y `Cliente` cuando aplique) con ícono `@iconoir/vue`.
    3. Sección `PRODUCTOS`: kicker `text-xs font-display font-bold uppercase text-wala-ink-muted`, filas abiertas separadas por `1px` y línea pie con conteo de ítems + total.

### 5.5 Estados Emocionales, Loaders, Toasts y `PremiumBadge`

- **4 únicos momentos con Doodles (`mix-blend-mode: multiply`):** (1) `FullScreenLoader`, (2) Estados vacíos (`ListRecordByDay`, listas sin registros), (3) `FeatureGate` (candado editorial), (4) Confirmación `SummaryOfRegister`.
- **`FullScreenLoader`:** Fondo `bg-wala-paper` (`#FAF8F5`), doodle arriba, pasos en tarjeta limpia `bg-wala-surface border-wala-divider rounded-xl` usando `wala-in` (listo), `wala-system` con `.wala-spin` (cargando) y `wala-muted` (pendiente). Prohibido `#6366f1`.
- **`AppSkeleton`:** Bloques `bg-wala-muted rounded animate-pulse` respetando la geometría de filas o KPIs reales.
- **`ToastNotification`:** `rounded-xl border p-3.5 text-sm text-wala-ink` en 4 variantes (`wala-in-soft`, `wala-out-soft`, `wala-highlight`, `wala-system-soft`) con ícono `@iconoir/vue` o punto de color.
- **`PremiumBadge` (CERO degradados):**
  - `Plan Pro`: `bg-wala-primary text-white` (o variante suave `bg-wala-primary-soft border border-wala-primary/30 text-wala-primary` en `Header`) + ícono `BrightCrown`.
  - `Plan Max`: `bg-wala-ink text-wala-highlight` + ícono `BrightCrown`.
  - `Free`: `bg-wala-muted border border-wala-divider text-wala-ink-secondary`.

---

## 6. Iconografía y Movimiento

- **100% `@iconoir/vue`** con trazo consistente (`stroke-width: 1.8` a `2.0`). Prohibido copiar SVGs inline de Heroicons, usar emojis (`💰`, `⚠️`, `📈`, `✅`, `🐢`, `👑`) como UI, o reinstalar `boxicons`/`flaticon`.
- **3 únicas transiciones CSS centralizadas en `src/style.css`** (sin duplicar `<style scoped>` por archivo):
  - `.wala-fade` (`180ms cubic-bezier(0.22, 1, 0.36, 1)`) — opacidad.
  - `.wala-slide` (`200ms cubic-bezier(0.22, 1, 0.36, 1)`) — cambio de paso (`translateY(8px → 0)`).
  - `.wala-sheet` (`220ms cubic-bezier(0.22, 1, 0.36, 1)`) — entrada de Bottom-Sheet (`translateY(24px → 0)`).
- Respetar siempre `@media (prefers-reduced-motion: reduce)`.
- **Validaciones 100% táctiles:** Prohibidos los tooltips dependientes de `group-hover:opacity-100`; mostrar ayudas y errores inline o en banners visibles al tocar.

---

## 7. Checklist Anti-Regresión (Obligatorio antes de cada Commit / PR)

Antes de dar por terminada cualquier vista o componente en `apps/web`, verificar que cumple **todos** estos puntos:

- [ ] Usa únicamente tokens `wala-*` (0 hex hardcodeados, 0 `blue-*`/`purple-*`/`indigo-*`/`slate-*`).
- [ ] No usa `.bg-dot-grid` ni importa `gsap` en rutas de la App operativa.
- [ ] Máximo 1 nivel de contención visual (0 tarjetas dentro de tarjetas; usa `divide-y`/`divide-x border-wala-divider`).
- [ ] Ningún texto es menor a `12px` (`text-xs`); todas las cifras llevan `.tabular-nums`.
- [ ] Todos los botones y controles interactivos tienen `min-h-[44px]` y `.wala-focus`.
- [ ] Hay como máximo **1 botón sólido `bg-wala-primary`** visible en el mismo viewport.
- [ ] Cero degradados (`bg-gradient-*`), cero sombras pesadas (`shadow-lg`/`xl`/`2xl`), cero `border-l-2`/`border-l-4` en ítems o callouts.
- [ ] 100% íconos `@iconoir/vue` (0 emojis UI, 0 Heroicons inline).
- [ ] Validado en `375×812` (móvil full-bleed sin scroll horizontal) y `1280×800` (desktop).
