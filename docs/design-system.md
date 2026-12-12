# Clara Enterprise Design System

This document defines the unified monochrome-neumorphic + orange-accent visual design system implemented across all Clara workspace routes (`/`, `/role-integrity`, `/evaluation-integrity`, `/decision-records`, `/workforce-equity`).

## 1. Color Tokens

| Token | Hex | Usage |
|---|---|---|
| `--clara-bg` / `--clara-surface` | `#FFFFFF` | Primary cards, sidebar, top bar, document panels |
| `--clara-surface-secondary` | `#F6F6F6` | Workspace canvas, secondary containers, table headers, input backgrounds |
| `--clara-black` / `--clara-text` | `#141414` | Primary typography, active navigation pill, primary buttons, solid highlight cards |
| `--clara-orange` | `#EF6131` | Single accent color: priority/alert badges, high-severity indicators, active hover states, key chart series |
| `--clara-text-muted` | `#7A7A7A` | Secondary metadata, subtitles, axis labels, helper copy |
| `--clara-border` | `#E7E7E7` | Fine 1px card, table, and input borders |

**Strict exclusions:** No gradients, no emojis, no blue/teal/purple/yellow/neon colors, and no glassmorphism.

## 2. Typography

- **Primary Font Family:** `Roboto, "Helvetica Neue", Arial, sans-serif` (`--clara-font-sans` and `--clara-font-serif` in `frontend/src/app/globals.css`).
- **Monospace Font:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` for technical codes/IDs.

## 3. Cards, Surfaces & Elevation

- **Corner Radius:** `18px`–`20px` (`rounded-[18px]` / `rounded-[20px]`) on primary cards and studios; `rounded-2xl` on nested panels; `rounded-full` on pills and buttons.
- **Shadows:** Soft directional neumorphic shadow (`0 10px 28px -10px rgba(20, 20, 20, 0.08), 0 2px 6px -1px rgba(20, 20, 20, 0.04)`).
- **Hover Transitions:** `transition-all duration-200 hover:-translate-y-0.5` with elevated shadow and `#141414` / `#EF6131` border transition.
- **Visual Variety:** Selective solid `#141414` black and `#EF6131` orange KPI/header cards paired with floating white `#FFFFFF` cards.

## 4. Charts

- All Recharts visualizations (`OverviewChartsSection`, `RoleOverviewCards`, `EvaluationOverviewCards`, and all `Workforce Equity` charts) strictly use `#141414` (black), `#7A7A7A` / `#E7E7E7` (gray), and `#EF6131` (orange).

## 5. Responsive & Cross-Page Shell

- **Navigation:** `SidebarNav` collapses to a scrollable horizontal bar on narrow/mobile viewports and expands to a fixed `w-64` rail on `lg+` screens.
- **Top Bar & Notifications:** `TopBar` includes the tenant badge, synthetic-data disclosure pill, and `NotificationBell` linking persisted findings to their supporting records.
- **Talk to Clara:** `TalkToClaraWidget` renders a persistent floating button on the right side of every route, opening a contextual side panel grounded in persisted database records.
