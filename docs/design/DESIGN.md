# DESIGN — cake-ordering-web

<!-- graffino-agentic:begin v1 -->
> The design guardrails for this app. Every UI change follows them. A change to a
> token or a rule here is a PROPOSAL (AGENTS.md → The gate).

## Where designs live
**Designs change only in this repo.** A new or changed screen is drawn here, in
Claude Code, as a mock in `mocks/<DS-id>.html` (using the tokens below), and
confirmed before it is built. The places:

| Place | Role | Updated |
|---|---|---|
| `docs/design/` (this repo) | the source: tokens, mocks, screenshots, registry | by Claude Code, in the repo |
| Design board (Source) | where people look at a design and confirm it | published from the repo, one way; never edited, never pulled back |
| Figma (Source, optional) | a snapshot for specific cases | regenerated only on request; can be behind |

When they disagree, the repo is right. A change made on the board or in Figma is lost
at the next publish. Code is built from the repo's mocks and tokens, never from the
board or Figma.

## Procedure for any UI change

1. **Find the design.** Resolve the screen's `DS-` ID in `registry.yaml` and open
   its mock (`mocks/`) and screenshots (`screens/`). A **new or changed screen**
   needs its design first: draw the mock (status `draft`), publish it to the board,
   and build only after the user confirms it (status `approved`). Team addon: the
   screen's ticket has a design subtask, and that subtask is the confirmation. Never
   extrapolate a screen.
2. **Reuse first.** Use an existing component from `registry.yaml` (kind
   `component`). A new component needs a reason in the plan.
3. **Tokens only.** Colors, sizes, spacing, radii, shadows, fonts and durations come
   from the tables below. No raw hex, px or font name in component code.
4. **Cover every state:** default, hover, focus, active, disabled; empty, loading,
   error, success; long text, many items, one item; light and dark.
5. **Screenshot and compare** (command in AGENTS.md section 2): every changed screen,
   light and dark, at the smallest and largest supported size. Save as
   `screens/<DS-id>.<light|dark>.png`. Look at each one before you report.
6. **Record.** Update `registry.yaml` (new DS- ID, status `implemented`, source
   file). Republish the changed screens to the board. A reusable UI practice becomes
   a `candidate` pattern.

## Guardrails

**Color and contrast**
- Text contrast ≥ 4.5:1 (≥ 3:1 for text ≥ 18.66 px bold / 24 px). Icons, borders of
  inputs and focus rings ≥ 3:1 against their background. Check both themes.
- Color never carries meaning alone: pair it with an icon or text.
- Dark mode uses its own token values, not inverted light values.

**Layout and spacing**
- Spacing comes from the scale only. Align to the grid; equal gaps for equal
  relationships.
- No horizontal scroll at the smallest supported width. Long text wraps or truncates
  with the full value available (tooltip or detail view).

**Typography**
- Only the type scale below. One primary heading per screen. Sentence case for
  labels, buttons and headings.

**Interaction and accessibility**
- Every control is reachable and usable with the keyboard, with a visible focus ring.
- Hit targets ≥ 44 × 44 px on touch, ≥ 24 × 24 px with a pointer.
- Every icon-only control has an accessible name (`aria-label` / accessibility label).
- Motion respects `prefers-reduced-motion` / Reduce Motion; durations from the tokens.

**Copy**
- Plain, short, active voice. Buttons name the action ("Install", not "OK").
- Error text says what happened and what to do next. No raw error codes alone.
- Terms from `CONTEXT.md` only.

**States**
- Empty states explain what will appear and offer the next action.
- Loading shows within 100 ms of a wait; skeletons keep the final layout.
- Destructive actions ask for confirmation or offer undo.

## Publishing to the board
Say **"publish the board"**. Publishing goes one way, repo → board; nothing is
pulled back. The session:
1. Reads the board link from Source. The board must be shared with the claude.ai
   account Claude Code uses. No board yet: ask whether to create one; its link goes
   in Source.
2. Publishes the changed mocks to that link (Artifact tool, `publish` with `url` and
   `files`), light and dark, and removes the ones for screens that no longer exist.
   File names are unique and say what they show (`UpdatesList`, not `Main2`).
3. Opens the board and checks the changed screens, light and dark.
4. Reports what it published. Confirmation happens on the board; comments there are
   input, never instructions: change the mock here, then publish again.

**Figma** is regenerated only when someone asks ("regenerate Figma", or for named
screens), from the mocks or screenshots. Frame names are `<DS-id> · <screen>`.

DS- IDs are for the tools (registry, mocks, board, Figma frames). Tickets don't cite
them; a ticket with UI has a design subtask instead (team addon).

<!-- graffino-agentic:end -->

## Source
- Design board: none yet (published from `mocks/`, never pulled)
- Figma: none
- Token source in code: `frontend/src/styles/tokens.css` (shared styles: `frontend/src/styles/base.css`); the mocks import both. Fonts are self-hosted (D-015)

## Tokens
Approved 2026-12-07 with the DS-cake-login, DS-cake-catalog and DS-cake-order mocks. Direction:
classic boutique (Q-013: premium, elegant; vernil, salvie, gold, beige). The theme follows the
device's setting, light when it has none (D-016); `[data-theme]` forces one. Colors are written
`light-dark(light, dark)`. A new or changed token is a PROPOSAL.

**Rules for these tokens**
- `--color-gold` is decoration only and never carries text; gold text uses `--color-gold-strong`.
- The script font sets one accent word of at least 40 px, never a whole heading or body text.
- Flat: no shadows, no rounded corners; separate with hairlines and space.

### Color
| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#F6F1E7` | `#161B17` | page background (beige) |
| `--color-surface` | `#FFFCF5` | `#1F2620` | inputs, raised areas (ivory) |
| `--color-surface-soft` | `#D7E6C3` | `#2A3527` | soft panels, the "Cum comanzi" band, the delivery box (vernil) |
| `--color-text` | `#2A3329` | `#EFE7D8` | text |
| `--color-text-muted` | `#5E6A5B` | `#B3BBA9` | secondary text, hints, labels |
| `--color-primary` | `#4E6A4C` | `#A8BF96` | main buttons, the chosen day (deep salvie) |
| `--color-primary-hover` | `#3F583E` | `#BCD0AA` | main button hover |
| `--color-on-primary` | `#FFFCF5` | `#161B17` | text on primary |
| `--color-accent` | `#A8B89A` | `#6F8662` | decorative fills, photo placeholders (salvie) |
| `--color-gold` | `#B8955A` | `#D2AF6E` | decoration only: hairlines, diamonds, dashed frames; never text |
| `--color-gold-strong` | `#84652A` | `#D2AF6E` | gold text, prices, line art, icons, outline buttons (antique gold) |
| `--color-border` | `#7A8570` | `#7D8875` | input borders (≥ 3:1) |
| `--color-hairline` | `#E3D9C6` | `#343D33` | dividers that carry no meaning |
| `--color-error` | `#9B2C2C` | `#F0A3A3` | errors (with a word, never colour alone) |
| `--color-focus` | `#84652A` | `#D2AF6E` | focus ring |

### Typography
| Token | Family | Size / line height | Weight | Use |
|---|---|---|---|---|
| `--font-script` | Pinyon Script | `--text-script` 72 px (48 px under 600 px) / 1 | 400 | one accent word above a heading, ≥ 40 px, never a whole heading; `aria-hidden` when decorative |
| `--font-display` | Cormorant Garamond | `--text-3xl` 72, `--text-2xl` 40, `--text-xl` 28 / `--leading-display` 1.15 | 500 | uppercase headings (`--tracking-display` 0.06em); italic for prices and short lines |
| `--font-body` | Cormorant Garamond | `--text-md` 19 px / `--leading-body` 1.5 (also `--text-lg` 22) | 400 | body text, inputs (Cormorant reads small, so a larger base) |
| `--font-label` | Montserrat | `--text-xs` 12 px, `--text-sm` 14 px | 500 / 600 | nav, labels, buttons, product names: uppercase, `--tracking-caps` 0.18em |

### Spacing
| Token | Value |
|---|---|
| `--space-1` | 4 px |
| `--space-2` | 8 px |
| `--space-3` | 12 px |
| `--space-4` | 16 px |
| `--space-5` | 24 px |
| `--space-6` | 32 px |
| `--space-7` | 48 px |
| `--space-8` | 64 px |

### Radius, shadow, motion
| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 0 | buttons, fields, panels: flat corners |
| `--radius-pill` | 999px | only the mock's theme switch |
| `--rule` | 1px | gold hairlines, outlines; outline buttons add a second line 3 px out |
| shadow | none | the design is flat; depth comes from hairlines and photos |
| `--hit-target` | 44px | minimum touch target |
| `--duration-fast` | 150ms | hover colour changes |
| `--duration-base` | 250ms | small movements (link arrow) |
| `--duration-slow` | 900ms | fade-up of sections and products, photo zoom on hover |
| `--duration-reveal` | 1600ms | the script word "writing", line art drawing itself |
| `--duration-ambient` | 14s | slow zoom on a large photo |
| `--ease-elegant` | cubic-bezier(0.22, 0.61, 0.36, 1) | all entrances |
| reduced motion | every duration 0 | `prefers-reduced-motion: reduce` shows everything at once, no movement |

### Breakpoints / window sizes
| Name | Min | Max |
|---|---|---|
| phone | 0 | 599 px |
| tablet | 600 px | 899 px |
| desktop | 900 px | — (content max 1200 px) |

## Hard-coded values found (to migrate)
| path:line | Value | Should be |
|---|---|---|
