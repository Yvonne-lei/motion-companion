import {
  Activity, AlertCircle, Camera, CameraOff, CheckCircle2, ChevronLeft,
  CircleStop, Clock3, Cpu, Dumbbell, Gauge, Pause, Play, RefreshCw, RotateCcw,
  ScanLine, ShieldCheck, Sparkles, Timer, Trophy, Volume2, Zap,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useCamera } from '../hooks/useCamera'
import { useExerciseTracker } from '../hooks/useExerciseTracker'
import { usePoseLandmarker } from '../hooks/usePoseLandmarker'
import type { ExerciseType } from '../lib/exerciseTracker'

const modeNames: Record<string, string> = {
  exercise: '固定动作训练',
  dance: '舞蹈跟练',
}

export function TrainingPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const mode = searchParams.get('mode') ?? 'exercise'
  const [exerciseType, setExerciseType] = useState<ExerciseType>(
    searchParams.get('exercise') === 'arm-raise' ? 'arm-raise' : 'squat',
  )
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const {
    videoRef,
    status,
    error,
    devices,
    selectedDeviceId,
    startCamera,
    stopCamera,
    togglePause,
    selectDevice,
  } = useCamera()
  const pose = usePoseLandmarker(videoRef, canvasRef, status)
  const exercise = useExerciseTracker({
    type: exerciseType,
    angles: pose.angles,
    poseReady: pose.poseStatus === 'found',
    cameraActive: status === 'active',
  })
  const isCameraOn = status === 'active' || status === 'paused'
  const isLoading = status === 'requesting'

  const finishTest = () => {
    stopCamera()
    const params = new URLSearchParams({ mode })
    if (mode === 'exercise') {
      params.set('exercise', exerciseType)
      params.set('reps', String(exercise.reps))
      params.set('duration', String(exercise.elapsedSeconds))
    }
    navigate(`/results?${params.toString()}`)
  }

  const statusText = {
    active: '摄像头运行中',
    paused: '画面已暂停',
    requesting: '正在请求权限',
    error: '摄像头异常',
    idle: '摄像头未启动',
  }[status]

  const poseMessage = {
    loading: '正在加载并自检人体识别模型',
    ready: '模型自检通过，等待摄像头',
    detecting: '请站到摄像头前并让全身入镜',
    partial: '已识别人体，正在调整入镜位置',
    found: '全身关键点识别成功',
    error: '人体识别模型异常',
  }[pose.poseStatus]

  const guidanceMessage = {
    'no-pose': '请站到画面中央',
    'step-back': '请后退，让双手和双脚完整入镜',
    'move-closer': '距离较远，请向摄像头靠近一点',
    'move-center': '请移动到画面中央',
    ready: '全身关键点识别成功',
  }[pose.guidance]

  const displayAngle = (value: number) => value ? `${value}°` : '--'
  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60)
    const remainingSeconds = seconds % 60
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
  }
  const selectExercise = (nextType: ExerciseType) => {
    exercise.resetTraining()
    setExerciseType(nextType)
  }

  if (mode === 'dance') {
    return (
      <div className="dance-page">
        <div className="dance-toolbar">
          <Link className="dance-back" to="/">
            <ChevronLeft size={18} aria-hidden="true" />
            模式大厅
          </Link>
          <div className="dance-track-title">
            <span>NOW PLAYING</span>
            <strong>NEON PULSE / FREE PRACTICE</strong>
          </div>
          <span className={`dance-connection status-${status}`}>
            <span aria-hidden="true" />
            {statusText}
          </span>
        </div>

        <section className="dance-arena">
          <div className="dance-light dance-light-left" aria-hidden="true" />
          <div className="dance-light dance-light-right" aria-hidden="true" />
          <div className="dance-grid-floor" aria-hidden="true" />

          <div className="dance-hud dance-hud-left">
            <span>SESSION 01</span>
            <strong>FULL<br />MOTION</strong>
            <small>POSE TRACKING LAB</small>
          </div>

          <div className="dance-hud dance-hud-score">
            <span>LIVE SCORE</span>
            <strong>{pose.keypointCount === 33 ? '033' : '000'}</strong>
            <small>LANDMARKS LOCKED</small>
          </div>

          <div className={`camera-stage dance-camera camera-${status}`}>
            <video ref={videoRef} playsInline muted aria-label="舞蹈跟练摄像头实时画面" />
            <canvas ref={canvasRef} className="pose-canvas" aria-label="舞蹈人体骨架识别结果" />
            {!isCameraOn && (
              <div className="dance-camera-empty">
                <span className="dance-ready-label">
                  <Sparkles size={16} aria-hidden="true" />
                  RHYTHM STAGE READY
                </span>
                <div className="dance-title-lockup">
                  <span>MOVE TO THE</span>
                  <strong>BEAT</strong>
                </div>
                <p>{error?.message ?? '打开摄像头，让实时骨架点亮你的舞台。'}</p>
                <button
                  className="button button-stage"
                  type="button"
                  onClick={() => startCamera(selectedDeviceId || undefined)}
                  disabled={isLoading}
                >
                  {isLoading
                    ? <RefreshCw className="spin" size={18} aria-hidden="true" />
                    : <Zap size={18} aria-hidden="true" />}
                  {isLoading ? '正在连接舞台' : error ? '重新连接' : '进入舞台'}
                </button>
              </div>
            )}
            {status === 'paused' && (
              <div className="dance-paused">
                <Pause size={24} aria-hidden="true" />
                PAUSED
              </div>
            )}
            {status === 'active' && (
              <div className={`dance-pose-message pose-${pose.poseStatus}`}>
                <ScanLine size={17} aria-hidden="true" />
                {guidanceMessage}
              </div>
            )}
          </div>

          <div className="dance-performance-panel">
            <div>
              <span>POSE</span>
              <strong>{pose.keypointCount || '--'}<small>/33</small></strong>
            </div>
            <div>
              <span>FLOW</span>
              <strong>{pose.fps || '--'}<small> FPS</small></strong>
            </div>
            <div>
              <span>VISIBILITY</span>
              <strong>{pose.visibility || '--'}<small>%</small></strong>
            </div>
            <div>
              <span>ENGINE</span>
              <strong>{pose.delegate ?? '--'}</strong>
            </div>
          </div>

          <div className="dance-beat-rail" aria-hidden="true">
            <span className="beat-label">128 BPM</span>
            <div className="beat-line">
              {Array.from({ length: 16 }, (_, index) => <i key={index} />)}
            </div>
            <span className="beat-time">FREE</span>
          </div>

          <div className="dance-controls" aria-label="舞台控制">
            <button
              className="dance-icon-button"
              type="button"
              onClick={togglePause}
              disabled={!isCameraOn}
              title={status === 'paused' ? '继续舞台' : '暂停舞台'}
            >
              {status === 'paused' ? <Play size={20} /> : <Pause size={20} />}
            </button>
            <button
              className="dance-icon-button"
              type="button"
              disabled
              title="音乐将在第三周接入"
            >
              <Volume2 size={20} />
            </button>
            <button
              className="button button-stage dance-finish"
              type="button"
              onClick={finishTest}
              disabled={!isCameraOn}
            >
              完成本场
            </button>
            <button
              className="dance-icon-button"
              type="button"
              onClick={stopCamera}
              disabled={!isCameraOn}
              title="退出摄像头"
            >
              <CircleStop size={20} />
            </button>
          </div>

          <div className="dance-tech-status">
            <span className={`model-indicator model-${pose.poseStatus}`} aria-hidden="true" />
            <div>
              <strong>{poseMessage}</strong>
              <span>
                {pose.selfTestPassed ? 'TRACKING ONLINE' : 'CALIBRATING'}
                {pose.inferenceMs ? ` · ${pose.inferenceMs} MS` : ''}
              </span>
            </div>
          </div>
        </section>

        {(error || pose.error) && (
          <div className="dance-error" role="alert">
            <AlertCircle size={19} />
            {error?.message ?? pose.error}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="page exercise-page">
      <div className="page-toolbar">
        <Link className="text-link" to="/">
          <ChevronLeft size={18} aria-hidden="true" />
          返回训练选择
        </Link>
        <span className={`connection-status status-${status}`}>
          <span aria-hidden="true" />
          {statusText}
        </span>
      </div>

      <div className="training-layout">
        <section className="camera-workspace">
          <div className="section-heading">
            <div>
              <p className="eyebrow">MOTION TRAINING / {modeNames[mode] ?? '动作训练'}</p>
              <h1>动作训练控制台</h1>
            </div>
            {devices.length > 1 && (
              <label className="device-select">
                <span>摄像头</span>
                <select
                  value={selectedDeviceId}
                  onChange={(event) => selectDevice(event.target.value)}
                  disabled={isLoading}
                >
                  {devices.map((device, index) => (
                    <option value={device.deviceId} key={device.deviceId}>
                      {device.label || `摄像头 ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className={`camera-stage camera-${status}`}>
            <video ref={videoRef} playsInline muted aria-label="摄像头实时画面" />
            <canvas ref={canvasRef} className="pose-canvas" aria-label="人体骨架识别结果" />
            {!isCameraOn && (
              <div className="camera-empty">
                <span className="camera-empty-icon" aria-hidden="true">
                  {status === 'error' ? <CameraOff size={38} /> : <Camera size={38} />}
                </span>
                <div>
                  <h2>{error?.title ?? '准备识别人体姿态'}</h2>
                  <p>{error?.message ?? '启动摄像头后，模型会自动寻找并绘制人体关键点。'}</p>
                </div>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => startCamera(selectedDeviceId || undefined)}
                  disabled={isLoading}
                >
                  {isLoading
                    ? <RefreshCw className="spin" size={18} aria-hidden="true" />
                    : <Camera size={18} aria-hidden="true" />}
                  {isLoading ? '等待浏览器授权' : error ? '重新尝试' : '启动摄像头'}
                </button>
              </div>
            )}
            {status === 'paused' && (
              <div className="paused-overlay">
                <Pause size={24} aria-hidden="true" />
                画面已暂停
              </div>
            )}
            {status === 'active' && (
              <div className={`pose-overlay pose-${pose.poseStatus}`}>
                <ScanLine size={18} aria-hidden="true" />
                {guidanceMessage}
              </div>
            )}
          </div>

          <div className="camera-controls" aria-label="摄像头控制">
            <button
              className="icon-command"
              type="button"
              onClick={togglePause}
              disabled={!isCameraOn}
              title={status === 'paused' ? '继续摄像头' : '暂停摄像头'}
            >
              {status === 'paused'
                ? <Play size={20} aria-hidden="true" />
                : <Pause size={20} aria-hidden="true" />}
              <span>{status === 'paused' ? '继续' : '暂停'}</span>
            </button>
            <button
              className="icon-command"
              type="button"
              onClick={stopCamera}
              disabled={!isCameraOn}
              title="关闭摄像头"
            >
              <CircleStop size={20} aria-hidden="true" />
              <span>关闭</span>
            </button>
            <button
              className="button button-primary finish-button"
              type="button"
              onClick={finishTest}
              disabled={!isCameraOn}
            >
              完成测试
            </button>
          </div>

          {mode === 'exercise' && (
            <section className="exercise-panel" aria-label="固定动作训练">
              <div className="exercise-panel-heading">
                <div>
                  <p className="eyebrow">第二周动作计数</p>
                  <h2>完整动作才会计数</h2>
                </div>
                <div className="exercise-switch" role="group" aria-label="选择训练动作">
                  <button
                    type="button"
                    className={exerciseType === 'squat' ? 'is-active' : ''}
                    onClick={() => selectExercise('squat')}
                    disabled={exercise.isTraining}
                  >
                    深蹲
                  </button>
                  <button
                    type="button"
                    className={exerciseType === 'arm-raise' ? 'is-active' : ''}
                    onClick={() => selectExercise('arm-raise')}
                    disabled={exercise.isTraining}
                  >
                    双臂上举
                  </button>
                </div>
              </div>

              <div className="exercise-dashboard">
                <div className="rep-counter">
                  <span><Trophy size={17} aria-hidden="true" />完成次数</span>
                  <strong>{exercise.reps}</strong>
                </div>
                <div className="training-timer">
                  <span><Timer size={17} aria-hidden="true" />训练时间</span>
                  <strong>{formatDuration(exercise.elapsedSeconds)}</strong>
                </div>
                <div className="exercise-feedback" aria-live="polite">
                  <span>{exercise.isTraining ? '实时指导' : '训练准备'}</span>
                  <strong>
                    {exercise.isTraining
                      ? exercise.feedback
                      : '启动摄像头并站稳后开始训练'}
                  </strong>
                  <div className="exercise-progress" aria-hidden="true">
                    <span style={{ width: `${exercise.isTraining ? exercise.progress : 0}%` }} />
                  </div>
                </div>
              </div>

              <div className="exercise-actions">
                {!exercise.isTraining ? (
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={exercise.startTraining}
                    disabled={status !== 'active' || pose.poseStatus !== 'found'}
                  >
                    <Dumbbell size={18} aria-hidden="true" />
                    开始训练
                  </button>
                ) : (
                  <span className={`training-live ${status === 'paused' ? 'is-paused' : ''}`}>
                    <span aria-hidden="true" />
                    {status === 'paused' ? '训练计时已暂停' : '正在识别动作'}
                  </span>
                )}
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={exercise.resetTraining}
                  disabled={!exercise.isTraining && exercise.reps === 0}
                >
                  <RotateCcw size={17} aria-hidden="true" />
                  重置
                </button>
              </div>
            </section>
          )}

          <section className="angle-panel" aria-label="实时关节角度">
            <div className="angle-panel-heading">
              <Activity size={18} aria-hidden="true" />
              <div>
                <strong>实时关节角度</strong>
                <span>角度以摄像头画面中的二维关键点计算</span>
              </div>
            </div>
            <dl className="angle-grid">
              <div><dt>左手肘</dt><dd>{displayAngle(pose.angles.leftElbow)}</dd></div>
              <div><dt>右手肘</dt><dd>{displayAngle(pose.angles.rightElbow)}</dd></div>
              <div><dt>左髋</dt><dd>{displayAngle(pose.angles.leftHip)}</dd></div>
              <div><dt>右髋</dt><dd>{displayAngle(pose.angles.rightHip)}</dd></div>
              <div><dt>左膝</dt><dd>{displayAngle(pose.angles.leftKnee)}</dd></div>
              <div><dt>右膝</dt><dd>{displayAngle(pose.angles.rightKnee)}</dd></div>
              <div><dt>躯干倾斜</dt><dd>{displayAngle(pose.angles.torsoLean)}</dd></div>
            </dl>
          </section>
        </section>

        <aside className="setup-panel">
          <div>
            <p className="eyebrow">LIVE TRACKING</p>
            <h2>识别引擎</h2>
          </div>
          <div className="pose-status-card">
            <span className={`model-indicator model-${pose.poseStatus}`} aria-hidden="true" />
            <div>
              <strong>{poseMessage}</strong>
              <span>
                {pose.selfTestPassed ? '模型自检通过' : '模型自检中'}
                {pose.delegate ? ` · ${pose.delegate}` : ''}
              </span>
            </div>
          </div>
          <dl className="metric-grid">
            <div>
              <dt><ScanLine size={16} />关键点</dt>
              <dd>{pose.keypointCount || '--'}<small>/ 33</small></dd>
            </div>
            <div>
              <dt><Gauge size={16} />识别帧率</dt>
              <dd>{pose.fps || '--'}<small> FPS</small></dd>
            </div>
            <div>
              <dt><Cpu size={16} />平均可见度</dt>
              <dd>{pose.visibility || '--'}<small>%</small></dd>
            </div>
            <div>
              <dt><Clock3 size={16} />单帧耗时</dt>
              <dd>{pose.inferenceMs || '--'}<small> ms</small></dd>
            </div>
          </dl>
          <div>
            <p className="eyebrow">CALIBRATION</p>
            <h2>稳定识别</h2>
          </div>
          <ul className="check-list">
            <li><CheckCircle2 size={19} />让头部、双手和双脚完整入镜</li>
            <li><CheckCircle2 size={19} />与摄像头保持约两到三米距离</li>
            <li><CheckCircle2 size={19} />保持光线充足，避免背光和遮挡</li>
          </ul>
          <div className="info-box">
            <ShieldCheck size={20} aria-hidden="true" />
            <p><strong>隐私说明</strong>当前画面只显示在你的浏览器中，不会保存或上传。</p>
          </div>
          {error && (
            <div className="error-box" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <p><strong>排查建议</strong>检查浏览器权限、Windows隐私设置，并关闭可能占用摄像头的软件。</p>
            </div>
          )}
          {pose.error && (
            <div className="error-box" role="alert">
              <AlertCircle size={20} aria-hidden="true" />
              <p><strong>模型异常</strong>{pose.error}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
