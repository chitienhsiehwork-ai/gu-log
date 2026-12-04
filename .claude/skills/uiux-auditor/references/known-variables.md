# gu-log CSS Variable Palette

Always prefer an existing variable over a new hex. New variables are OK when the existing palette genuinely doesn't cover the use case (e.g. "source-citation link" needed its own var because it sits on `--color-surface`, not on `--color-bg`, and the page accent had insufficient contrast on that surface).

Hex values live only in `src/styles/global.css`: the `:root` block (Dracula dark, default) and the `[data-theme='light']` block (Solarized light). Read them there or from computed styles; this file only says what each variable is for, so it cannot drift from the CSS.

## Common variables

| Variable | Role |
|---|---|
| `--color-bg` | Page background |
| `--color-surface` | Card / citation / code background |
| `--color-surface-hover` | Hover state on cards |
| `--color-surface-meta` | Secondary text on `--color-surface` (cards, quiz) |
| `--color-text` | Primary body text |
| `--color-text-muted` | Secondary text on `--color-bg` (not verified on surface) |
| `--color-accent` | Link + brand accent (dark: hot pink, light: navy) |
| `--color-border` | Dividers |
| `--color-badge-sd` / `-gp` / `-mp` / `-lv` | Series badges (SD green, GP cyan/navy, MP orange/sienna, Lv purple) |
| `--color-mogu-orange` | Mogu's note border |
| `--color-heading-sd` / `-gp` | Dimmed SD / GP section headings |
| `--color-source-link` | Source-citation link, verified on `--color-surface` |
| `--color-status-success` / `-danger` | Quiz and status feedback |

## Design intent

- Dark uses **Dracula**, not Solarized dark. The `--color-accent` is hot pink by tradition.
- Light uses **Solarized light**, and `--color-accent` is navy.
- When a UI element lives on `--color-surface` instead of `--color-bg`, a variable verified only on the page background may not clear WCAG AA on that surface; that's the exact failure mode that produced this skill. For elements on surface, prefer a variable whose hex has been verified on the surface specifically (like `--color-source-link` or `--color-surface-meta`).

## Adding a new variable

1. Pick a semantic name (`--color-<thing>-<role>`), not a palette name (`--color-pink-light`).
2. Define it in **both** `:root` and `[data-theme='light']`.
3. Annotate both declarations with `/* ... on #xxxxxx */` so `scripts/check-contrast.mjs` verifies the pair.
4. Commit CSS only — never inline the hex in a component `<style>` block.
