import { useEffect, useRef, type RefObject } from 'react'
import {
  BEAT_TRAVEL_SECONDS,
  type BeatJudgment,
  type BeatNote,
  type BeatTarget,
} from '../lib/beatScoring'

type BeatLaneProps = {
  notes: BeatNote[]
  videoRef: RefObject<HTMLVideoElement | null>
  results: Readonly<Record<number, BeatJudgment>>
  latestJudgment: BeatJudgment | null
  latestTarget: BeatTarget | null
  combo: number
  active: boolean
}

const TARGETS: BeatTarget[] = [
  'leftHand',
  'leftFoot',
  'rightFoot',
  'rightHand',
]

const TARGET_LABELS: Record<BeatTarget, string> = {
  leftHand: '左手',
  rightHand: '右手',
  leftFoot: '左脚',
  rightFoot: '右脚',
}

const JUDGMENT_LABELS: Record<BeatJudgment, string> = {
  perfect: 'PERFECT',
  great: 'GREAT',
  good: 'GOOD',
  miss: 'MISS',
}

function BeatCircle() {
  return (
    <span className="beat-circle" aria-hidden="true">
      <i />
    </span>
  )
}

export function BeatLane({
  notes,
  videoRef,
  results,
  latestJudgment,
  latestTarget,
  combo,
  active,
}: BeatLaneProps) {
  const laneRefs = useRef<Partial<Record<BeatTarget, HTMLDivElement>>>({})
  const noteRefs = useRef(new Map<number, HTMLElement>())

  useEffect(() => {
    let animationFrame = 0

    const updateNotes = () => {
      const currentTime = videoRef.current?.currentTime ?? 0

      for (const note of notes) {
        const element = noteRefs.current.get(note.id)
        const lane = laneRefs.current[note.target]
        if (!element || !lane) continue

        const remaining = note.hitTime - currentTime
        const visible = remaining <= BEAT_TRAVEL_SECONDS && remaining >= -0.45
        if (!visible) {
          element.style.opacity = '0'
          element.style.visibility = 'hidden'
          continue
        }

        const progress = Math.min(
          1.08,
          Math.max(0, (BEAT_TRAVEL_SECONDS - remaining) / BEAT_TRAVEL_SECONDS),
        )
        const y = lane.clientHeight * (0.04 + progress * 0.74)
        element.style.opacity = '1'
        element.style.visibility = 'visible'
        element.style.transform = `translate3d(-50%, ${y}px, 0)`
      }

      if (active) animationFrame = requestAnimationFrame(updateNotes)
    }

    updateNotes()
    return () => cancelAnimationFrame(animationFrame)
  }, [active, notes, results, videoRef])

  return (
    <div className={`beat-game ${active ? 'is-active' : 'is-idle'}`} aria-label="手脚节拍轨道">
      <div className="beat-game-heading">
        <span>HAND &amp; STEP BEAT</span>
        <strong>{combo > 1 ? `${combo} COMBO` : '跟随判定点'}</strong>
      </div>

      {latestJudgment && (
        <div className={`beat-judgment judgment-${latestJudgment}`} aria-live="polite">
          {latestTarget && latestJudgment !== 'miss' && (
            <small>
              {TARGET_LABELS[latestTarget]}
              {latestTarget.endsWith('Hand') ? '动作完成' : '踩点完成'}
            </small>
          )}
          <strong>{JUDGMENT_LABELS[latestJudgment]}</strong>
        </div>
      )}

      <div className="beat-lanes">
        {TARGETS.map((target) => (
          <div
            className={`beat-lane target-${target}`}
            key={target}
            ref={(element) => {
              if (element) laneRefs.current[target] = element
            }}
          >
            <span className="beat-lane-label">{TARGET_LABELS[target]}</span>
            {notes
              .filter((note) => note.target === target && !results[note.id])
              .map((note) => (
                <div
                  className="falling-beat"
                  key={note.id}
                  ref={(element) => {
                    if (element) noteRefs.current.set(note.id, element)
                    else noteRefs.current.delete(note.id)
                  }}
                >
                  <BeatCircle />
                </div>
              ))}
            <div
              className={`beat-receptor ${
                latestTarget === target && latestJudgment !== 'miss' ? 'is-hit' : ''
              }`}
            >
              <BeatCircle />
              <span className="beat-hit-ripple ripple-one" />
              <span className="beat-hit-ripple ripple-two" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
