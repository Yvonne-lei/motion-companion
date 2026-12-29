import {
  Activity, Camera, CameraOff, CircleStop, Gauge, Pause, Play, RefreshCw,
  Library, RotateCcw, Trophy, Video, Flag,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { DanceResultDialog } from '../components/DanceResultDialog'
import { addDanceScoreSample, danceGrade, danceSessionAverage, emptyDanceScoreSession, type DanceResult } from '../lib/danceSessionScoring'
import { useCamera } from '../hooks/useCamera'
import { useDraggableFollowVideo } from '../hooks/useDraggableFollowVideo'
import { usePoseLandmarker, type VideoCrop } from '../hooks/usePoseLandmarker'
import { calculatePoseMotion, danceMatch, type DancePoseSample } from '../lib/poseScoring'
import { analyzePose, type JointAngles } from '../lib/poseMath'

const DEFAULT_REFERENCE_VIDEO_URL = '/media/aerobics-follow-v2.mp4'
const REFERENCE_DURATION_SECONDS = 125

type DanceExperiencePageProps = {
  referenceVideoUrl?: string
  referenceMusicUrl?: string | null
  trackTitle?: string
}

gsap.registerPlugin(useGSAP)
const REFERENCE_PERSON_CROP: VideoCrop = {
  x: 0.3,
  y: 0,
  width: 0.4,
  height: 0.6,
}

function formatTime(seconds: number) {
  const rounded = Math.round(seconds)
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}

export function DanceExperiencePage({
  referenceVideoUrl = DEFAULT_REFERENCE_VIDEO_URL,
  referenceMusicUrl = null,
  trackTitle = '大众健美操一级',
}: DanceExperiencePageProps) {
  const motionDemoRef = useRef<HTMLElement>(null)
  const {
    videoRef,
    status: cameraStatus,
    error: cameraError,
    startCamera,
    stopCamera,
  } = useCamera()
  const cameraCanvasRef = useRef<HTMLCanvasElement>(null)
  const referenceVideoRef = useRef<HTMLVideoElement>(null)
  const referenceMusicRef = useRef<HTMLAudioElement>(null)
  const referenceCanvasRef = useRef<HTMLCanvasElement>(null)
  const cameraPose = usePoseLandmarker(videoRef, cameraCanvasRef, cameraStatus)
  const isCameraOn = cameraStatus === 'active' || cameraStatus === 'paused'
  const isCameraLoading = cameraStatus === 'requesting'
  const [isPlaying, setIsPlaying] = useState(false)
  const [phoneReferenceExpanded, setPhoneReferenceExpanded] = useState(false)
  const { windowRef: followWindowRef, style: followWindowStyle, handleProps: followDragHandleProps } = useDraggableFollowVideo()
  const [scoringEnabled, setScoringEnabled] = useState(true)
  const [poseScore, setPoseScore] = useState(0)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(REFERENCE_DURATION_SECONDS)
  const [result, setResult] = useState<DanceResult | null>(null)
  const [showResults, setShowResults] = useState(false)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [isUserMoving, setIsUserMoving] = useState(true)
  const pausedAtRef = useRef(0)
  const previousCameraAnglesRef = useRef<JointAngles | null>(null)
  const lastUserMotionAtRef = useRef(0)
  const referenceHistoryRef = useRef<Array<DancePoseSample & { time: number }>>([])
  const cameraHistoryRef = useRef<Array<DancePoseSample & { time: number }>>([])
  const lastCameraSampleRef = useRef<unknown>(null)
  const scoreSessionRef = useRef(emptyDanceScoreSession())
  const lastScoreSampleAtRef = useRef(0)
  const referenceStatus = isPlaying ? 'active' : 'paused'
  const referencePose = usePoseLandmarker(
    referenceVideoRef,
    referenceCanvasRef,
    referenceStatus,
    referenceVideoUrl === DEFAULT_REFERENCE_VIDEO_URL ? REFERENCE_PERSON_CROP : undefined,
  )
  const score = poseScore

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const lenis = new Lenis({
      duration: 1.05,
      smoothWheel: true,
      touchMultiplier: 1.1,
    })
    const updateLenis = (time: number) => lenis.raf(time * 1000)

    gsap.ticker.add(updateLenis)
    gsap.ticker.lagSmoothing(0)

    return () => {
      gsap.ticker.remove(updateLenis)
      gsap.ticker.lagSmoothing(500, 33)
      lenis.destroy()
    }
  }, [])

  useGSAP(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } })
    timeline
      .from('.motion-header', { y: -18, opacity: 0, duration: 0.5 })
      .from('.camera-feed', { x: -28, opacity: 0, duration: 0.65 }, '-=0.25')
      .from('.follow-video-mini', { x: 28, opacity: 0, duration: 0.65 }, '<')
      .fromTo(
        '.motion-console > *',
        { y: 22, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, clearProps: 'opacity,transform' },
        '-=0.28',
      )
  }, { scope: motionDemoRef })

  useGSAP(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    gsap.fromTo(
      '.play-control.is-active, .score-toggle:has(input:checked)',
      { scale: 0.97 },
      { scale: 1, duration: 0.48, ease: 'back.out(2.5)', clearProps: 'scale' },
    )
  }, {
    scope: motionDemoRef,
    dependencies: [isCameraOn, isPlaying, scoringEnabled],
  })

  const referenceAspect = useCallback(() => {
    const video = referenceVideoRef.current
    const aspect = video?.videoHeight ? video.videoWidth / video.videoHeight : 1
    return referenceVideoUrl === DEFAULT_REFERENCE_VIDEO_URL ? aspect * REFERENCE_PERSON_CROP.width / REFERENCE_PERSON_CROP.height : aspect
  }, [referenceVideoUrl])

  useEffect(() => {
    if (!isPlaying || referencePose.keypointCount !== 33) return
    const now = performance.now()
    referenceHistoryRef.current.push({
      time: now,
      angles: analyzePose(referencePose.landmarks, referenceAspect()).angles,
      aspect: referenceAspect(),
      landmarks: referencePose.landmarks,
    })
    referenceHistoryRef.current = referenceHistoryRef.current.filter(
      (sample) => now - sample.time <= 650,
    )
  }, [isPlaying, referencePose.keypointCount, referencePose.landmarks, referenceAspect])

  useEffect(() => {
    let nextScore: number | null = null
    let moving = true
    if (
      scoringEnabled &&
      isPlaying &&
      isCameraOn &&
      cameraPose.keypointCount === 33 &&
      referencePose.keypointCount === 33
    ) {
      // Score once per camera inference, not again for each reference update.
      if (lastCameraSampleRef.current === cameraPose.landmarks) return
      lastCameraSampleRef.current = cameraPose.landmarks
      const now = performance.now()
      const video = videoRef.current
      const aspect = video?.videoHeight ? video.videoWidth / video.videoHeight : 1
      const current = { time: now, angles: analyzePose(cameraPose.landmarks, aspect).angles, landmarks: cameraPose.landmarks, aspect }
      const previousAngles = previousCameraAnglesRef.current
      if (!previousAngles || calculatePoseMotion(current.angles, previousAngles) >= 2) {
        lastUserMotionAtRef.current = now
        previousCameraAnglesRef.current = { ...current.angles }
      }
      moving = now - lastUserMotionAtRef.current < 1200
      cameraHistoryRef.current.push(current)
      cameraHistoryRef.current = cameraHistoryRef.current.filter(sample => now - sample.time <= 650)
      // Fixed 120ms reaction allowance; never cherry-pick the highest-scoring
      // pose from the past. Compare a 300ms movement segment as well.
      const nearest = (history: Array<DancePoseSample & { time: number }>, time: number) =>
        history.reduce<(DancePoseSample & { time: number }) | undefined>((best, sample) =>
          !best || Math.abs(sample.time - time) < Math.abs(best.time - time) ? sample : best, undefined)
      const target = nearest(referenceHistoryRef.current, now - 120)
      const previousUser = nearest(cameraHistoryRef.current, now - 300)
      const previousReference = target && nearest(referenceHistoryRef.current, target.time - 300)
      if (target && now - target.time < 300 && previousUser && previousReference
        && now - previousUser.time >= 200 && target.time - previousReference.time >= 200) {
        nextScore = danceMatch(current, target, previousUser, previousReference)
      }

    } else {
      previousCameraAnglesRef.current = null
      lastUserMotionAtRef.current = 0
      lastCameraSampleRef.current = null
      cameraHistoryRef.current = []
      referenceHistoryRef.current = []
    }

    const sampledAt = performance.now()
    const interval = lastScoreSampleAtRef.current ? (sampledAt - lastScoreSampleAtRef.current) / 1000 : 0
    {
      if (nextScore !== null) {
        scoreSessionRef.current = addDanceScoreSample(scoreSessionRef.current, nextScore, interval)
        lastScoreSampleAtRef.current = sampledAt
      } else {
        lastScoreSampleAtRef.current = 0
      }
      // oxlint-disable-next-line react/set-state-in-effect
      setIsUserMoving(moving)
      // oxlint-disable-next-line react/set-state-in-effect
      setPoseScore((current) => {
        if (!scoringEnabled || !isCameraOn) return 0
        if (!isPlaying) return current
        if (nextScore === null) return 0
        return Math.round(current * 0.48 + nextScore * 0.52)
      })
    }
  }, [
    cameraPose.angles,
    cameraPose.poseStatus,
    cameraPose.keypointCount,
    cameraPose.landmarks,
    isCameraOn,
    isPlaying,
    referencePose.angles,
    referencePose.keypointCount,
    referencePose.landmarks,
    scoringEnabled,
    videoRef,
  ])

  useEffect(() => {
    if (countdown === null) return
    const timer = window.setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1)
        return
      }
      setCountdown(null)
      const video = referenceVideoRef.current
      if (video) {
        video.currentTime = pausedAtRef.current
        void video.play()
      }
      const music = referenceMusicRef.current
      if (music) {
        music.currentTime = pausedAtRef.current
        void music.play()
      }
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown])

  const grade = scoringEnabled ? danceGrade(score) : '—'
  const elapsedSeconds = (progress / 100) * duration
  const elapsedTime = formatTime(elapsedSeconds)
  const durationTime = formatTime(duration)

  const resetDemo = () => {
    const video = referenceVideoRef.current
    const music = referenceMusicRef.current
    if (video) {
      video.pause()
      video.currentTime = 0
    }
    if (music) {
      music.pause()
      music.currentTime = 0
    }
    pausedAtRef.current = 0
    setPoseScore(0)
    setProgress(0)
    setIsPlaying(false)
    setCountdown(null)
    setShowResults(false)
    setResult(null)
    scoreSessionRef.current = emptyDanceScoreSession()
    lastScoreSampleAtRef.current = 0
    referenceHistoryRef.current = []
    cameraHistoryRef.current = []
    lastCameraSampleRef.current = null
    previousCameraAnglesRef.current = null
    lastUserMotionAtRef.current = 0
    setIsUserMoving(true)
    setScoringEnabled(true)
  }
  const togglePlayback = () => {
    const video = referenceVideoRef.current
    const music = referenceMusicRef.current
    if (!video) return
    if (countdown !== null) {
      setCountdown(null)
    } else if (video.paused) {
      setShowResults(false)
      if (video.ended || video.currentTime >= video.duration - 0.2) {
        video.currentTime = 0
        if (music) music.currentTime = 0
        pausedAtRef.current = 0
        scoreSessionRef.current = emptyDanceScoreSession()
        lastScoreSampleAtRef.current = 0
        referenceHistoryRef.current = []
        previousCameraAnglesRef.current = null
        setPoseScore(0)
        setProgress(0)
      } else {
        pausedAtRef.current = video.currentTime
      }
      setCountdown(3)
    } else {
      pausedAtRef.current = video.currentTime
      video.pause()
      music?.pause()
      setIsPlaying(false)
    }
  }
  const scoringStatus = !scoringEnabled
    ? '评分已关闭'
    : !isCameraOn
      ? '请先打开摄像头'
      : cameraPose.keypointCount !== 33
        ? '请让当前动作的关节进入画面'
        : referencePose.keypointCount !== 33
          ? '正在识别示范者'
          : isPlaying
            ? isUserMoving ? '正在对比动作' : '检测到静止，请开始动作'
            : '播放视频后开始评分'

  const finishDance = () => {
    const video = referenceVideoRef.current
    const watchedSeconds = video?.currentTime ?? 0
    pausedAtRef.current = watchedSeconds
    const session = scoreSessionRef.current
    setResult({ score: danceSessionAverage(session), peak: session.peak, validSeconds: session.validSeconds, watchedSeconds, duration: video?.duration && Number.isFinite(video.duration) ? video.duration : duration })
    video?.pause()
    referenceMusicRef.current?.pause()
    setCountdown(null)
    setIsPlaying(false)
    lastScoreSampleAtRef.current = 0
    setShowResults(true)
  }

  return (
    <main className="motion-demo" ref={motionDemoRef}>
      <div className="motion-shell">
        <header className="motion-header">
          <div className="motion-brand">
            <span className="motion-brand-mark"><Activity size={21} /></span>
            <div>
              <strong>动见</strong>
              <span>FULL MOTION LAB</span>
            </div>
          </div>
          <div className="track-meta">
            <span>REFERENCE ROUTINE</span>
            <strong>{trackTitle}</strong>
            <i>{elapsedTime} / {durationTime}</i>
          </div>
          <div className="motion-header-actions">
            <button className="reset-demo" type="button" onClick={finishDance} title="结束并查看结果" aria-label="结束并查看结果"><Flag size={18} /></button>
            <Link className="music-library-link" to="/dance" title="返回曲库">
              <Library size={18} />
            </Link>
            <button className="reset-demo" type="button" onClick={resetDemo} title="重置演示">
              <RotateCcw size={18} />
            </button>
          </div>
        </header>

        <section className="motion-stage">
          <div className="stage-beam stage-beam-one" />
          <div className="stage-beam stage-beam-two" />
          <div className="stage-floor" />

          <div
            className={`camera-feed ${isCameraOn ? 'is-camera-on' : 'is-camera-off'}`}
          >
            <div className="screen-topline">
              <span><Camera size={14} /> 我的镜头</span>
              <span className={cameraStatus === 'active' ? 'live-dot' : 'paused-dot'}>
                {cameraStatus === 'active' ? 'CAMERA LIVE' : 'CAMERA OFF'}
              </span>
            </div>

            <video ref={videoRef} playsInline muted aria-label="摄像头实时画面" />
            <canvas ref={cameraCanvasRef} className="camera-pose-canvas" aria-label="用户人体骨架" />
            <div className={`camera-score-hud ${scoringEnabled ? '' : 'is-disabled'}`}>
              <div>
                <span>LIVE SCORE</span>
                <strong>{scoringEnabled ? String(score).padStart(3, '0') : 'OFF'}</strong>
              </div>
              <b>{grade}</b>
              <small>
                角度 · 方向 · 幅度对比
              </small>
            </div>

            {!isCameraOn && (
              <div className="camera-feed-empty">
                <span><CameraOff size={34} /></span>
                <strong>{cameraError?.title ?? '打开摄像头开始跟练'}</strong>
                <p>{cameraError?.message ?? '让本次动作需要的关节清楚可见。上肢动作不要求腿脚入镜。'}</p>
                <button
                  className="camera-start-button"
                  type="button"
                  onClick={() => startCamera()}
                  disabled={isCameraLoading}
                >
                  {isCameraLoading ? <RefreshCw className="spin" size={18} /> : <Camera size={18} />}
                  {isCameraLoading ? '正在连接' : cameraError ? '重新连接' : '打开摄像头'}
                </button>
              </div>
            )}

            {countdown !== null && (
              <div className="practice-countdown" aria-live="assertive">
                <span>准备开始</span>
                <strong key={countdown}>{countdown}</strong>
              </div>
            )}

            <div className="camera-corner-title">
              <small>FOLLOW THE</small>
              <strong>MOVE</strong>
            </div>
          </div>

          <aside ref={followWindowRef} style={followWindowStyle} className={`follow-video-zone${phoneReferenceExpanded ? ' is-phone-expanded' : ''}`}>
            <div className="companion-heading">
              <span>FOLLOW VIDEO</span>
              <strong>{trackTitle}</strong>
            </div>
            <div className="follow-video-mini">
              <div className="follow-video-status">
                <Video className="follow-video-status-icon" size={13} />
                <button className="follow-video-drag-handle" type="button" aria-label="拖动跟练小窗" title="按住拖动；方向键移动，Home复位" {...followDragHandleProps}>⠿ 拖动</button>
                <button className="follow-video-size-toggle" type="button" aria-label={phoneReferenceExpanded ? '缩小跟练示范' : '放大跟练示范'} aria-pressed={phoneReferenceExpanded} onClick={() => setPhoneReferenceExpanded((expanded) => !expanded)}>{phoneReferenceExpanded ? '缩小' : '放大'}</button>
                <span className={isPlaying ? 'live-dot' : 'paused-dot'}>
                  {countdown !== null ? `READY ${countdown}` : isPlaying ? 'PLAYING' : 'PAUSED'}
                </span>
              </div>
              <video
                ref={referenceVideoRef}
                src={referenceVideoUrl}
                playsInline
                muted={Boolean(referenceMusicUrl)}
                preload="metadata"
                onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => {
                  referenceMusicRef.current?.pause()
                  setIsPlaying(false)
                }}
                onEnded={() => {
                  referenceMusicRef.current?.pause()
                  setIsPlaying(false)
                  finishDance()
                }}
                onTimeUpdate={(event) => {
                  const video = event.currentTarget
                  const music = referenceMusicRef.current
                  if (music && Math.abs(music.currentTime - video.currentTime) > 0.16) {
                    music.currentTime = video.currentTime
                  }
                  if (video.duration) setProgress((video.currentTime / video.duration) * 100)
                }}
                aria-label="健美操跟练示范视频"
              />
              {referenceMusicUrl && (
                <audio ref={referenceMusicRef} src={referenceMusicUrl} preload="metadata" />
              )}
              <canvas
                ref={referenceCanvasRef}
                className="reference-pose-canvas"
                aria-label="中心示范者人体骨架"
              />
              <span className="reference-person-lock">
                {referencePose.keypointCount === 33 ? '上方中间示范者已锁定' : '正在锁定上方中间示范者'}
              </span>
              <div className="video-progress">
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>
            <p>{isPlaying ? `参考进度 ${elapsedTime} / ${durationTime}` : `已暂停在 ${elapsedTime}`}</p>
          </aside>

          {showResults && result && <DanceResultDialog result={result} title={trackTitle} onClose={() => setShowResults(false)} onRestart={resetDemo} />}
        </section>

        <section className="motion-console">
          <div className="console-controls">
            <button
              className={`play-control camera-control ${isCameraOn ? 'is-active' : ''}`}
              type="button"
              onClick={() => {
                if (isCameraOn) {
                  lastScoreSampleAtRef.current = 0
                  stopCamera()
                } else {
                  startCamera()
                }
              }}
              disabled={isCameraLoading}
            >
              <i className="magic-border-beam" aria-hidden="true" />
              <i className="magic-control-ripple" aria-hidden="true" />
              {isCameraOn ? <CircleStop size={19} /> : <Camera size={19} />}
              <span>
                <small>我的镜头</small>
                {isCameraOn ? '关闭摄像头' : '打开摄像头'}
              </span>
            </button>
            <button
              className={`play-control ${isPlaying || countdown !== null ? 'is-active' : ''}`}
              type="button"
              onClick={togglePlayback}
            >
              <i className="magic-border-beam magic-border-beam-delay" aria-hidden="true" />
              <i className="magic-control-ripple" aria-hidden="true" />
              {isPlaying || countdown !== null ? <Pause size={19} /> : <Play size={19} />}
              <span>
                <small>跟练视频</small>
                {countdown !== null ? `准备 ${countdown}` : isPlaying ? '暂停播放' : '开始播放'}
              </span>
            </button>

            <label className="score-toggle">
              <b className="magic-border-beam magic-border-beam-reverse" aria-hidden="true" />
              <b className="magic-control-ripple" aria-hidden="true" />
              <span>
                <Gauge size={18} />
                <span><small>评分系统</small>{scoringEnabled ? '动作评分' : '不评分'}</span>
              </span>
              <input
                type="checkbox"
                checked={scoringEnabled}
                onChange={(event) => {
                  setScoringEnabled(event.target.checked)
                }}
              />
              <i aria-hidden="true" />
            </label>
          </div>

          <div className={`arcade-score-hud ${scoringEnabled ? '' : 'is-disabled'}`}>
            <div
              className="score-rank-dial"
              style={{ '--score-angle': `${Math.min(score, 100) * 3.6}deg` } as CSSProperties}
              aria-label={`当前动作分 ${score}`}
            >
              <div>
                <span>GRADE</span>
                <strong>{grade}</strong>
              </div>
            </div>

            <div className="live-score-core">
              <div className="live-score-heading">
                <span><Trophy size={15} /> {scoringStatus}</span>
                <small>LIVE POSE</small>
              </div>
              <strong className="live-score-number">
                {scoringEnabled ? String(score).padStart(3, '0') : 'OFF'}
              </strong>
              <div className="score-meters">
                <div>
                  <span>动作同步 <b>{scoringEnabled ? poseScore : '--'}</b></span>
                  <i><b style={{ width: `${scoringEnabled ? poseScore : 0}%` }} /></i>
                </div>
              </div>
            </div>

          </div>
        </section>
      </div>
    </main>
  )
}
