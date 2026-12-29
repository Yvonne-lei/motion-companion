export type DanceScoreSession = { weightedTotal: number; validSeconds: number; peak: number }

export const emptyDanceScoreSession = (): DanceScoreSession => ({ weightedTotal: 0, validSeconds: 0, peak: 0 })

export function addDanceScoreSample(session: DanceScoreSession, score: number, seconds: number): DanceScoreSession {
  // Long gaps represent missing frames or a suspended tab, not continuous recognition.
  if (!Number.isFinite(score) || !Number.isFinite(seconds) || seconds <= 0 || seconds > .5) return session
  const bounded = Math.min(100, Math.max(0, score))
  return { weightedTotal: session.weightedTotal + bounded * seconds, validSeconds: session.validSeconds + seconds, peak: Math.max(session.peak, bounded) }
}

export function danceSessionAverage(session: DanceScoreSession): number | null {
  return session.validSeconds >= 1 ? Math.round(session.weightedTotal / session.validSeconds) : null
}

export function danceGrade(score: number | null) {
  return score === null ? '—' : score > 95 ? 'SSS' : score >= 85 ? 'S' : score >= 70 ? 'A' : 'B'
}

export type DanceResult = { score: number | null; peak: number; validSeconds: number; watchedSeconds: number; duration: number }
