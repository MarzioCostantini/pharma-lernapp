# DESIGN.md – Pharma-Lernapp

Design guide for this app, based on the installed skills in `.agents/skills/` (aiforui.dev / Emil Kowalski: `emil-design-eng`, `apple-design`, `choreograph`, `animate`). Read this before building or changing UI.

## Content (has priority over everything else)
- **Question, option, list and solution texts are shown exactly as in `catalog.json`**: no truncation, no `text-transform`, no automatic correction. Original numbers (`q.num`) are always visible.
- Short explanations of technical terms in the question are hidden by default; the button "Fachbegriffe erklären" shows them for the current question only.
- Extra explanations are always visibly marked "Zusätzliche Erklärung (nicht Teil des Originals)".

## Layout (since 25.11.2026: structure based on StudySmarter, light)
- Measured with the Replica skill (`.claude/skills/replica-*`), reference screenshots in `replica/screens/` (not in git), tokens in `replica/design/tokens.json` (`contrast.py` → 0 AA errors).
- Desktop (≥ lg): sidebar on the left (264 px: logo, Start/Themen/Prüfung/Profil, "Zuletzt gelernt", user card at the bottom), content in a bright panel with rounded corners. Phone: slim top bar + bottom bar with 4 tabs.
- Home: task cards (title → topic, progress bar, "x offen / y % abgeschlossen", highlighted action row with "Lernen starten"); on the right a week calendar + today's goal (20 questions) + Fehlertraining/Prüfung.
- Handwritten notes (`HandNotes`): from `md` up to the right of the answers (sticky, space reserved before answering so nothing moves), on the phone directly below the answers. Only visible after "Antwort prüfen", never in exam mode.
- Topic page: tabs Lernen / Fortschritt / Fragen. Themen page = card grid with a colored top edge and a progress ring.
- Fonts: Outfit (headings, `font-display`) + Source Sans 3 (body text), both open Google fonts. Accent blue #2264F5. No StudySmarter logos, illustrations, mascots or texts.

## Color & surfaces
- Colors only through the tokens in `src/index.css` (`bg`, `surface`, `subtle`, `line`, `ink`, `muted`, `accent`, `good`, `bad`, `warn` + `-soft`). Light and dark mode are defined for each token. Never use raw hex values in components.
- Calm palette: one accent (blue #2264F5). Green/red only for right/wrong, amber only for "needs review".
- Header and bottom navigation are translucent material (`.chrome`, blur + saturation). Content scrolls underneath, separated by a hairline shadow, not a hard border. `prefers-reduced-transparency` → solid.

## Typography
- Outfit for headings, Source Sans 3 for body text (Google Fonts).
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
