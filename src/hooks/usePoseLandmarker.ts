import { type RefObject, useEffect, useRef, useState } from 'react'
import type { CameraStatus } from './useCamera'
import {
  POSE_CONNECTIONS,
  analyzePose,
  smoothLandmarks,
  type JointAngles,
  type PoseAnalysis,
  type PoseGuidance,
  type PoseLandmark,
} from '../lib/poseMath'

export type PoseStatus =
  | 'loading'
  | 'ready'
  | 'detecting'
  | 'partial'
  | 'found'
  | 'error'

type PoseWorkerMessage =
  | { type: 'READY'; delegate: 'GPU' | 'CPU'; selfTestLandmarks: number }
  | { type: 'RESULT'; landmarks: PoseLandmark[]; inferenceMs: number }
  | { type: 'ERROR'; message: string }

export type VideoCrop = {
  x: number
  y: number
  width: number
  height: number
}

const EMPTY_ANGLES: JointAngles = {
  leftElbow: 0,
  rightElbow: 0,
  leftShoulder: 0,
  rightShoulder: 0,
  leftHip: 0,
  rightHip: 0,
  leftKnee: 0,
  rightKnee: 0,
  torsoLean: 0,
}

const EMPTY_ANALYSIS: PoseAnalysis = {
  angles: EMPTY_ANGLES,
  guidance: 'no-pose',
  averageVisibility: 0,
  isFullBodyVisible: false,
  bodyCenter: { x: 0.5, y: 0.5 },
  bodyScale: 1,
}

function clearCanvas(canvas: HTMLCanvasElement | null) {
  const context = canvas?.getContext('2d')
  if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height)
}

function drawPose(
  canvas: HTMLCanvasElement,
  landmarks: PoseLandmark[],
  crop?: VideoCrop,
) {
  const context = canvas.getContext('2d')
  if (!context) return

  context.clearRect(0, 0, canvas.width, canvas.height)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.lineWidth = 4
  context.strokeStyle = '#59e1ac'

  for (const [startIndex, endIndex] of POSE_CONNECTIONS) {
    const start = landmarks[startIndex]
    const end = landmarks[endIndex]
    if (
      !start ||
      !end ||
      (start.visibility ?? 1) < 0.38 ||
      (end.visibility ?? 1) < 0.38
    ) {
      continue
    }

    context.beginPath()
    const startX = (crop ? crop.x + start.x * crop.width : start.x) * canvas.width
    const startY = (crop ? crop.y + start.y * crop.height : start.y) * canvas.height
    const endX = (crop ? crop.x + end.x * crop.width : end.x) * canvas.width
    const endY = (crop ? crop.y + end.y * crop.height : end.y) * canvas.height
    context.moveTo(startX, startY)
    context.lineTo(endX, endY)
    context.stroke()
  }

  for (const landmark of landmarks) {
    if ((landmark.visibility ?? 1) < 0.38) continue
    const x = (crop ? crop.x + landmark.x * crop.width : landmark.x) * canvas.width
    const y = (crop ? crop.y + landmark.y * crop.height : landmark.y) * canvas.height

    context.beginPath()
    context.arc(x, y, 4.5, 0, Math.PI * 2)
    context.fillStyle = '#176846'
    context.fill()
    context.lineWidth = 2
    context.strokeStyle = '#ffffff'
    context.stroke()
  }
}

export function usePoseLandmarker(
  videoRef: RefObject<HTMLVideoElement | null>,
  canvasRef: RefObject<HTMLCanvasElement | null>,
  cameraStatus: CameraStatus,
  crop?: VideoCrop,
) {
  const workerRef = useRef<Worker | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const previousLandmarksRef = useRef<PoseLandmark[] | null>(null)
  const inFlightRef = useRef(false)
  const lastVideoTimeRef = useRef(-1)
  const lastFrameSentAtRef = useRef(0)
  const lastUiUpdateAtRef = useRef(0)
  const frameAspectRef = useRef(1)
  const fpsWindowRef = useRef({ startedAt: 0, frames: 0 })
  const [modelReady, setModelReady] = useState(false)
  const [poseStatus, setPoseStatus] = useState<PoseStatus>('loading')
  const [analysis, setAnalysis] = useState<PoseAnalysis>(EMPTY_ANALYSIS)
  const [landmarks, setLandmarks] = useState<PoseLandmark[]>([])
  const [fps, setFps] = useState(0)
  const [keypointCount, setKeypointCount] = useState(0)
  const [inferenceMs, setInferenceMs] = useState(0)
  const [delegate, setDelegate] = useState<'GPU' | 'CPU' | null>(null)
  const [selfTestPassed, setSelfTestPassed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/poseLandmarker.worker.ts', import.meta.url),
      { type: 'module' },
    )
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent<PoseWorkerMessage>) => {
      const message = event.data

      if (message.type === 'READY') {
        setDelegate(message.delegate)
        setSelfTestPassed(message.selfTestLandmarks === 33)
        setModelReady(true)
        setPoseStatus('ready')
        setError(null)
        return
      }

      if (message.type === 'ERROR') {
        inFlightRef.current = false
        setModelReady(false)
        setPoseStatus('error')
        setError(`人体识别模型异常：${message.message}`)
        return
      }

      inFlightRef.current = false
      fpsWindowRef.current.frames += 1

      const canvas = canvasRef.current
      const landmarks = message.landmarks
      const now = performance.now()

      if (!canvas || landmarks.length !== 33) {
        previousLandmarksRef.current = null
        clearCanvas(canvas)
        if (now - lastUiUpdateAtRef.current >= 160) {
          setKeypointCount(0)
        setLandmarks([])
          setAnalysis(EMPTY_ANALYSIS)
          setPoseStatus('detecting')
          setInferenceMs(Math.round(message.inferenceMs))
          lastUiUpdateAtRef.current = now
        }
      } else {
        const smoothed = smoothLandmarks(
          landmarks,
          previousLandmarksRef.current,
        )
        previousLandmarksRef.current = smoothed
        setLandmarks(smoothed)
        drawPose(canvas, smoothed, crop)

        if (now - lastUiUpdateAtRef.current >= 160) {
          const nextAnalysis = analyzePose(smoothed, frameAspectRef.current)
          setAnalysis(nextAnalysis)
          setKeypointCount(smoothed.length)
          setInferenceMs(Math.round(message.inferenceMs))
          setPoseStatus(nextAnalysis.guidance === 'ready' ? 'found' : 'partial')
          lastUiUpdateAtRef.current = now
        }
      }

      const elapsed = now - fpsWindowRef.current.startedAt
      if (elapsed >= 750) {
        setFps(Math.round((fpsWindowRef.current.frames * 1000) / elapsed))
        fpsWindowRef.current = { startedAt: now, frames: 0 }
      }
    }

    worker.onerror = (event) => {
      setModelReady(false)
      setPoseStatus('error')
      setError(`人体识别线程异常：${event.message}`)
    }

    worker.postMessage({ type: 'INITIALIZE' })

    return () => {
      worker.postMessage({ type: 'CLOSE' })
      worker.terminate()
      workerRef.current = null
    }
  }, [canvasRef, crop])

  useEffect(() => {
    if (cameraStatus !== 'active' || !modelReady || !workerRef.current) {
      if (cameraStatus === 'idle' || cameraStatus === 'error') {
        clearCanvas(canvasRef.current)
        previousLandmarksRef.current = null
        const resetFrame = requestAnimationFrame(() => {
          setAnalysis(EMPTY_ANALYSIS)
          setLandmarks([])
          setKeypointCount(0)
          setFps(0)
          setInferenceMs(0)
          setPoseStatus((current) =>
            current === 'loading' || current === 'error' ? current : 'ready',
          )
        })
        return () => cancelAnimationFrame(resetFrame)
      }
      return
    }

    lastVideoTimeRef.current = -1
    lastFrameSentAtRef.current = 0
    fpsWindowRef.current = { startedAt: performance.now(), frames: 0 }

    const sendFrame = () => {
      const video = videoRef.current
      const canvas = canvasRef.current
      const worker = workerRef.current
      const now = performance.now()

      if (cameraStatus !== 'active') return
      if (!video || !canvas || !worker) {
        // Internal navigation temporarily removes video/canvas. Keep the
        // sampling loop alive so detection resumes when training remounts.
        animationFrameRef.current = requestAnimationFrame(sendFrame)
        return
      }

      const hasNewFrame = video.currentTime !== lastVideoTimeRef.current
      const mayRunInference = now - lastFrameSentAtRef.current >= 33

      if (
        video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
        hasNewFrame &&
        mayRunInference &&
        !inFlightRef.current
      ) {
        lastVideoTimeRef.current = video.currentTime
        lastFrameSentAtRef.current = now

        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }

        inFlightRef.current = true
        const sourceX = crop ? Math.round(video.videoWidth * crop.x) : 0
        const sourceY = crop ? Math.round(video.videoHeight * crop.y) : 0
        const sourceWidth = crop
          ? Math.round(video.videoWidth * crop.width)
          : video.videoWidth
        const sourceHeight = crop
          ? Math.round(video.videoHeight * crop.height)
          : video.videoHeight
        frameAspectRef.current = sourceWidth / sourceHeight

        void createImageBitmap(
          video,
          sourceX,
          sourceY,
          sourceWidth,
          sourceHeight,
        )
          .then((bitmap) => {
            worker.postMessage(
              { type: 'DETECT', bitmap, timestamp: now },
              [bitmap],
            )
          })
          .catch((frameError) => {
            inFlightRef.current = false
            setError(
              frameError instanceof Error
                ? `无法读取摄像头画面：${frameError.message}`
                : '无法读取摄像头画面。',
            )
          })
      }

      animationFrameRef.current = requestAnimationFrame(sendFrame)
    }

    setError(null)
    animationFrameRef.current = requestAnimationFrame(sendFrame)

    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current)
        animationFrameRef.current = null
      }
      inFlightRef.current = false
    }
  }, [
    cameraStatus,
    canvasRef,
    crop,
    crop?.height,
    crop?.width,
    crop?.x,
    crop?.y,
    modelReady,
    videoRef,
  ])

  return {
    poseStatus,
    guidance: analysis.guidance as PoseGuidance,
    angles: analysis.angles,
    landmarks,
    fps,
    keypointCount,
    visibility: analysis.averageVisibility,
    inferenceMs,
    delegate,
    selfTestPassed,
    error,
  }
}
