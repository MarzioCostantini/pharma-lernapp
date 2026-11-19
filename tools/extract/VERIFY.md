# Verification instructions (one catalog = one question PDF + its solution PDF)

You are proof-reading machine-extracted exam questions against the ORIGINAL page images.
The single most important rule: the final text must be **exactly** what is printed in the PDF.

## Inputs (for catalog `<CID>`)
- Page images of the question PDF: `build/pages/<CID>-fragen-pNN.png` (200 dpi, NN = 01, 02, …)
- Page images of the solution PDF: `build/pages/<CID>-loesung-pNN.png`
- Draft questions (machine-extracted, may contain OCR errors, missing/merged options, wrong structure):
  `build/extracted/<CID>.json`
- Draft solution keys: `build/solutions/<CID>.json`

Read EVERY page image with the Read tool (all question pages and all solution pages). Use the drafts only
as a starting point; the page image is the truth.

## Rules
1. Copy wording character-for-character as printed: same spelling (including typos), punctuation, capitalisation,
   umlauts, ß, special characters (e.g. „ “ – ’ µ ß α β ², ₂, ³, ⁺, →). Do NOT correct, shorten, or reformulate.
   Sub/superscripts: write them with Unicode sub/superscript characters (H₂O, Ca²⁺, T₃).
2. Join line breaks inside a sentence with a single space. A word hyphenated only because of a line break
   ("Neben-" / "nierenrinde") is joined WITHOUT the hyphen only if it is clearly a line-break hyphen of a word
   that is otherwise not hyphenated; if in doubt keep the hyphen and add a note.
3. Keep the ORIGINAL question numbers. Numbering restarts per section (e.g. Übungsaufgaben 1–21, Zuordnungen 1–9),
   or runs on — copy whatever the PDF shows.
4. Keep the original order of answer options a) … e) and their letters.
5. IGNORE handwriting and hand-drawn marks (red circles, pen/pencil letters or ticks written next to items,
   underlines, highlighter). These are a student's notes, not part of the original. Never use them as solution.
   The solution comes ONLY from the Lösungsbogen.
6. Ignore the watermark "PHARMA AKADEMIE", page headers/footers ("Fortbildung zum/r Geprüften Pharmareferent*in",
   page numbers).
7. If something is not clearly legible (covered by handwriting, cut off, blurry), do NOT guess: write your best
   reading and add an entry to `unclear` describing exactly which word/part is uncertain.
8. Do not invent questions, options or solutions. If the solution for a question is missing in the Lösungsbogen,
   set `"solution": null` and add a note.

## Question types
- `mc`: question text, optional `stem` (a lead-in line printed between the "[Anzahl …]" line and the options,
  e.g. "Glucocorticoide …" or "Das BVL ..."), `hint` = the printed "[Anzahl der korrekten Antworten: k]"
  exactly as printed, `k` = that number, `options` a–e.
- `zuordnung` (matching, also ordering tasks like "In welcher Reihenfolge …" and figure tasks):
  `liste1` = the numbered items `{"n": 1, "text": "…"}`, `liste2` = the lettered items `{"l": "a", "text": "…"}`.
  If one of the lists exists only as labels inside a drawing/figure (e.g. positions 1–4 marked in a diagram),
  include its entries with the label only and `"text": ""`, and set `"figure": true`.
  If the task text says "Liste 1"/"Liste 2", the lists are as printed. For ordering tasks the numbered positions
  (1., 2., …) are `liste1` with `"text": ""` and the lettered items are `liste2`.
  Any extra printed lines (e.g. an instruction or a leading sentence after the question) go into `stem`.
- Solutions: MC → list of letters `["a","e"]`; Zuordnung → `["1d","2a","3b"]` exactly as in the Lösungsbogen
  (lower-case letters). Match solution sections to question sections by their headings
  (e.g. "…, Lösungen" ↔ "…, Übungsaufgaben"; "…, Lösungen zu den Zuordnungen" ↔ "…, Zuordnungen").

## Output
Write `build/verified/<CID>.json` (UTF-8, `ensure_ascii` off) with this exact shape:

```json
{
  "id": "<CID>",
  "sections": [
    {
      "name": "<section heading as printed, e.g. 'Anatomie und Physiologie, Übungsaufgaben'>",
      "questions": [
        {
          "num": 1,
          "type": "mc",
          "text": "…",
          "stem": null,
          "hint": "[Anzahl der korrekten Antworten: 2]",
          "k": 2,
          "options": [{"l": "a", "text": "…"}, {"l": "b", "text": "…"}],
          "solution": ["a", "e"],
          "pages": [1],
          "unclear": [],
          "notes": ""
        },
        {
          "num": 1,
          "type": "zuordnung",
          "text": "…",
          "stem": null,
          "liste1": [{"n": 1, "text": "…"}],
          "liste2": [{"l": "a", "text": "…"}],
          "figure": false,
          "solution": ["1d", "2a"],
          "pages": [6],
          "unclear": [],
          "notes": ""
        }
      ]
    }
  ],
  "catalogNotes": ["anything structural worth knowing, e.g. a question in the Lösungsbogen that does not exist in the question PDF"]
}
```
Then validate it: `python3 -c "import json;json.load(open('build/verified/<CID>.json'))"`.

Finish with a SHORT report (max 10 lines): number of sections/questions, how many draft errors you corrected
(roughly, by kind), and every `unclear` item and solution problem. Do not paste the JSON.
