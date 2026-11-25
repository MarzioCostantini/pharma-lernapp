# Recon: StudySmarter (Web) → Pharma Lernen

Slice: look + navigation only (the learning logic is our own). Sources: Marzio's own account in Chrome, 25.11.2026,
only looked at (no code, no network logs). Screenshots: `replica/screens/` (local, not in git).

| ID | Screen (StudySmarter) | Our counterpart |
|---|---|---|
| S01 | Start: sidebar, streak/level chips, greeting, task cards per learning set, week calendar | `pages/Dashboard.tsx` |
| S02 | Profile: progress cards (streak, XP, learning time) | `pages/SettingsPage.tsx` (profile) |
| S03 | Library: card grid with colored top edge, "Letzte 7 Tage" / older | `pages/LibraryPage.tsx` (Themen) |
| S04 | Learning set → Fortschritt: "Gelernt x %", "Zu wiederholen", "Als Nächstes" | `pages/TopicPage.tsx` (tabs) |
| S05 | Learning view (light): row of squares, A–E cards, green/red | `pages/SessionPage.tsx`, `components/QuestionView.tsx` |

Not taken over (skip): mascot/illustrations, logo, XP/level system, AI chat ("Frag mich…"), Entdecken/Spiele/Jobs, texts.
Measured: Outfit 36/600 headings, Source Sans 3 15px body text, accent #2970FF (ours: #2264F5 for AA contrast), radius 12 px, 1 px borders.
