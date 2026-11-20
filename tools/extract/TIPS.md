# Learning tips per question: mnemonic + short explanation (script first)

For every question of your catalog(s) write, in German:
1. `mnemonic` – a short **Eselsbrücke** (max ~20 words) that helps remember the CORRECT answer
   (acronym, rhyme, image, word play, "Merke: …"). It must be factually consistent with the official solution and
   not silly. If no real mnemonic fits, write a crisp memorable "Merksatz" instead (still ≤ 20 words).
2. `explanation` – 1–3 sentences (max ~60 words) WHY the official solution is correct
   (for "nicht"/"falsch" questions: why that option is the wrong statement; for Zuordnungen: the key reason
   per pair in one compact sentence).

## Inputs
- Questions + official solutions: `build/verified/<CID>.json` (sections → questions; `solution` = official key).
- Script text: `build/scripts/<TOPIC>.txt` with markers `######## DATEI: <file>` and
  `--- <file> · Seite N ---` or `--- <file> · Bild N (Texterkennung) ---`. Use Grep on distinctive keywords of each
  question (and Read around hits) to find the passage. Texterkennung text can contain OCR typos – that is fine.

## Source rules (this is checked automatically – be exact)
- If the script contains a passage that supports the explanation:
  `origin: "skript"`, `source: "Skript: <file>, Seite N"` (or `"Skript: <file>, Bild N"`) taken from the marker the
  passage sits under, and `quote`: 4–15 consecutive words copied EXACTLY from that passage (as it appears in the
  .txt, including OCR typos). The explanation must paraphrase what that passage says.
- If the script does not cover it: `origin: "claude"`. Use your expert knowledge; for facts you are not sure about,
  check with WebSearch/WebFetch (load via ToolSearch "select:WebSearch,WebFetch") and then set
  `source: "Internet: <Seite> (<URL>)"`; otherwise `source: "Fachwissen"`. No `quote` for origin claude.
- Never invent a page or a quote. A wrong "skript" claim is worse than an honest "claude".
- The explanation must support the official key. If your sources contradict it, keep the key, append
  "Hinweis: Die Quelle weicht hier vom Lösungsbogen ab." and set `"conflict": true`.
- The `mnemonic` is always your own creation (it is shown as "von Claude").
- Plain German, no markdown, no emojis. Paraphrase, don't copy long passages.
- For figure questions (`figure: true`) you may look at `app/public/content/crops/<CID>-<sectionIndex>-<num>.webp`
  with the Read tool to see the drawing.

## Output
Write `build/tips/<CID>.json` (UTF-8, ensure_ascii off), keyed `"<sectionIndex>|<num>"` (0-based section index in
`build/verified/<CID>.json`):
```json
{
  "0|1": {"mnemonic": "…", "explanation": "…", "origin": "skript", "source": "Skript: Verdauung.pdf, Seite 12", "quote": "…"},
  "0|2": {"mnemonic": "…", "explanation": "…", "origin": "claude", "source": "Fachwissen"}
}
```
Every question must have an entry. Validate with
`python3 -c "import json;print(len(json.load(open('build/tips/<CID>.json'))))"`. Report in ≤ 5 lines: count,
how many skript vs claude, conflicts.
