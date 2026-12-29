import type { JointAngles } from './poseMath'

export type ExerciseType = 'squat' | 'arm-raise'

export type ExercisePhase =
  | 'setup'
  | 'standing'
  | 'descending'
  | 'bottom'
  | 'rising'
  | 'lowered'
  | 'raising'
  | 'raised'
  | 'lowering'

export type ExerciseTrackerState = {
  phase: ExercisePhase
  reps: number
  stableFrames: number
  lastRepAt: number
  feedback: string
  progress: number
}

type ExerciseSample = {
  angles: JointAngles
  poseReady: boolean
  timestamp: number
}

const REQUIRED_STABLE_FRAMES = 3
const REP_COOLDOWN_MS = 650

export function createExerciseTrackerState(): ExerciseTrackerState {
  return {
    phase: 'setup',
    reps: 0,
    stableFrames: 0,
    lastRepAt: 0,
    feedback: '站稳并让全身进入画面',
    progress: 0,
  }
}

function average(first: number, second: number) {
  return (first + second) / 2
}

function nextStableFrames(condition: boolean, current: number) {
  return condition ? current + 1 : 0
}

function updateSquat(
  state: ExerciseTrackerState,
  sample: ExerciseSample,
): ExerciseTrackerState {
  const { angles, timestamp } = sample
  const knee = average(angles.leftKnee, angles.rightKnee)
  const hip = average(angles.leftHip, angles.rightHip)
  const standing = knee >= 155 && hip >= 140
  const atBottom = knee <= 115 && hip <= 135
  const kneesUneven = Math.abs(angles.leftKnee - angles.rightKnee) > 24

  if (angles.torsoLean > 30) {
    return {
      ...state,
      stableFrames: 0,
      feedback: '躯干倾斜较大，请抬头挺胸',
    }
  }

  if (kneesUneven) {
    return {
      ...state,
      stableFrames: 0,
      feedback: '左右腿角度差较大，请均匀发力',
    }
  }

  if (state.phase === 'setup') {
    const stableFrames = nextStableFrames(standing, state.stableFrames)
    return {
      ...state,
      phase: stableFrames >= REQUIRED_STABLE_FRAMES ? 'standing' : 'setup',
      stableFrames,
      feedback: standing ? '准备完成，保持站立' : '请先站直',
      progress: standing ? 5 : 0,
    }
  }

  if (state.phase === 'standing') {
    if (knee < 148) {
      return {
        ...state,
        phase: 'descending',
        stableFrames: 0,
        feedback: '缓慢屈膝下蹲',
        progress: 25,
      }
    }
    return { ...state, feedback: '开始下蹲', progress: 10 }
  }

  if (state.phase === 'descending') {
    const stableFrames = nextStableFrames(atBottom, state.stableFrames)
    if (stableFrames >= 2) {
      return {
        ...state,
        phase: 'bottom',
        stableFrames: 0,
        feedback: '深度合格，向上站起',
        progress: 60,
      }
    }
    if (standing) {
      return {
        ...state,
        phase: 'standing',
        stableFrames: 0,
        feedback: '下蹲深度不足，再试一次',
        progress: 10,
      }
    }
    return {
      ...state,
      stableFrames,
      feedback: knee > 125 ? '继续下蹲，膝盖再弯一些' : '保持最低点',
      progress: Math.min(55, Math.max(25, Math.round(70 - knee / 3))),
    }
  }

  if (state.phase === 'bottom') {
    if (knee > 122) {
      return {
        ...state,
        phase: 'rising',
        stableFrames: 0,
        feedback: '向上站起并伸直双腿',
        progress: 70,
      }
    }
    return { ...state, feedback: '现在向上站起', progress: 60 }
  }

  const stableFrames = nextStableFrames(standing, state.stableFrames)
  if (
    stableFrames >= REQUIRED_STABLE_FRAMES &&
    timestamp - state.lastRepAt >= REP_COOLDOWN_MS
  ) {
    return {
      ...state,
      phase: 'standing',
      reps: state.reps + 1,
      stableFrames: 0,
      lastRepAt: timestamp,
      feedback: '完成一次，继续保持',
      progress: 100,
    }
  }

  if (atBottom) {
    return {
      ...state,
      phase: 'bottom',
      stableFrames: 0,
      feedback: '保持控制，再次向上',
      progress: 60,
    }
  }

  return {
    ...state,
    stableFrames,
    feedback: '继续站直双腿',
    progress: Math.min(95, Math.max(70, Math.round(knee / 1.8))),
  }
}

function updateArmRaise(
  state: ExerciseTrackerState,
  sample: ExerciseSample,
): ExerciseTrackerState {
  const { angles, timestamp } = sample
  const shoulder = average(angles.leftShoulder, angles.rightShoulder)
  const elbowsStraight = angles.leftElbow >= 145 && angles.rightElbow >= 145
  const lowered = shoulder <= 35
  const raised = shoulder >= 145 && elbowsStraight
  const armsUneven =
    Math.abs(angles.leftShoulder - angles.rightShoulder) > 28

  if (armsUneven) {
    return {
      ...state,
      stableFrames: 0,
      feedback: '左右手臂高度不同，请同步抬起',
    }
  }

  if (state.phase === 'setup') {
    const stableFrames = nextStableFrames(lowered, state.stableFrames)
    return {
      ...state,
      phase: stableFrames >= REQUIRED_STABLE_FRAMES ? 'lowered' : 'setup',
      stableFrames,
      feedback: lowered ? '准备完成，双臂放在身体两侧' : '请先放下双臂',
      progress: lowered ? 5 : 0,
    }
  }

  if (state.phase === 'lowered') {
    if (shoulder > 45) {
      return {
        ...state,
        phase: 'raising',
        stableFrames: 0,
        feedback: '双臂同步向上举',
        progress: 25,
      }
    }
    return { ...state, feedback: '开始举起双臂', progress: 10 }
  }

  if (state.phase === 'raising') {
    const stableFrames = nextStableFrames(raised, state.stableFrames)
    if (stableFrames >= 2) {
      return {
        ...state,
        phase: 'raised',
        stableFrames: 0,
        feedback: '已举过头顶，缓慢放下',
        progress: 60,
      }
    }
    if (lowered) {
      return {
        ...state,
        phase: 'lowered',
        stableFrames: 0,
        feedback: '上举高度不足，再试一次',
        progress: 10,
      }
    }
    return {
      ...state,
      stableFrames,
      feedback: elbowsStraight ? '继续举高双臂' : '请尽量伸直手肘',
      progress: Math.min(55, Math.max(25, Math.round(shoulder / 3))),
    }
  }

  if (state.phase === 'raised') {
    if (shoulder < 135) {
      return {
        ...state,
        phase: 'lowering',
        stableFrames: 0,
        feedback: '控制速度，将双臂放回身体两侧',
        progress: 70,
      }
    }
    return { ...state, feedback: '现在缓慢放下双臂', progress: 60 }
  }

  const stableFrames = nextStableFrames(lowered, state.stableFrames)
  if (
    stableFrames >= REQUIRED_STABLE_FRAMES &&
    timestamp - state.lastRepAt >= REP_COOLDOWN_MS
  ) {
    return {
      ...state,
      phase: 'lowered',
      reps: state.reps + 1,
      stableFrames: 0,
      lastRepAt: timestamp,
      feedback: '完成一次，继续保持',
      progress: 100,
    }
  }

  if (raised) {
    return {
      ...state,
      phase: 'raised',
      stableFrames: 0,
      feedback: '保持控制，再次放下',
      progress: 60,
    }
  }

  return {
    ...state,
    stableFrames,
    feedback: '继续放下双臂',
    progress: Math.min(95, Math.max(70, Math.round(100 - shoulder / 2))),
  }
}

export function updateExerciseTracker(
  type: ExerciseType,
  state: ExerciseTrackerState,
  sample: ExerciseSample,
): ExerciseTrackerState {
  if (!sample.poseReady) {
    return {
      ...state,
      stableFrames: 0,
      feedback: '请先让全身稳定进入画面',
    }
  }

  return type === 'squat'
    ? updateSquat(state, sample)
    : updateArmRaise(state, sample)
}
