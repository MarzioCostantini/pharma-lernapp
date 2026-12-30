# Pharma-Lernapp – Stand

Live: https://pharma-lernapp.vercel.app · Repository: github.com/MarzioCostantini/pharma-lernapp (privat)

## Inhalte
- 33 Fragen-/Lösungs-Paare → **1122 Originalfragen** (946 Multiple Choice, 176 Zuordnungen), alle Seite für Seite gegen die Original-PDFs geprüft; Lösungen aus den Lösungsbögen.
- Kurze Erklärung zu jeder Frage (KI-erstellt, als zusätzliche Erklärung gekennzeichnet, Quelle: Skriptseite oder als „Fachwissen“ markiert).
- Handschriftliche Notizen (Goodnotes) zu Nervensystem (62 Fragen) und Herz und Kreislauf (57 von 63): `app/public/content/notes/` + `notes.json`, erscheinen erst nach dem Beantworten. Neu erzeugen: `tools/notes/build_notes.py` (Anleitung im Dateikopf).

## App (`app/`)
- Login mit Benutzername (Großbuchstaben) und Passwort; Lernstand in privatem Vercel-Blob-Speicher, auf allen Geräten gleich.
- Lernen: Weiterlernen (Spaced Repetition), Themen, Alle Fragen in Originalreihenfolge, Fehlertraining, Prüfungsmodus.
- Auswertung grün/rot, Erklärfenster, Originalbild und Lösungsbogen je Frage, Einführungstour nach Registrierung.
- Nur helles Design, optimiert für Handy, Tablet und PC.

## Lokal starten
```bash
cd ~/Documents/pharma-lernapp/app && npx vercel dev --listen 5174
```

## Inhalte neu erzeugen
```bash
cd ~/Documents/pharma-lernapp && python3 tools/extract/build_catalog.py
```
Geprüfte Kataloge: `build/verified/*.json` · Erklärungen: `build/explanations/*.json` · Korrekturen: `tools/extract/overrides.json`.
Änderungen an `main` werden automatisch auf Vercel veröffentlicht.
