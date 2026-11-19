# DESIGN.md – Pharma-Lernapp

Design guide for this app, based on the installed skills in `.agents/skills/` (aiforui.dev / Emil Kowalski: `emil-design-eng`, `apple-design`, `choreograph`, `animate`). Read this before building or changing UI.

## Content (has priority over everything else)
- **Question, option, list and solution texts are shown exactly as in `catalog.json`**: no truncation, no `text-transform`, no automatic correction. Original numbers (`q.num`) are always visible.
- Extra explanations are always visibly marked "Zusätzliche Erklärung (nicht Teil des Originals)".

## Color & surfaces
- Colors only through the tokens in `src/index.css` (`bg`, `surface`, `subtle`, `line`, `ink`, `muted`, `accent`, `good`, `bad`, `warn` + `-soft`). Light and dark mode are defined for each token. Never use raw hex values in components.
- Calm palette: one accent (muted blue). Green/red only for right/wrong, amber only for "needs review".
- Header and bottom navigation are translucent material (`.chrome`, blur + saturation). Content scrolls underneath, separated by a hairline shadow, not a hard border. `prefers-reduced-transparency` → solid.

## Typography
- System font (`system-ui`, i.e. SF on Apple devices): optical sizing included, no web-font loading.
- Tracking depends on size: `h1` −0.022em, `h2` −0.012em, body text neutral. Large question text has tight leading, body text 1.5.
- Numbers in statistics are `tabular-nums`.

## Motion
- Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for UI. Never `ease-in`. Color/hover: `ease`.
- Durations: press 100–160 ms, feedback panel 200 ms, progress bars 300 ms. UI never over 300 ms.
- **Animate only `transform`/`opacity`** (progress bars use `scaleX`, never `width`). Never `transition: all`.
- **Every pressable element** uses `.press` → `scale(0.97)` on `:active`.
- **No animation for frequent/keyboard actions**: changing questions (Enter/Weiter), choosing options with a–e. The answer evaluation appears quickly (`.fade-in`, 200 ms, from `translateY(4px) scale(0.99)`, never from `scale(0)`).
- Drag in Zuordnungen: 1:1 tracking, item slightly lifted (`scale(1.02)`, shadow), no delay on the mouse, 150 ms long-press on touch.
- Hover effects only on devices with real hover (`hoverOnlyWhenSupported`).
- `prefers-reduced-motion`: no movement, only short opacity fades. The press scale is dropped.

## Feedback
- Right/wrong immediately after "Antwort prüfen": color + text + solution from the Lösungsbogen. On Android also a short vibration (right: 12 ms, wrong: double pulse). No hints in exam mode.
- Wayfinding: every learning screen shows mode, topic, position (`x / n`) and a way out ("Beenden", back).
