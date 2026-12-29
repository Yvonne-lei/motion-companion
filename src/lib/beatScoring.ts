export type BeatTarget = 'leftHand' | 'rightHand' | 'leftFoot' | 'rightFoot'
export type BeatJudgment = 'perfect' | 'great' | 'good' | 'miss'

export type BeatNote = {
  id: number
  target: BeatTarget
  hitTime: number
}

export type BeatHit = {
  note: BeatNote
  judgment: Exclude<BeatJudgment, 'miss'>
  offsetMs: number
}

export const BEAT_TRAVEL_SECONDS = 3
export const GOOD_WINDOW_MS = 360

export const JUDGMENT_POINTS: Record<BeatJudgment, number> = {
  perfect: 100,
  great: 82,
  good: 58,
  miss: 0,
}

export function judgeBeatOffset(offsetMs: number): BeatJudgment {
  const absoluteOffset = Math.abs(offsetMs)
  if (absoluteOffset <= 120) return 'perfect'
  if (absoluteOffset <= 230) return 'great'
  if (absoluteOffset <= GOOD_WINDOW_MS) return 'good'
  return 'miss'
}

export function createBeginnerBeatChart(
  durationSeconds: number,
  startTime = 3.75,
  stepInterval = 0.9375,
): BeatNote[] {
  const pattern: BeatTarget[] = [
    'leftFoot', 'rightHand', 'rightFoot', 'leftHand',
    'leftFoot', 'rightFoot', 'leftHand', 'rightHand',
  ]
  const notes: BeatNote[] = []

  for (
    let hitTime = startTime, index = 0;
    hitTime < durationSeconds - 0.5;
    hitTime += stepInterval, index += 1
  ) {
    notes.push({
      id: index,
      target: pattern[index % pattern.length],
      hitTime: Number(hitTime.toFixed(4)),
    })
  }

  return notes
}

export function createAlignedBeatChart(
  beatTimes: readonly number[],
  durationSeconds: number,
): BeatNote[] {
  const pattern: BeatTarget[] = [
    'leftFoot', 'rightFoot', 'leftHand', 'rightHand',
    'leftFoot', 'rightHand', 'rightFoot', 'leftHand',
  ]
  const usableBeats = beatTimes.filter(
    (time) => time >= 2.5 && time < durationSeconds - 0.5,
  )
  if (usableBeats.length < 8) return createBeginnerBeatChart(durationSeconds)

  // Aerobics movements usually complete over two musical beats. Keeping every
  // second detected beat gives the player enough time to perform a full action.
  return usableBeats
    .filter((_, index) => index % 2 === 0)
    .map((hitTime, index) => ({
      id: index,
      target: pattern[index % pattern.length],
      hitTime,
    }))
}

export function findBeatHit(
  notes: BeatNote[],
  judgedNoteIds: ReadonlySet<number>,
  target: BeatTarget,
  stepTime: number,
): BeatHit | null {
  let closest: BeatNote | null = null
  let closestOffsetMs = Number.POSITIVE_INFINITY

  for (const note of notes) {
    if (note.target !== target || judgedNoteIds.has(note.id)) continue
    const offsetMs = (stepTime - note.hitTime) * 1000
    if (Math.abs(offsetMs) < Math.abs(closestOffsetMs)) {
      closest = note
      closestOffsetMs = offsetMs
    }
  }

  if (!closest) return null
  const judgment = judgeBeatOffset(closestOffsetMs)
  if (judgment === 'miss') return null

  return {
    note: closest,
    judgment,
    offsetMs: Math.round(closestOffsetMs),
  }
}

export function calculateRhythmScore(totalPoints: number, judgedNotes: number) {
  if (judgedNotes <= 0) return 0
  return Math.round((totalPoints / (judgedNotes * 100)) * 100)
}
