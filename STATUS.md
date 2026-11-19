# Pharma-Lernapp – Stand

## Fertig
- **Inhalte:** 33 Fragen-/Lösungs-Paare aus dem bereinigten Drive-Ordner (+ Gesundheitsökonomie V3) → **1122 Originalfragen** (946 Multiple Choice, 176 Zuordnungen), alle Seite für Seite gegen die Original-PDFs geprüft. 1113 sofort lernbar, 9 in der Prüfliste.
- **App** (`app/`): Dashboard, Themenordner → Unterthemen, Intelligentes Lernen (Spaced Repetition), Alle Fragen (Originalreihenfolge), Fehlertraining, Prüfungsmodus, Zuordnungen per Tippen oder Drag-and-drop, Originalbild jeder Frage, Lösungsbogen-Ansicht, Prüfliste, PDF-Import, Export/Import des Lernstands, Dunkelmodus, Handy/Tablet/Desktop.
- **Speicherung:** IndexedDB im Browser (dauerhaft), Export/Import-Datei zum Übertragen zwischen Geräten.

## Starten (lokal)
```bash
cd ~/Documents/pharma-lernapp/app && npm run dev
```

## Inhalte neu erzeugen (nach Korrekturen)
```bash
cd ~/Documents/pharma-lernapp && python3 tools/extract/build_catalog.py
```
Geprüfte Kataloge: `build/verified/*.json` · Korrekturen/Hinweise: `tools/extract/overrides.json` · Prüfbericht: `build/review-report.md`

## Offen
- Online-Veröffentlichung (Vercel oder GitHub Pages) – braucht dein Konto.
- Import-Funktion ist gebaut, aber noch nicht mit einer echten PDF im Browser durchgetestet.
