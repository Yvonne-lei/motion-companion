import {
  Activity, ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, ChevronRight,
  Clock3, Flame, Gauge, HeartPulse, History, Music2, Pause, Play, RefreshCw,
  RotateCcw, ShieldCheck, SkipForward, Sparkles, Volume2, VolumeX, X, CalendarDays, Download,
} from 'lucide-react'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCamera } from '../hooks/useCamera'
import { useFitnessCoach } from '../hooks/useFitnessCoach'
import { usePoseLandmarker } from '../hooks/usePoseLandmarker'
import { listMediaTracks, nextPlaylistTrackId, type MediaTrack } from '../lib/mediaLibrary'
import { localDateKey, mergeDailyWorkouts, type WorkoutRecord } from '../lib/dailyTraining'
import { TrainingCalendar } from '../components/TrainingCalendar'
import { dailyRecordStatus, generateSchedule, readSchedule, sessionMessage, upgradeScheduleVolume, SCHEDULE_KEY, type TrainingSchedule } from '../lib/trainingSchedule'
import { downloadTrainingFile, readableTrainingReport, recordsCsv } from '../lib/trainingBackup'
import { FITNESS_EXERCISES, recommendedExerciseVolume, ROUND_REST_SECONDS, exerciseTargetReps, exerciseWorkLabel, type Equipment } from '../lib/fitnessExercises'

type FitnessStep = 'profile' | 'plan' | 'calendar' | 'detail' | 'session' | 'result'
type FitnessLevel = '入门' | '有一些基础' | '经常运动'
type ExerciseId = import('../lib/fitnessExercises').ExerciseId
type SessionPhase = 'ready' | 'work' | 'rest' | 'complete'

type MusicChoice = {
  id: string
  title: string
  artist: string
  audioUrl: string
}

const EXERCISES = FITNESS_EXERCISES

const STEP_LABELS: Array<{ id: FitnessStep; label: string }> = [
  { id: 'profile', label: '信息' },
  { id: 'plan', label: '计划' },
  { id: 'detail', label: '动作' },
  { id: 'session', label: '训练' },
  { id: 'result', label: '结果' },
]

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function readWorkoutHistory(): WorkoutRecord[] {
  try {
    const records: WorkoutRecord[] = JSON.parse(
      localStorage.getItem('motion-vision-workout-history') ?? '[]',
    )
    return mergeDailyWorkouts(records)
  } catch {
    return []
  }
}

function EquipmentPicker({ equipment, onChange }: { equipment: Equipment[]; onChange: (equipment: Equipment[]) => void }) {
  return <fieldset className="fitness-equipment-picker"><legend>手边有这些器械吗？</legend><p>没有也能练；只会安排已勾选器械对应的动作。</p>
    {([['dumbbell', '哑铃'], ['band', '弹力带']] as const).map(([id, label]) => <label key={id}><input type="checkbox" checked={equipment.includes(id)} onChange={(event) => onChange(event.target.checked ? [...equipment, id] : equipment.filter((item) => item !== id))} /><span>我有{label}</span></label>)}
    <small>{equipment.length ? '重量和阻力由你选择，摄像头不会测量器械重量。' : '不勾选 = 无器械训练'}</small>
  </fieldset>
}

export function ExerciseModePage() {
  const [step, setStep] = useState<FitnessStep>(() => {
    try {
      const profile = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? 'null')
      return profile && typeof profile === 'object' ? 'plan' : 'profile'
    } catch { return 'profile' }
  })
  const [name, setName] = useState('')
  const [currentWeight, setCurrentWeight] = useState('65')
  const [targetWeight, setTargetWeight] = useState('60')
  const [weeks, setWeeks] = useState('8')
  const [focus, setFocus] = useState('全身')
  const [level, setLevel] = useState<FitnessLevel>('入门')
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [equipmentKnown, setEquipmentKnown] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(() => localStorage.getItem('motion-vision-coach-voice') === 'true')
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false)
  const [days, setDays] = useState('3')
  const [waist, setWaist] = useState('')
  const [hip, setHip] = useState('')
  const [thigh, setThigh] = useState('')
  const [reduced, setReduced] = useState(() => localStorage.getItem('motion-vision-reduced') === 'true')
  const [fallbackPlan, setFallbackPlan] = useState(() => {
    try {
      const ids: string[] = JSON.parse(localStorage.getItem('motion-vision-exercise-order') ?? 'null')
      if (Array.isArray(ids) && ids.length === EXERCISES.length && new Set(ids).size === ids.length) {
        const restored = ids.map((id) => EXERCISES.find((exercise) => exercise.id === id))
        if (restored.every((exercise) => exercise !== undefined)) return restored
      }
    } catch { /* Use the default template if settings are damaged. */ }
    return EXERCISES
  })
  const [schedule, setSchedule] = useState<TrainingSchedule | null>(() => {
    const saved = readSchedule()
    try {
      const profile = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? 'null')
      return saved ? upgradeScheduleVolume(saved, profile?.level) : profile ? generateSchedule(profile) : null
    } catch { return saved }
  })
  const [backupOpen, setBackupOpen] = useState(false)
  const [backupNotice, setBackupNotice] = useState('')
  const [resultSummary, setResultSummary] = useState(() => sessionMessage(0, 1, 1))
  const scheduledToday = schedule?.days.find((day) => day.date === localDateKey())
  const isRestDay = scheduledToday?.kind === 'rest'
  const needsNewPeriod = Boolean(schedule && !scheduledToday)
  const plan = useMemo(() => scheduledToday?.kind === 'train'
    ? scheduledToday.exercises.map((item) => ({ ...EXERCISES.find((exercise) => exercise.id === item.id)!, workSeconds: item.seconds, targetReps: item.reps, rest: item.rest }))
    : fallbackPlan.map(exercise => { const volume = recommendedExerciseVolume(exercise, level); return { ...exercise, workSeconds: volume.seconds, rest: volume.rest, targetReps: volume.reps } }), [scheduledToday, fallbackPlan, level])
  const [selectedId, setSelectedId] = useState<ExerciseId>('squat')
  const [sessionRunning, setSessionRunning] = useState(false)
  const [sessionPhase, setSessionPhase] = useState<SessionPhase>('ready')
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(0)
  const [elapsedSeconds, setElapsedSeconds] = useState(0)
  const [exerciseIndex, setExerciseIndex] = useState(0)
  const [roundIndex, setRoundIndex] = useState(0)
  const [completedExercises, setCompletedExercises] = useState(0)
  const [sessionReps, setSessionReps] = useState(0)
  const [sessionHoldSeconds, setSessionHoldSeconds] = useState(0)
  const [bodyFeeling, setBodyFeeling] = useState('刚刚好')
  const [saved, setSaved] = useState(false)
  const [history, setHistory] = useState<WorkoutRecord[]>(readWorkoutHistory)
  const [musicTracks, setMusicTracks] = useState<MediaTrack[]>([])
  const [musicUrls, setMusicUrls] = useState<Record<string, string>>({})
  const [selectedMusicId, setSelectedMusicId] = useState(() => localStorage.getItem('motion-vision-exercise-music-choice') ?? 'playlist')
  const [playlistTrackId, setPlaylistTrackId] = useState('')
  const [musicPaused, setMusicPaused] = useState(false)
  const [musicError, setMusicError] = useState('')
  const [musicPlaying, setMusicPlaying] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const musicRef = useRef<HTMLAudioElement>(null)
  const lastCountdownRef = useRef<number | null>(null)
  const autoSavedRef = useRef(false)
  const sessionIdRef = useRef(crypto.randomUUID())
  const timerDeadlineRef = useRef(0)
  const lastSpokenRef = useRef({ text: '', at: 0 })
  const [recordDay, setRecordDay] = useState(() => localDateKey())
  const todayRecord = history.find((record) => record.id === localDateKey())
  const savedRecord = history.find((record) => record.id === recordDay)

  const {
    videoRef,
    status: cameraStatus,
    startCamera,
    stopCamera,
  } = useCamera()
  const pose = usePoseLandmarker(videoRef, canvasRef, cameraStatus)
  const activeExercise = plan[exerciseIndex] ?? plan[0]
  const tracker = useFitnessCoach({
    mode: activeExercise.coach,
    landmarks: pose.landmarks,
    // Each exercise checks its own joints. Missing wrists must not block squats,
    // and missing feet must not block arm exercises.
    poseReady: pose.keypointCount === 33,
    active: cameraStatus === 'active' && sessionRunning && sessionPhase === 'work',
    aspect: (videoRef.current?.videoWidth ?? 0) / (videoRef.current?.videoHeight || 1) || 1,
  })

  const baseRounds = scheduledToday?.kind === 'train' ? scheduledToday.rounds : recommendedExerciseVolume({ coach: 'squat' }, level).rounds
  const rounds = reduced ? Math.max(1, baseRounds - 1) : baseRounds
  const selectedExercise = plan.find((exercise) => exercise.id === selectedId) ?? plan[0]
  const intensityFactor = reduced ? 0.78 : 1
  const workSeconds = Math.max(15, Math.round(activeExercise.workSeconds * intensityFactor))
  const targetReps = exerciseTargetReps(activeExercise, intensityFactor)
  const isCountedExercise = activeExercise.coach !== 'plank'
  const totalExercises = rounds * plan.length
  const workoutProgress = Math.min(100, Math.round(completedExercises / totalExercises * 100))
  const calories = Math.max(0, Math.round(elapsedSeconds / 60 * 6.4))
  const isCameraOn = cameraStatus === 'active' || cameraStatus === 'paused'
  const activeStepIndex = STEP_LABELS.findIndex((item) => item.id === (step === 'calendar' ? 'plan' : step))
  const selectedMusic = useMemo<MusicChoice | null>(() => {
    if (selectedMusicId === 'none') return null
    const track = selectedMusicId === 'playlist' ? musicTracks.find(item => item.id === playlistTrackId) ?? musicTracks[0] : musicTracks.find((item) => item.id === selectedMusicId)
    const audioUrl = track && musicUrls[track.id]
    return track && audioUrl
      ? { id: track.id, title: track.title, artist: track.artist, audioUrl }
      : null
  }, [musicTracks, musicUrls, selectedMusicId, playlistTrackId])

  useEffect(() => {
    localStorage.setItem('motion-vision-exercise-music-choice', selectedMusicId)
  }, [selectedMusicId])

  const plannedSeconds = useMemo(() => {
    const work = plan.reduce(
      (sum, exercise) => sum + (exercise.coach === 'plank' ? Math.max(15, Math.round(exercise.workSeconds * intensityFactor)) : exerciseTargetReps(exercise, intensityFactor) * (exercise.coach === 'high-knees' ? 1 : 3)),
      0,
    )
    const rests = plan.reduce((sum, exercise) => sum + exercise.rest, 0) - plan.at(-1)!.rest
    return rounds * work + rounds * rests + (rounds - 1) * ROUND_REST_SECONDS
  }, [intensityFactor, plan, rounds])
  useEffect(() => {
    localStorage.setItem('motion-vision-reduced', String(reduced))
  }, [reduced])

  useEffect(() => {
    localStorage.setItem('motion-vision-exercise-order', JSON.stringify(fallbackPlan.map((exercise) => exercise.id)))
  }, [fallbackPlan])

  useEffect(() => {
    if (schedule) localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedule))
  }, [schedule])

  useEffect(() => {
    localStorage.setItem('motion-vision-coach-voice', String(voiceEnabled))
    if (!voiceEnabled || !sessionRunning || sessionPhase !== 'work' || !tracker.warning || !isCameraOn || !('speechSynthesis' in window)) return
    const now = performance.now()
    const last = lastSpokenRef.current
    if (now - last.at < 8000 || last.text === tracker.feedback && now - last.at < 20000) return
    const speech = new SpeechSynthesisUtterance(tracker.feedback)
    speech.lang = 'zh-CN'
    speech.rate = .95
    speech.volume = .7
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(speech)
    lastSpokenRef.current = { text: tracker.feedback, at: now }
  }, [voiceEnabled, sessionRunning, sessionPhase, tracker.warning, tracker.tracking, tracker.feedback, isCameraOn])

  useEffect(() => {
    if ((!sessionRunning || !voiceEnabled || sessionPhase !== 'work') && 'speechSynthesis' in window) window.speechSynthesis.cancel()
    return () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }
  }, [sessionRunning, voiceEnabled, sessionPhase])

  useEffect(() => {
    let disposed = false
    void listMediaTracks('exercise').then((tracks) => {
      if (!disposed) setMusicTracks(tracks)
    }).catch(() => { if (!disposed) setMusicError('曲库读取失败，请重新进入运动模式。') })
    return () => { disposed = true }
  }, [])

  useEffect(() => {
    const urls: Record<string, string> = {}
    musicTracks.forEach((track) => { urls[track.id] = URL.createObjectURL(track.audioBlob) })
    // oxlint-disable-next-line react/set-state-in-effect
    setMusicUrls(urls)
    return () => Object.values(urls).forEach((url) => URL.revokeObjectURL(url))
  }, [musicTracks])

  useEffect(() => {
    const savedProfile = localStorage.getItem('motion-vision-fitness-profile')
    if (!savedProfile) return
    try {
      const profile = JSON.parse(savedProfile)
      // oxlint-disable react/set-state-in-effect
      setName(profile.name ?? '')
      setCurrentWeight(profile.currentWeight ?? '65')
      setTargetWeight(profile.targetWeight ?? '60')
      setWeeks(profile.weeks ?? '8')
      setFocus(profile.focus ?? '全身')
      setLevel(profile.level ?? '入门')
      setEquipment(Array.isArray(profile.equipment) ? profile.equipment.filter((item: string) => item === 'dumbbell' || item === 'band') : [])
      setEquipmentKnown(Array.isArray(profile.equipment))
      setDays(profile.days ?? '3')
      setWaist(profile.waist ?? '')
      setHip(profile.hip ?? '')
      setThigh(profile.thigh ?? '')
      // oxlint-enable react/set-state-in-effect
    } catch {
      localStorage.removeItem('motion-vision-fitness-profile')
    }
  }, [])

  const playTone = (
    frequency: number,
    duration = 0.12,
    volume = 0.04,
    type: OscillatorType = 'sine',
  ) => {
    const context = audioContextRef.current ?? new AudioContext()
    audioContextRef.current = context
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, context.currentTime)
    gain.gain.setValueAtTime(0.001, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(volume, context.currentTime + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + duration)
  }

  const playCompletionChime = () => {
    playTone(660, 0.16, 0.035)
    window.setTimeout(() => playTone(880, 0.24, 0.04), 115)
  }

  useEffect(() => {
    const audio = musicRef.current
    if (!audio) return
    let cancelled = false
    if (sessionRunning && selectedMusic && !musicPaused) {
      void audio.play().then(() => { if (!cancelled) { setMusicPlaying(true); setMusicError('') } }).catch(() => { if (!cancelled) { setMusicPlaying(false); setMusicError('音乐未能播放，点击播放按钮重试。') } })
    } else {
      audio.pause()
      // oxlint-disable-next-line react/set-state-in-effect
      setMusicPlaying(false)
    }
    return () => { cancelled = true; audio.pause() }
  }, [selectedMusic, sessionRunning, musicPaused])

  useEffect(() => {
    if (!sessionRunning) return
    const interval = window.setInterval(() => setElapsedSeconds((current) => current + 1), 1000)
    return () => window.clearInterval(interval)
  }, [sessionRunning])

  const buildRecord = (
    completed: boolean,
    exerciseCount = completedExercises,
    repCount = sessionReps + tracker.reps,
  ): WorkoutRecord => ({
    id: sessionIdRef.current,
    createdAt: Date.now(),
    completed,
    rounds: completed ? rounds : roundIndex + 1,
    exercises: exerciseCount,
    reps: repCount,
    duration: elapsedSeconds,
    calories,
    bodyFeeling,
    score: 0,
    musicTitle: selectedMusic?.title ?? null,
    holdSeconds: Math.floor(sessionHoldSeconds + tracker.validSeconds),
  })

  const persistRecord = (record: WorkoutRecord) => {
    const nextHistory = mergeDailyWorkouts([...readWorkoutHistory(), record])
    localStorage.setItem('motion-vision-workout-history', JSON.stringify(nextHistory))
    setHistory(nextHistory)
    setSaved(true)
    setRecordDay(localDateKey(record.createdAt))
    autoSavedRef.current = true
  }

  const finishWorkout = (
    completed: boolean,
    exerciseCount = completedExercises,
    repCount = sessionReps + tracker.reps,
  ) => {
    setSessionRunning(false)
    setSessionPhase(completed ? 'complete' : sessionPhase)
    stopCamera()
    setCompletedExercises(exerciseCount)
    setResultSummary(sessionMessage(exerciseCount, totalExercises, plan.length))
    if (!autoSavedRef.current && (elapsedSeconds > 0 || exerciseCount > 0)) persistRecord(buildRecord(completed, exerciseCount, repCount))
    setStep('result')
  }

  const advanceWorkout = (skipped = false) => {
    const justCompleted = completedExercises + (skipped ? 0 : 1)
    const completedRepCount = sessionReps + tracker.reps
    const completedHoldSeconds = sessionHoldSeconds + tracker.validSeconds
    setCompletedExercises(justCompleted)
    setSessionReps(completedRepCount)
    setSessionHoldSeconds(completedHoldSeconds)
    tracker.resetTraining()
    playCompletionChime()

    if (roundIndex === rounds - 1 && exerciseIndex === plan.length - 1) {
      setSessionRunning(false)
      setSessionPhase('complete')
      finishWorkout(justCompleted >= totalExercises, justCompleted, completedRepCount)
      return
    }

    const isLastExercise = exerciseIndex >= plan.length - 1
    const nextExerciseIndex = isLastExercise ? 0 : exerciseIndex + 1
    const nextRoundIndex = isLastExercise ? roundIndex + 1 : roundIndex
    setExerciseIndex(nextExerciseIndex)
    setRoundIndex(nextRoundIndex)
    setSelectedId(plan[nextExerciseIndex].id)
    setSessionPhase('rest')
    lastCountdownRef.current = null
    setPhaseSecondsLeft(isLastExercise ? ROUND_REST_SECONDS : activeExercise.rest)
  }

  const onPhaseEnd = useEffectEvent(() => {
    if (sessionPhase === 'work') advanceWorkout()
    else {
      setSessionPhase('work')
      setPhaseSecondsLeft(workSeconds)
      lastCountdownRef.current = null
      tracker.startTraining()
      playTone(620, 0.15, 0.04)
    }
  })

  useEffect(() => {
    if (!sessionRunning || (sessionPhase !== 'work' && sessionPhase !== 'rest') || (sessionPhase === 'work' && isCountedExercise)) return
    timerDeadlineRef.current = performance.now() + phaseSecondsLeft * 1000
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((timerDeadlineRef.current - performance.now()) / 1000))
      setPhaseSecondsLeft(remaining)
      if (remaining === 0) {
        window.clearInterval(interval)
        onPhaseEnd()
      }
    }, 100)
    return () => window.clearInterval(interval)
    // Remaining time is captured only when entering or resuming a phase.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionRunning, sessionPhase, exerciseIndex, roundIndex, isCountedExercise])

  const onRepTargetReached = useEffectEvent(() => advanceWorkout())
  useEffect(() => {
    if (!sessionRunning || sessionPhase !== 'work' || !isCountedExercise || tracker.reps < targetReps) return
    onRepTargetReached()
  }, [sessionRunning, sessionPhase, isCountedExercise, tracker.reps, targetReps])

  const onCountdownCue = useEffectEvent((remaining: number) => {
    const frequencies = { 3: 520, 2: 610, 1: 720 } as const
    playTone(frequencies[remaining as 1 | 2 | 3], 0.13, 0.035)
  })
  const cueRemaining = sessionPhase === 'work' && isCountedExercise ? Math.max(0, targetReps - tracker.reps) : phaseSecondsLeft
  useEffect(() => {
    if (!sessionRunning || (sessionPhase !== 'work' && sessionPhase !== 'rest') || cueRemaining < 1 || cueRemaining > 3) return
    if (lastCountdownRef.current === cueRemaining) return
    lastCountdownRef.current = cueRemaining
    onCountdownCue(cueRemaining)
  }, [cueRemaining, sessionRunning, sessionPhase])

  const generatePlan = () => {
    let previousEquipment: Equipment[] = []
    try { previousEquipment = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? '{}').equipment ?? [] } catch { /* Use a fresh profile. */ }
    localStorage.setItem('motion-vision-fitness-profile', JSON.stringify({
      name, currentWeight, targetWeight, weeks, focus, level, days, waist, hip, thigh, equipment,
    }))
    setEquipmentKnown(true)
    if (!schedule || !equipmentKnown || [...previousEquipment].sort().join() !== [...equipment].sort().join()) {
      const next = generateSchedule({ weeks, days, level, focus, equipment }, scheduledToday ? schedule?.startDate : undefined)
      setSchedule(schedule ? { ...next, days: next.days.map((day) => day.date < localDateKey() ? schedule.days.find((old) => old.date === day.date) ?? day : day) } : next)
    }
    setStep('plan')
  }

  const confirmEquipment = () => {
    let previous = {}
    try { previous = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? '{}') } catch { /* Keep existing usable settings. */ }
    localStorage.setItem('motion-vision-fitness-profile', JSON.stringify({ ...previous, equipment }))
    setEquipmentKnown(true)
    const next = generateSchedule({ weeks, days, level, focus, equipment }, scheduledToday ? schedule?.startDate : undefined)
    setSchedule(schedule ? { ...next, days: next.days.map((day) => day.date < localDateKey() ? schedule.days.find((old) => old.date === day.date) ?? day : day) } : next)
  }

  const exportBackup = (format: 'txt' | 'csv' | 'json') => {
    const date = localDateKey()
    const records = readWorkoutHistory()
    if (format === 'txt') downloadTrainingFile(`动见-训练报告-${date}.txt`, readableTrainingReport(records, schedule), 'text/plain;charset=utf-8')
    else if (format === 'csv') downloadTrainingFile(`动见-每日训练记录-${date}.csv`, recordsCsv(records), 'text/csv;charset=utf-8')
    else {
      let profile: unknown = null
      try { profile = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? 'null') } catch { /* Keep valid records exportable. */ }
      downloadTrainingFile(`动见-完整备份-${date}.json`, JSON.stringify({
        app: '动见', version: 1, exportedAt: new Date().toISOString(),
        description: '包含个人目标、完整课表、每日训练记录与降低训练量设置；不含音乐、视频、摄像头画面。',
        profile, schedule, dailyRecords: records, reduced,
      }, null, 2), 'application/json;charset=utf-8')
    }
    setBackupNotice('下载已发起，请在浏览器的下载列表中查看。')
  }

  const changeTrainingLevel = (nextLevel: FitnessLevel) => {
    setLevel(nextLevel)
    let profile = {}
    try { profile = JSON.parse(localStorage.getItem('motion-vision-fitness-profile') ?? '{}') } catch { /* Preserve usable settings. */ }
    localStorage.setItem('motion-vision-fitness-profile', JSON.stringify({ ...profile, level: nextLevel }))
    setSchedule(current => current ? upgradeScheduleVolume(current, nextLevel, localDateKey(), true) : current)
  }

  const replaceExercise = (id: ExerciseId) => {
    if (schedule && scheduledToday?.kind === 'train') {
      const next = [...scheduledToday.exercises]
      const index = next.findIndex((exercise) => exercise.id === id)
      const other = (index + 1) % next.length
      ;[next[index], next[other]] = [next[other], next[index]]
      setSchedule({ ...schedule, days: schedule.days.map((day) => day.date === scheduledToday.date ? { ...day, exercises: next } : day) })
      return
    }
    setFallbackPlan((current) => {
      const next = [...current]
      const index = next.findIndex((exercise) => exercise.id === id)
      const other = (index + 1) % next.length
      ;[next[index], next[other]] = [next[other], next[index]]
      return next
    })
  }

  const openDetail = (id: ExerciseId) => {
    setSelectedId(id)
    setStep('detail')
  }

  const openSession = () => {
    setPlaylistTrackId(musicTracks[0]?.id ?? '')
    setMusicPaused(false)
    setMusicError('')
    sessionIdRef.current = crypto.randomUUID()
    setElapsedSeconds(0)
    setExerciseIndex(0)
    setRoundIndex(0)
    setCompletedExercises(0)
    setSessionReps(0)
    setSessionHoldSeconds(0)
    setSessionPhase('ready')
    setPhaseSecondsLeft(Math.max(15, Math.round(plan[0].workSeconds * intensityFactor)))
    setSelectedId(plan[0].id)
    setSaved(false)
    autoSavedRef.current = false
    lastCountdownRef.current = null
    tracker.resetTraining()
    setStep('session')
  }

  const startWorkout = () => {
    setSessionPhase('work')
    setPhaseSecondsLeft(workSeconds)
    lastCountdownRef.current = null
    playTone(620, 0.15, 0.04)
    tracker.startTraining()
    setSessionRunning(true)
  }

  const saveFeeling = (feeling: string) => {
    setBodyFeeling(feeling)
    const nextHistory = history.map((record) =>
      record.id === recordDay ? { ...record, bodyFeeling: feeling } : record)
    localStorage.setItem('motion-vision-workout-history', JSON.stringify(nextHistory))
    setHistory(nextHistory)
  }

  const toggleMusic = () => {
    const audio = musicRef.current
    if (!audio || !selectedMusic || !sessionRunning) return
    if (audio.paused) {
      setMusicPaused(false)
      void audio.play().then(() => { setMusicPlaying(true); setMusicError('') }).catch(() => setMusicError('音乐暂时无法播放，可以切换下一首。'))
    } else {
      setMusicPaused(true)
      audio.pause()
      setMusicPlaying(false)
    }
  }
  const nextMusic = () => {
    const nextId = nextPlaylistTrackId(musicTracks, selectedMusic?.id ?? '')
    if (!nextId) return
    setMusicError('')
    if (nextId === selectedMusic?.id) {
      if (musicRef.current) {
        musicRef.current.currentTime = 0
        if (sessionRunning && !musicPaused) void musicRef.current.play().catch(() => setMusicError('音乐暂时无法播放。'))
      }
    } else setPlaylistTrackId(nextId)
  }

  const feedback = !isCameraOn
    ? '打开摄像头后，系统会在本机识别动作'
    : pose.keypointCount !== 33
      ? `暂时未识别到身体，建议${activeExercise.view}`
      : sessionPhase === 'rest' ? `休息一下，下一项需要${activeExercise.view}`
        : sessionPhase === 'ready' ? `建议${activeExercise.view}`
          : !sessionRunning ? '已暂停，次数和保持时间都不会增加'
            : tracker.feedback

  const nextExercise = plan[(exerciseIndex + 1) % plan.length]

  const returnToPreviousStep = () => {
    if (step === 'session') {
      setSessionRunning(false)
      setStep('detail')
    } else {
      setStep('plan')
    }
  }

  return (
    <main className={`fitness-app fitness-step-${step}${mobileOptionsOpen ? ' is-mobile-options-open' : ''}`}>
      <audio ref={musicRef} src={selectedMusic?.audioUrl} loop={selectedMusicId !== 'playlist' || musicTracks.length === 1} preload="metadata" onEnded={nextMusic} onError={() => { setMusicPlaying(false); setMusicError('这首音乐无法播放，可切换下一首或检查文件格式。') }} />
      <header className="fitness-header">
        {step === 'plan' || step === 'profile'
          ? <Link to="/" title="返回模式选择"><ArrowLeft size={19} /></Link>
          : <button type="button" onClick={returnToPreviousStep} title={step === 'session' ? '返回动作详情' : '返回今日训练'} aria-label={step === 'session' ? '返回动作详情' : '返回今日训练'}><ArrowLeft size={19} /></button>}
        <div><strong>运动模式</strong><span>摄像头陪练 · 按计划训练</span></div>
        <span className="fitness-secure"><ShieldCheck size={14} /> 本机识别</span>
      </header>

      <nav className="fitness-steps" aria-label="运动模式进度">
        {STEP_LABELS.map((item, index) => (
          <span
            className={index === activeStepIndex ? 'is-active' : index < activeStepIndex ? 'is-done' : ''}
            key={item.id}
          >
            <i>{index < activeStepIndex ? <Check size={12} /> : index + 1}</i>
            {item.label}
          </span>
        ))}
      </nav>

      {step === 'profile' && (
        <section className="fitness-screen fitness-profile-screen">
          <div className="fitness-screen-heading">
            <span><Sparkles size={15} /> PERSONAL PLAN</span>
            <h1>先了解你的训练目标</h1>
            <p>只填写制定计划需要的信息，围度记录可以跳过。</p>
          </div>

          <EquipmentPicker equipment={equipment} onChange={setEquipment} />

          <div className="fitness-form">
            <label><span>用户名称</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="怎么称呼你" /></label>
            <label><span>当前体重（kg）</span><input type="number" value={currentWeight} onChange={(event) => setCurrentWeight(event.target.value)} /></label>
            <label><span>目标体重（kg）</span><input type="number" value={targetWeight} onChange={(event) => setTargetWeight(event.target.value)} /></label>
            <label><span>目标周期（周）</span><input type="number" min="2" max="24" value={weeks} onChange={(event) => setWeeks(event.target.value)} /></label>
            <label>
              <span>想练的部位</span>
              <select value={focus} onChange={(event) => setFocus(event.target.value)}>
                <option>全身</option><option>腿部与臀部</option><option>核心</option><option>上肢</option>
              </select>
            </label>
            <label>
              <span>运动基础</span>
              <select value={level} onChange={(event) => setLevel(event.target.value as FitnessLevel)}>
                <option>入门</option><option>有一些基础</option><option>经常运动</option>
              </select>
            </label>
            <label className="fitness-days">
              <span>每周训练天数</span>
              <input type="range" min="2" max="6" value={days} onChange={(event) => setDays(event.target.value)} />
              <b>{days} 天</b>
            </label>
          </div>

          <details className="fitness-measurements">
            <summary>添加可选围度记录</summary>
            <div>
              <label><span>腰围</span><input value={waist} onChange={(event) => setWaist(event.target.value)} placeholder="cm" /></label>
              <label><span>臀围</span><input value={hip} onChange={(event) => setHip(event.target.value)} placeholder="cm" /></label>
              <label><span>大腿围</span><input value={thigh} onChange={(event) => setThigh(event.target.value)} placeholder="cm" /></label>
            </div>
          </details>

          <button className="fitness-primary-action" type="button" onClick={generatePlan}>
            {schedule ? '保存信息与器械选择' : '生成我的计划'} <ArrowRight size={18} />
          </button>
          {schedule && <p className="calendar-field-hint">更换器械时会重新安排今天及未来的动作，已练记录保留。其他课表调整可在“查看完整课表”中完成。</p>}

          {history.length > 0 && (
            <section className="fitness-history-preview">
              <div><History size={18} /><span><strong>训练档案</strong><small>最近 {history.length} 天记录保存在本机</small></span></div>
              {history.slice(0, 3).map((record) => (
                <article key={record.id}>
                  <time>{new Date(record.createdAt).toLocaleDateString('zh-CN')}</time>
                  <strong>{record.exercises} 组 · {record.reps} 次动作</strong>
                  <span>{formatTime(record.duration)} · {record.bodyFeeling}</span>
                </article>
              ))}
            </section>
          )}
        </section>
      )}

      {step === 'plan' && (
        <section className="fitness-screen">
          {!equipmentKnown && <section className="fitness-equipment-onboarding"><EquipmentPicker equipment={equipment} onChange={setEquipment} /><p>先确认一下器械。从今天起会加入更多动作，已练记录和过去的安排保留；今天及未来的自定义安排会重新生成。</p><button type="button" onClick={confirmEquipment}>确认器械，更新后续安排</button></section>}
          <div className="fitness-plan-summary">
            <div>
              <span>本期目标</span>
              <strong>{Math.max(0, Number(currentWeight) - Number(targetWeight)).toFixed(1)} kg</strong>
              <small>{weeks} 周 · 每周 {days} 天</small>
            </div>
            <div><span>今日安排</span><strong>{needsNewPeriod ? '待安排' : isRestDay ? '休息' : `${Math.ceil(plannedSeconds / 60)} min`}</strong><small>{needsNewPeriod ? '生成新一期课表' : isRestDay ? '给身体恢复的时间' : `${rounds} 轮 · ${scheduledToday?.title ?? '基础循环'}`}</small></div>
            <div><span>今日累计</span><strong>{formatTime(todayRecord?.duration ?? 0)}</strong><small>{todayRecord ? dailyRecordStatus(todayRecord) : '按自己的节奏开始'}</small></div>
          </div>

          <div className="fitness-plan-tools">
            <button type="button" onClick={() => setStep('calendar')}><CalendarDays size={18} /><span><strong>查看完整课表</strong><small>按周总览 · 调整每天的安排</small></span><ChevronRight size={18} /></button>
            <button type="button" onClick={() => setBackupOpen(!backupOpen)} aria-expanded={backupOpen}><Download size={18} /><span><strong>导出与备份</strong><small>报告、表格和完整数据</small></span></button>
          </div>
          {backupOpen && <section className="fitness-backup-panel" aria-label="导出训练数据">
            <h2>把训练记录留一份</h2><p>报告方便阅读，表格方便整理；完整备份包含个人目标、课表和记录。文件只下载到你的设备，不包含音乐、视频或摄像头画面。</p>
            <div><button type="button" onClick={() => exportBackup('txt')}><strong>训练报告 · TXT</strong><small>用记事本打开，有中文说明和完整课表</small></button>
              <button type="button" onClick={() => exportBackup('csv')}><strong>每日记录 · CSV</strong><small>用 Excel 或 WPS 打开，一天一行</small></button>
              <button type="button" onClick={() => exportBackup('json')}><strong>完整备份 · JSON</strong><small>保存完整数据，便于以后恢复或迁移</small></button></div>
            <p className="calendar-field-hint">当前提供导出，网站内的导入恢复入口尚未提供。完整备份包含你填写的个人信息，请自行保管。</p>
            <p role="status">{backupNotice}</p>
          </section>}

          <div className="fitness-plan-heading">
            <div><span>TODAY'S PLAN · {new Date().toLocaleDateString('zh-CN')}</span><h1>今日训练</h1></div>
            <label className="fitness-volume-toggle">
              <input type="checkbox" checked={reduced} onChange={(event) => setReduced(event.target.checked)} />
              <span>降低训练量</span>
            </label>
          </div>

          <div className="fitness-today-card">
            <div><strong>{todayRecord ? '今天的努力，已经记下了' : `${name ? `${name}，` : ''}从今天的一组开始`}</strong>
              <p>{todayRecord ? `已练 ${formatTime(todayRecord.duration)} · ${todayRecord.exercises} 组 · ${dailyRecordStatus(todayRecord)}` : '按自己的节奏训练，随时暂停；结束后自动存档。'}</p></div>
            <button type="button" onClick={() => setStep('profile')}>修改目标</button>
          </div>
          {isRestDay && <p className="calendar-rest-message">今天安排了休息与恢复。放松一下也算照顾自己；想调整日期，可以打开完整课表。</p>}
          {needsNewPeriod && <p className="calendar-rest-message">今天不在当前课表周期内。打开完整课表，可以从今天开始安排新一期训练。</p>}

          {!isRestDay && !needsNewPeriod && <><p className="fitness-circuit-note">
            <RotateCcw size={15} /> 每轮连续完成下面 {plan.length} 个动作，共 {rounds} 轮；计次动作达到次数后换组，保持动作和休息按秒计时。
          </p>

          <details className="fitness-load-guide">
            <summary>训练量与依据 · {level} · 查看或调整</summary>
            <label>训练基础<select value={level} onChange={event => changeTrainingLevel(event.target.value as FitnessLevel)}><option>入门</option><option>有一些基础</option><option>经常运动</option></select></label>
            <p>入门从每个力量动作12次、2轮开始；有基础用15次、3轮；经常运动的徒手耐力练习可到20次、3轮。哑铃和弹力带按每组10–12次设置，太轻松时逐步增加阻力。</p>
            <p>侧抬腿左右合计20／24／30次，高抬腿左右合计40／50／60次；平板按秒。每轮让各动作各做一组，轮间休息60秒。以上是本网站的通用起点，最后几次应有些吃力且能保持动作；课表中可单独调整。</p>
            <p>参考：<a href="https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/" target="_blank" rel="noreferrer">NHS：力量动作8–12次、2–3组</a> · <a href="https://www.acsm.org/wp-content/uploads/2026/03/Resistance-Training-Position-Stand-infographic.pdf" target="_blank" rel="noreferrer">ACSM：按目标和能力逐步增加训练量</a>。徒手耐力和有氧动作的具体次数为网站分档设置，并非指南逐项规定。</p>
          </details>
          <div className="fitness-plan-list">
            {plan.map((exercise, index) => (
              <article key={`${exercise.id}-${index}`}>
                <span className="fitness-order">{String(index + 1).padStart(2, '0')}</span>
                <div><strong>{exercise.name}</strong><small>{exercise.focus}</small></div>
                <p>每轮 {exerciseWorkLabel(exercise, intensityFactor)}<span>{exercise.coach !== 'plank' ? `共 ${exerciseTargetReps(exercise, intensityFactor) * rounds} 次 · ` : ''}休息 {exercise.rest} 秒</span></p>
                <button type="button" onClick={() => replaceExercise(exercise.id)} title="调整顺序"><RefreshCw size={16} /></button>
                <button type="button" onClick={() => openDetail(exercise.id)} title="查看动作"><ChevronRight size={18} /></button>
              </article>
            ))}
          </div></>}

          <section className="fitness-music-picker">
            <div><Music2 size={18} /><span><strong>运动音乐</strong><small>独立歌单 · 按已保存的顺序播放</small></span></div>
            <select aria-label="运动音乐播放方式" value={selectedMusicId} onChange={(event) => { setSelectedMusicId(event.target.value); setPlaylistTrackId(musicTracks[0]?.id ?? ''); setMusicPaused(false) }}>
              <option value="none">安静训练</option>
              <option value="playlist">按曲库顺序播放（{musicTracks.length}首，列表循环）</option>
              {musicTracks.map((track) => (
                <option value={track.id} key={track.id}>{track.title} · {track.artist}</option>
              ))}
            </select>
            <Link to="/exercise/music">管理运动歌单 · 调整顺序</Link>
          </section>
          {(musicError || !musicTracks.length) && <p className="calendar-field-hint">{musicError || '运动曲库暂无音乐，添加后即可顺序播放。'}</p>}

          <button className="fitness-primary-action" type="button" onClick={() => isRestDay || needsNewPeriod ? setStep('calendar') : openDetail(plan[0].id)}>
            {needsNewPeriod ? '安排新的训练周期' : isRestDay ? '查看或调整休息日' : todayRecord ? '再练一段' : '开始今日训练'} <ArrowRight size={18} />
          </button>
          <details className="fitness-history-preview" open>
            <summary><History size={17} /> 训练记录 · {history.length} 天</summary>
            <p>同一天合并为一条；时长包含组间休息，不包含暂停。记录仅保存在当前浏览器。</p>
            {history.length === 0 && <p>完成第一次训练后，这里会留下记录。</p>}
            {history.slice(0, 14).map((record) => (
              <article key={record.id}>
                <time>{new Date(record.createdAt).toLocaleDateString('zh-CN')}</time>
                <strong>{record.exercises} 组 · {dailyRecordStatus(record)}</strong>
                <span>{formatTime(record.duration)} · {record.reps} 次 · {record.bodyFeeling}</span>
              </article>
            ))}
          </details>
        </section>
      )}

      {step === 'calendar' && schedule && <>
        <TrainingCalendar schedule={schedule} records={history} onChange={setSchedule} onBack={() => setStep('plan')} equipment={equipment} />
        <details className="fitness-screen calendar-regenerate"><summary>根据最新目标和器械重新安排课表</summary><p>将从今天起重新生成 {weeks} 周、每周 {days} 天的安排。已有训练记录会保留；原课表的自定义调整会被新课表替换。</p><button type="button" onClick={() => setSchedule(generateSchedule({ weeks, days, level, focus, equipment }))}>从今天生成新课表</button></details>
      </>}

      {step === 'detail' && (
        <section className="fitness-screen fitness-detail-screen">
          <button className="fitness-text-back" type="button" onClick={() => setStep('plan')}>
            <ArrowLeft size={17} /> 返回计划
          </button>
          <div className="fitness-detail-layout">
            <div className="fitness-demo">
              {selectedExercise.id === 'plank' ? (
                <figure className="fitness-licensed-demo">
                  <img src="/exercise-demos/plank.png" alt="前臂支撑地面的平板支撑姿势图" />
                  <figcaption>平板支撑姿势图 · utkb / <a href="https://wger.de/api/v2/exerciseinfo/458/" target="_blank" rel="noreferrer">wger</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a> · 原图未修改</figcaption>
                </figure>
              ) : (
                <div className="fitness-demo-instructions"><Activity size={44} /><h2>{selectedExercise.name}</h2><p>{selectedExercise.requirement}</p><small>文字动作指导 · 示范视频尚未接入</small></div>
              )}
            </div>
            <div className="fitness-detail-copy">
              <span>{selectedExercise.focus}</span>
              <h1>{selectedExercise.name}</h1>
              <div className="fitness-detail-metrics">
                <span><RotateCcw size={17} /><b>{rounds} 轮</b></span>
                <span><Gauge size={17} /><b>每轮 {exerciseWorkLabel(selectedExercise, intensityFactor)}</b></span>
                <span><Clock3 size={17} /><b>休息 {selectedExercise.rest} 秒</b></span>
                <span><Activity size={17} /><b>{selectedExercise.coach === 'plank' ? '识别保持时间' : '摄像头计次'}</b></span>
              </div>
              <div className="fitness-coach-note">
                <strong><Camera size={17} /> 摄像头怎么放</strong><p>{selectedExercise.view}。{selectedExercise.countLabel}。</p>
              </div>
              <div className="fitness-coach-note">
                <strong><CheckCircle2 size={17} /> 训练要求</strong>
                <p>{selectedExercise.requirement}</p>
              </div>
              <div className="fitness-coach-note is-warning">
                <strong><X size={17} /> 常见错误</strong>
                <p>{selectedExercise.mistake}</p>
              </div>
              <button className="fitness-primary-action" type="button" onClick={openSession}>
                开始完整训练 <Play size={18} />
              </button>
              <p className="calendar-field-hint">按今日课表顺序训练，第一项是{plan[0].name}。</p>
            </div>
          </div>
        </section>
      )}

      {step === 'session' && (
        <section className="fitness-session">
          <div className="fitness-session-topbar">
            <div><span>当前动作</span><strong>{activeExercise.name}</strong></div>
            <div><span>下一动作</span><strong>{nextExercise?.name ?? '训练总结'}</strong></div>
            <button
              type="button"
              onClick={() => finishWorkout(false)}
            >
              提前结束
            </button>
          </div>

          <div className="fitness-camera-layout">
            <div className={`fitness-camera camera-${cameraStatus}`}>
              <video ref={videoRef} playsInline muted aria-label="运动检测摄像头画面" />
              <canvas ref={canvasRef} aria-label="运动姿态骨架" />
              {!isCameraOn && (
                <div className="fitness-camera-empty">
                  <Camera size={34} />
                  <strong>{sessionPhase === 'ready' ? '选择适合你的训练方式' : '正在手动训练，完成动作后点击＋计次'}</strong>
                  <p>画面只在浏览器中处理，不会保存或上传。</p>
                  <button type="button" onClick={() => startCamera()}>
                    <Camera size={17} /> 打开摄像头
                  </button>
                  {sessionPhase === 'ready' && <button type="button" onClick={startWorkout}><Play size={17} /> 不开摄像头，手动训练</button>}
                </div>
              )}
              {isCameraOn && sessionPhase === 'ready' && (
                <div className="fitness-ready-overlay">
                  <span>准备好后开始 {rounds} 轮循环训练</span>
                  <button type="button" onClick={startWorkout}><Play size={18} /> 开始训练</button>
                </div>
              )}
              {isCameraOn && sessionPhase === 'rest' && (
                <div className="fitness-rest-overlay">
                  <span>休息</span>
                  <strong>{phaseSecondsLeft}</strong>
                  <p>下一项 · {activeExercise.name}</p>
                </div>
              )}
              {isCameraOn && sessionPhase === 'work' && cueRemaining >= 1 && cueRemaining <= 3 && (
                <div className="fitness-countdown-overlay" aria-live="assertive">
                  <strong>{cueRemaining}</strong>
                  <span>{isCountedExercise ? '次，按自己的节奏完成' : '秒，准备完成'}</span>
                </div>
              )}
              <div className="fitness-live-calories"><Flame size={14} /> {calories} kcal</div>
              <div className={`fitness-pose-feedback ${tracker.warning && sessionRunning && sessionPhase === 'work' ? 'is-warning' : ''}`} aria-live="polite">
                <Sparkles size={16} />
                <span>{feedback}</span>
              </div>
            </div>

            <aside className="fitness-session-panel">
              <div className="fitness-camera-counter">
                <span><Camera size={15} /> {activeExercise.name} · {activeExercise.coach === 'plank' ? '识别保持' : '动作次数'}</span>
                <strong>{activeExercise.coach === 'plank' ? Math.floor(tracker.validSeconds) : tracker.reps}<small>{activeExercise.coach === 'plank' ? '秒' : ` / ${targetReps} 次`}</small></strong>
                <p>{!isCameraOn ? isCountedExercise ? '未开启识别 · 可手动计次' : '未开启识别 · 当前仅计时' : sessionPhase === 'rest' ? '休息中，不计次' : !sessionRunning ? '准备／暂停中' : tracker.tracking ? '正在识别动作' : '请调整姿势或机位 · 暂不计次'}</p>
                <small>{activeExercise.countLabel}</small>
                {activeExercise.coach !== 'plank' && <div className="fitness-counter-adjust"><button type="button" disabled={sessionPhase !== 'work' || !sessionRunning || tracker.reps <= 0} aria-label="手动减少一次" onClick={() => tracker.adjustReps(-1)}>−</button><span>手动修正次数</span><button type="button" disabled={sessionPhase !== 'work' || !sessionRunning} aria-label="手动增加一次" onClick={() => tracker.adjustReps(1)}>＋</button></div>}
                <label className="fitness-voice-toggle"><input type="checkbox" checked={voiceEnabled} onChange={(event) => setVoiceEnabled(event.target.checked)} />语音动作提醒</label>
              </div>
              <div className="fitness-timer-display">
                <span>{sessionPhase === 'rest' ? '休息剩余' : isCountedExercise ? '本组还剩' : '保持剩余'}</span>
                <strong>{sessionPhase === 'rest' || !isCountedExercise ? phaseSecondsLeft : Math.max(0, targetReps - tracker.reps)}</strong>
                <small>{sessionPhase === 'rest' || !isCountedExercise ? '秒' : '次'}</small>
              </div>
              <div className="fitness-session-stats">
                <span><b>{roundIndex + 1}/{rounds}</b> 当前轮次</span>
                <span><b>{formatTime(elapsedSeconds)}</b> 训练计时</span>
              </div>
              <div className="fitness-workout-sequence">
                {plan.map((exercise, index) => (
                  <i
                    className={index === exerciseIndex ? 'is-current' : index < exerciseIndex ? 'is-done' : ''}
                    key={`${exercise.id}-${index}`}
                    title={exercise.name}
                  />
                ))}
              </div>
              <div className="fitness-set-progress">
                <span>完整训练进度 <b>{completedExercises}/{totalExercises}</b></span>
                <i><b style={{ width: `${workoutProgress}%` }} /></i>
              </div>
              <div className="fitness-session-music">
                {selectedMusic ? (
                  <>
                    <button type="button" onClick={toggleMusic} disabled={!sessionRunning} aria-label={musicPlaying ? '暂停音乐' : '播放音乐'} title={musicPlaying ? '暂停音乐' : '播放音乐'}>
                      {musicPlaying ? <Pause size={17} /> : <Play size={17} />}
                    </button>
                    <span><strong>{selectedMusic.title}</strong><small>{musicError || (selectedMusicId === 'playlist' ? `顺序播放 ${musicTracks.findIndex(track => track.id === selectedMusic.id) + 1}/${musicTracks.length}` : selectedMusic.artist)}</small></span>
                    {selectedMusicId === 'playlist' ? <button type="button" aria-label="下一首运动音乐" onClick={nextMusic}><SkipForward size={17} /></button> : <Volume2 size={16} />}
                  </>
                ) : (
                  <><VolumeX size={17} /><span><strong>安静训练</strong><small>只播放换组和完成提示</small></span></>
                )}
              </div>
              <button className="fitness-mobile-options-toggle" type="button" aria-expanded={mobileOptionsOpen} onClick={() => setMobileOptionsOpen((open) => !open)}>{mobileOptionsOpen ? '收起训练设置' : '计次修正 · 语音 · 音乐'}</button>
              <div className="fitness-session-actions"><button
                className="fitness-skip-action"
                type="button"
                onClick={() => setSessionRunning((running) => !running)}
                disabled={sessionPhase === 'ready' || sessionPhase === 'complete'}
              >
                {sessionRunning ? '暂停训练' : '继续训练'} {sessionRunning ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <button
                className="fitness-skip-action"
                type="button"
                onClick={() => advanceWorkout(true)}
                disabled={!sessionRunning || sessionPhase !== 'work'}
              >
                跳过当前动作 <SkipForward size={16} />
              </button>
              <button
                className="fitness-finish-session"
                type="button"
                onClick={() => finishWorkout(sessionPhase === 'complete')}
              >
                完成并保存 <Check size={17} />
              </button>
              </div>
            </aside>
          </div>
        </section>
      )}

      {step === 'result' && (
        <section className="fitness-screen fitness-result-screen">
          <div className={`fitness-result-mark ${workoutProgress < 100 ? 'is-partial' : ''}`}>{workoutProgress >= 100 ? <CheckCircle2 size={32} /> : <HeartPulse size={32} />}</div>
          <span>{resultSummary.status}</span>
          <h1>{resultSummary.title}</h1>
          <p>{name ? `${name}，` : ''}{resultSummary.detail}</p>
          <div className="fitness-result-score">
            <div><span>本段动作计次</span><strong>{sessionReps + tracker.reps}<small> 次</small></strong></div>
            <div><span>识别保持时长</span><strong>{Math.floor(sessionHoldSeconds + tracker.validSeconds)}<small> 秒</small></strong></div>
            <div><span>今日完成</span><strong>{savedRecord?.exercises ?? completedExercises}<small> 组动作</small></strong></div>
            <div><span>今日累计时长</span><strong>{formatTime(savedRecord?.duration ?? elapsedSeconds)}</strong></div>
            <div><span>本段完成</span><strong>{completedExercises}<small> / {totalExercises} 组</small></strong></div>
          </div>
          <p className="calendar-field-hint">计次包含手动修正；达到目标次数或时长不代表所有动作都标准。</p>
          <div className="fitness-quality">
            <span>本段完成度</span>
            <i><b style={{ width: `${workoutProgress}%` }} /></i>
            <strong>{workoutProgress}%</strong>
          </div>
          <div className="fitness-feeling">
            <span><HeartPulse size={17} /> 这次训练感觉如何？</span>
            <div>
              {['有点轻松', '刚刚好', '有点吃力'].map((feeling) => (
                <button
                  className={bodyFeeling === feeling ? 'is-active' : ''}
                  type="button"
                  key={feeling}
                  onClick={() => saveFeeling(feeling)}
                >
                  {feeling}
                </button>
              ))}
            </div>
          </div>
          <div className="fitness-auto-save">
            <Check size={17} />
            <span><strong>{saved ? '已保留到当天记录' : '这次还没有训练记录'}</strong><small>{saved ? workoutProgress >= 100 ? '本段安排已完成，记录已保存。' : '已练的部分不会丢失；本段尚未完成全部安排。' : '准备好后再开始就好。'}</small></span>
          </div>
          <div className="fitness-result-actions">
            <button type="button" onClick={() => setStep('plan')}><RotateCcw size={17} /> 返回计划</button>
            <Link to="/">完成并返回首页</Link>
          </div>
        </section>
      )}
    </main>
  )
}
