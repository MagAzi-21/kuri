# Kuri Creatives & Events — UI/UX & Engineering Guidelines

## Design System: shadcn/ui (`ui.shadcn.com`) + Kuri Brand Tokens

All UI components, layouts, and interactions across `index.html`, `app.html`, and `admin.html` MUST follow **shadcn/ui** conventions adapted to the Kuri Creatives & Events crimson & zinc palette.

### 1. Icons (Lucide Only — No AI Slop)
- Use **Lucide Icons** (`https://unpkg.com/lucide@latest`) exclusively—matching `ui.shadcn.com`'s default icon set.
- Never use default Unicode emojis or custom inline `<svg>` icon/logo placeholders.
- **No "AI slop" decorative icons:** Never use `sparkles`, `wand-2`, `bot`, or decorative `shield` / `zap` icons on hero pills, marketing badges, or buttons where plain typography, a crisp `6px` dot, or a functional icon (`arrow-right`, `calendar`, `map-pin`, `qr-code`, `pen-tool`, `sliders-horizontal`, `check`) belongs.
- Standard icon sizing: `w-3.5 h-3.5` (badges/micro-buttons), `w-4 h-4` (buttons/inputs), `w-5 h-5` (bottom nav/section headers).

### 2. Color & Theme Tokens (Dark + Light Parity)
- **Dark Mode (`html.dark`):**
  - `--bg-canvas`: `#000000`
  - `--bg-surface`: `#111113`
  - `--bg-card`: `#18181B`
  - `--border-color`: `#27272A`
  - `--text-primary`: `#FFFFFF`
  - `--text-secondary`: `#A1A1AA`
- **Light Mode (`html.light`):**
  - `--bg-canvas`: `#FAFAFA`
  - `--bg-surface`: `#F4F4F5`
  - `--bg-card`: `#FFFFFF`
  - `--border-color`: `#E4E4E7`
  - `--text-primary`: `#09090B`
  - `--text-secondary`: `#52525B`
- **Primary Brand Accent (`--brand-red`):** `#D20000` (hover `#E10600` dark / `#B91C1C` light).
- **Focus Ring (`--ring`):** `rgba(210, 0, 0, 0.45)` on interactive inputs, selects, textareas, and buttons (`focus-visible:outline-none focus-visible:ring-2`).

### 3. shadcn/ui Component Primitives & Spacing
- **Cards (`Card`):** `1px solid var(--border-color)`, `rounded-2xl` / `rounded-xl`, crisp hierarchy (`CardHeader`, `CardContent`, `CardFooter`).
- **Buttons (`Button`):**
  - *Primary (`default`):* `bg-[#D20000]` with white bold label, `min-h-[40px]` (`44px` on mobile touch targets), `active:scale-[0.98]`.
  - *Secondary / Outline:* `1px solid var(--border-color)`, `kuri-surface` / `kuri-card`, subtle hover opacity/background shift.
  - *Destructive:* Soft red surface (`bg-red-50 dark:bg-red-950/40`) with red border and text.
- **Inputs, Selects & Textareas (`Input`, `Select`, `Textarea`):**
  - `1px solid var(--border-color)`, `kuri-input`, `rounded-xl`, `text-base sm:text-xs` (16px on mobile to prevent viewport auto-zoom), clear `focus:border-[#D20000]` + ring.
- **Badges (`Badge`):** `rounded-full` or `rounded-md`, `font-mono text-[10px] font-bold uppercase tracking-wider`.
- **Tabs (`Tabs`):** Pill-based tab triggers (`rounded-full`) with horizontal scroll (`overflow-x-auto no-scrollbar`) on mobile viewports.
- **Typography:** `'Neue Haas Grotesk Display Pro', 'Helvetica Neue', 'Inter', Arial, sans-serif` (with `font-feature-settings: "cv02", "cv03", "cv04", "cv11"`, `font-weight: 400/500`, `letter-spacing: -0.03em`, `line-height: 1.12` on display headlines); `JetBrains Mono` strictly for IDs, timers, counts, and status badges.

### 4. Brand Assets & Zero-Placeholder Rule
- Always use real brand files from `assets/` (`assets/darkmode-logo.png`, `assets/main-logo.png`, `assets/favicon.png`).
- Never hardcode mock events, fake users, or seed passes; keep `EVENTS_DATA` and `APPLICATIONS_DATA` backed by `localStorage` and per-account Telegram IDs.
