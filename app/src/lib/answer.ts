import { db } from './db'
import { emptyProgress, schedule, type Grade } from './srs'
import { scheduleSync } from './sync'

export async function recordAnswer(qid: string, grade: Grade, given: string[], mode: string) {
  const now = Date.now()
  await db.transaction('rw', db.progress, db.answers, async () => {
    const cur = (await db.progress.get(qid)) ?? emptyProgress(qid)
    await db.progress.put(schedule(cur, grade, now))
    await db.answers.add({ qid, t: now, ok: grade === 'good', given, mode })
  })
  scheduleSync()
}

export async function hideForToday(qid: string) {
  const hiddenUntil = new Date().setHours(24, 0, 0, 0) // next local midnight
  await db.progress.put({ ...((await db.progress.get(qid)) ?? emptyProgress(qid)), hiddenUntil })
  scheduleSync()
}
