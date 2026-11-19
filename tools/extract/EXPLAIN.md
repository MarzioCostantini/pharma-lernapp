# Writing short explanations ("Warum ist das richtig?")

For each question of your catalog(s) write a SHORT explanation in German (1–3 sentences, max ~60 words)
of WHY the official solution is correct. It is shown after answering, clearly marked as an additional
explanation. The original question/answer text is never changed.

## Inputs
- Questions + official solutions: `build/verified/<CID>.json` (sections → questions; `solution` is the official key
  from the Lösungsbogen, e.g. ["a","e"] or ["1d","2a",…]).
- Script text for the topic: `build/scripts/<TOPIC>.txt` (contains `######## DATEI: <file>` and `--- <file> · Seite N ---`
  markers). Search it with Grep/Read for the relevant passage.

## Rules
1. The explanation must support the official solution. Never claim a different answer is correct.
   If your sources clearly contradict the official key, still do not change the key — write the explanation
   based on the sources and append the sentence "Hinweis: Die Quelle weicht hier vom Lösungsbogen ab." and set
   `"conflict": true`.
2. Prefer the script. Only if the script does not cover it, use WebSearch/WebFetch (load them via ToolSearch
   "select:WebSearch,WebFetch") and use reliable sources: Fachinformation/Gebrauchsinformation, Lehrbuch- or
   Uni-Seiten, DocCheck Flexikon, Gelbe Liste, Pharmazeutische Zeitung, gesetze-im-internet.de (law),
   BfArM/PEI/EMA, de.wikipedia.org. Keep web research efficient: one or two searches per question at most;
   group related questions.
3. Content: name the key fact(s) that make the correct option(s) correct; for "nicht"/"falsch" questions say why
   that option is the wrong statement. For Zuordnungen, briefly state each pair's reason in one compact sentence
   (e.g. "Morbus Basedow → erhöhtes T₃/T₄ (Hyperthyreose), Conn → Aldosteron, …"). Write in plain German, no
   markdown, no emojis.
4. `source`: where the explanation comes from, e.g. `"Skript: Skript Chemie.pdf, S. 42"` or
   `"Internet: DocCheck Flexikon – Glaukom (https://flexikon.doccheck.com/de/Glaukom)"`. If you combined script and
   general textbook knowledge, cite the script page. Do not invent page numbers – take them from the markers.
5. Never copy long passages verbatim from sources (max one short phrase); paraphrase.

## Output
Write `build/explanations/<CID>.json` (UTF-8, ensure_ascii off) as an object keyed by
`"<sectionIndex>|<num>"` where sectionIndex is the 0-based index of the section in `build/verified/<CID>.json`:

```json
{
  "0|1": {"text": "…", "source": "Skript: …, S. 12"},
  "1|3": {"text": "…", "source": "Internet: …", "conflict": true}
}
```
Every question in the catalog must have an entry. Validate with
`python3 -c "import json;d=json.load(open('build/explanations/<CID>.json'));print(len(d))"` and compare with the number of
questions. Report back in at most 5 lines: count, how many from script vs internet, any conflicts (list them).
