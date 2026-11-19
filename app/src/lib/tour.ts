import { driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'

const PENDING = 'lern-tour-pending'

/** The visible element with data-tour=<id> (mobile and desktop navigation both carry the id). */
const pick = (id: string) => () =>
  ([...document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)].find((el) => el.offsetParent !== null) ??
    document.body) as Element

const steps: DriveStep[] = [
  { popover: { title: 'Willkommen bei Pharma Lernen', description: 'Hier trainierst du alle Originalfragen für deine Prüfung zur/zum Geprüften Pharmareferent*in. Die kurze Tour zeigt dir, wo du was findest.' } },
  { element: pick('weiterlernen'), popover: { title: 'Weiterlernen', description: 'Dein wichtigster Knopf: Die App wählt automatisch die Fragen, die du noch nicht sicher kannst. Was du gut beherrschst, kommt seltener.' } },
  { element: pick('fortschritt'), popover: { title: 'Dein Fortschritt', description: 'Eine Frage gilt als „sicher“, wenn du sie dreimal hintereinander richtig beantwortet hast.' } },
  { element: pick('fehlertraining'), popover: { title: 'Fehlertraining', description: 'Hier wiederholst du nur die Fragen, die du zuletzt falsch beantwortet hast.' } },
  { element: pick('themen'), popover: { title: 'Themen', description: 'Lerne gezielt ein Thema – z. B. Hormone oder Sinnesorgane. Dort kannst du auch alle Fragen in Originalreihenfolge durchgehen.' } },
  { element: pick('nav-pruefung'), popover: { title: 'Prüfungsmodus', description: 'Zufällige Fragen aus einem oder mehreren Themen. Die Auswertung siehst du erst am Ende – wie in der echten Prüfung.' } },
  { element: pick('nav-pruefliste'), popover: { title: 'Prüfliste', description: 'Einige wenige Fragen konnten nicht 100 % sicher aus den PDFs übernommen werden. Hier vergleichst du sie mit dem Original und gibst sie frei.' } },
  { element: pick('user'), popover: { title: 'Dein Profil', description: 'Oben siehst du, wer angemeldet ist. Der grüne Punkt heißt: alles in der Cloud gespeichert – auf Handy und PC hast du denselben Lernstand.' } },
  { popover: { title: 'So beantwortest du Fragen', description: 'Wähle so viele Antworten, wie in der Frage angegeben sind, und tippe auf „Antwort prüfen“. Grün = richtig, Rot = falsch. Danach erklärt dir ein Fenster kurz, warum. Viel Erfolg!' } },
]

export function startTour() {
  const d = driver({
    steps,
    showProgress: true,
    progressText: '{{current}} von {{total}}',
    nextBtnText: 'Weiter',
    prevBtnText: 'Zurück',
    doneBtnText: 'Los geht’s',
    allowClose: true,
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 14,
    popoverClass: 'lern-tour',
    smoothScroll: true,
  })
  d.drive()
}

/** Start the tour once after a new registration. */
export function maybeStartTour() {
  let pending = false
  try { pending = localStorage.getItem(PENDING) === '1'; localStorage.removeItem(PENDING) } catch { /* ignore */ }
  if (pending) setTimeout(startTour, 400)
}
