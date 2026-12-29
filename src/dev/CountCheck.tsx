import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useFitnessCoach } from '../hooks/useFitnessCoach'
import { usePoseLandmarker } from '../hooks/usePoseLandmarker'
import type { PoseLandmark } from '../lib/poseMath'

if (!import.meta.env.DEV) throw new Error('Local integration check only')
function frame(peak: boolean, upper = false): PoseLandmark[] {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .2, z: 0, visibility: .99, presence: .99 }))
  for (const side of [0, 1]) {
    const x = .4 + side * .2, hip = .43 + side * .14
    points[11 + side] = { ...points[11 + side], x, y: peak && !upper ? .4 : .3 }
    points[13 + side] = { ...points[13 + side], x: peak && upper ? x + (side ? .05 : -.05) : x, y: peak && upper ? .18 : .43 }
    points[15 + side] = { ...points[15 + side], x: peak && upper ? x + (side ? .1 : -.1) : x, y: peak && upper ? .06 : .56 }
    points[23 + side] = { ...points[23 + side], x: hip, y: peak && !upper ? .66 : .55 }
    points[25 + side] = { ...points[25 + side], x: hip, y: peak && !upper ? .78 : .73 }
    points[27 + side] = { ...points[27 + side], x: hip, y: .91 }
  }
  return upper ? points.map((p, id) => id >= 23 ? { ...p, visibility: .01, y: 1.2 } : p) : points
}
export function Counter({ upper, period }: { upper: boolean; period: number }) {
  const [landmarks, setLandmarks] = useState(() => frame(false, upper))
  const [done, setDone] = useState(false)
  const coach = useFitnessCoach({ mode: upper ? 'arm-raise' : 'squat', landmarks, active: true, poseReady: true, aspect: 1 })
  useEffect(() => {
    const started = performance.now()
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started
      const phase = Math.floor(elapsed / 600)
      setLandmarks(frame(phase % 3 === 1 && phase < 9, upper))
      if (elapsed > 5600) { clearInterval(timer); setDone(true) }
    }, period)
    return () => clearInterval(timer)
  }, [period, upper])
  return <p>{upper ? 'upper-body-only' : 'front-squat'} / interval {period}ms: {coach.reps} / 3 {done ? coach.reps === 3 ? 'PASS' : 'FAIL' : 'RUNNING'} ({coach.feedback})</p>
}
export function Pipeline() {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const pose = usePoseLandmarker(video, canvas, 'active')
  return <section><h2>Actual worker and video inference (reference video, not a rep accuracy test)</h2><p>Model: {pose.poseStatus}; detected: {pose.keypointCount}; fps: {pose.fps}; self-test: {String(pose.selfTestPassed)}; error: {pose.error ?? 'none'}</p><video ref={video} autoPlay playsInline muted loop src="/media/aerobics-follow-v2.mp4" width="300"/><canvas ref={canvas} style={{width:300}}/></section>
}
createRoot(document.getElementById('root')!).render(<StrictMode><h1>Local integration checks</h1><p>Deterministic synthetic landmarks test the real React counter hook, not human recognition accuracy.</p>{[4, 50, 160].flatMap(period => [false,true].map(upper=><Counter key={`${period}-${upper}`} period={period} upper={upper}/>))}<Pipeline/></StrictMode>)
