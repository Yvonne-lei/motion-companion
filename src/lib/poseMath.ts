export type PoseLandmark = {
  x: number
  y: number
  z: number
  visibility?: number
  presence?: number
}

export type PoseGuidance =
  | 'no-pose'
  | 'step-back'
  | 'move-closer'
  | 'move-center'
  | 'ready'

export type JointAngles = {
  leftElbow: number
  rightElbow: number
  leftShoulder: number
  rightShoulder: number
  leftHip: number
  rightHip: number
  leftKnee: number
  rightKnee: number
  torsoLean: number
}

export type PoseAnalysis = {
  angles: JointAngles
  guidance: PoseGuidance
  averageVisibility: number
  isFullBodyVisible: boolean
  bodyCenter: { x: number; y: number }
  bodyScale: number
}

export const POSE_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10],
  [11, 12],
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [29, 31], [27, 31],
  [24, 26], [26, 28], [28, 30], [30, 32], [28, 32],
] as const

const FULL_BODY_LANDMARKS = [11, 12, 15, 16, 23, 24, 25, 26, 27, 28]
const CORE_LANDMARKS = [11, 12]
const VISIBILITY_THRESHOLD = 0.5

function averagePoint(a: PoseLandmark, b: PoseLandmark) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
  }
}

function distance(a: PoseLandmark, b: PoseLandmark) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

function visible(landmark?: PoseLandmark, threshold = VISIBILITY_THRESHOLD) {
  return Boolean(landmark && (landmark.visibility ?? 1) >= threshold)
}

export function calculateAngle(
  first: PoseLandmark,
  middle: PoseLandmark,
  last: PoseLandmark,
) {
  const firstVector = { x: first.x - middle.x, y: first.y - middle.y }
  const lastVector = { x: last.x - middle.x, y: last.y - middle.y }
  const denominator =
    Math.hypot(firstVector.x, firstVector.y) *
    Math.hypot(lastVector.x, lastVector.y)

  if (denominator === 0) return 0

  const cosine =
    (firstVector.x * lastVector.x + firstVector.y * lastVector.y) /
    denominator
  const radians = Math.acos(Math.min(1, Math.max(-1, cosine)))
  return Math.round((radians * 180) / Math.PI)
}

export function smoothLandmarks(
  current: PoseLandmark[],
  previous: PoseLandmark[] | null,
  alpha = 0.58,
) {
  if (!previous || previous.length !== current.length) {
    return current.map((landmark) => ({ ...landmark }))
  }

  return current.map((landmark, index) => {
    const old = previous[index]
    const confidence = landmark.visibility ?? 1
    const effectiveAlpha = confidence < 0.35 ? 0.22 : alpha

    return {
      x: old.x + (landmark.x - old.x) * effectiveAlpha,
      y: old.y + (landmark.y - old.y) * effectiveAlpha,
      z: old.z + (landmark.z - old.z) * effectiveAlpha,
      visibility: landmark.visibility,
      presence: landmark.presence,
    }
  })
}

export function normalizeLandmarks(landmarks: PoseLandmark[]) {
  const leftHip = landmarks[23]
  const rightHip = landmarks[24]
  const leftShoulder = landmarks[11]
  const rightShoulder = landmarks[12]

  if (!leftHip || !rightHip || !leftShoulder || !rightShoulder) {
    return {
      landmarks: landmarks.map((landmark) => ({ ...landmark })),
      center: { x: 0, y: 0 },
      scale: 1,
    }
  }

  const center = averagePoint(leftHip, rightHip)
  const shoulderWidth = distance(leftShoulder, rightShoulder)
  const torsoHeight = distance(
    { ...averagePoint(leftShoulder, rightShoulder), visibility: 1 },
    { ...center, visibility: 1 },
  )
  const scale = Math.max(shoulderWidth, torsoHeight, 0.01)

  return {
    landmarks: landmarks.map((landmark) => ({
      ...landmark,
      x: (landmark.x - center.x) / scale,
      y: (landmark.y - center.y) / scale,
      z: (landmark.z - center.z) / scale,
    })),
    center: { x: center.x, y: center.y },
    scale,
  }
}

function emptyAngles(): JointAngles {
  return {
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
}

export function analyzePose(landmarks: PoseLandmark[], aspect = 1): PoseAnalysis {
  if (landmarks.length < 33 || !CORE_LANDMARKS.every((index) => visible(landmarks[index], 0.3))) {
    return {
      angles: emptyAngles(),
      guidance: 'no-pose',
      averageVisibility: 0,
      isFullBodyVisible: false,
      bodyCenter: { x: 0.5, y: 0.5 },
      bodyScale: 1,
    }
  }

  const normalized = normalizeLandmarks(landmarks)
  // Normalized x/y use different units on a non-square image.
  // Restore pixel proportions before measuring joint angles.
  const geometry = landmarks.map((point) => ({ ...point, x: point.x * aspect }))
  if (![23, 24].every((id) => visible(landmarks[id], .45) && landmarks[id].y > 0 && landmarks[id].y < 1)) {
    const height = Math.max(.15, Math.abs(geometry[11].x - geometry[12].x) * 1.5)
    for (const offset of [0, 1]) geometry[23 + offset] = { ...geometry[11 + offset], y: geometry[11 + offset].y + height }
  }
  const shoulderCenter = averagePoint(landmarks[11], landmarks[12])
  const hipCenter = averagePoint(landmarks[23], landmarks[24])
  const torsoDx = (shoulderCenter.x - hipCenter.x) * aspect
  const torsoDy = hipCenter.y - shoulderCenter.y
  const torsoLean = Math.round(
    Math.abs((Math.atan2(torsoDx, Math.max(torsoDy, 0.001)) * 180) / Math.PI),
  )

  const angles: JointAngles = {
    leftElbow: calculateAngle(geometry[11], geometry[13], geometry[15]),
    rightElbow: calculateAngle(geometry[12], geometry[14], geometry[16]),
    leftShoulder: calculateAngle(geometry[13], geometry[11], geometry[23]),
    rightShoulder: calculateAngle(geometry[14], geometry[12], geometry[24]),
    leftHip: calculateAngle(geometry[11], geometry[23], geometry[25]),
    rightHip: calculateAngle(geometry[12], geometry[24], geometry[26]),
    leftKnee: calculateAngle(geometry[23], geometry[25], geometry[27]),
    rightKnee: calculateAngle(geometry[24], geometry[26], geometry[28]),
    torsoLean,
  }

  const visibleLandmarks = landmarks.filter((landmark) => visible(landmark, 0.1))
  const averageVisibility = visibleLandmarks.length
    ? Math.round(
        (visibleLandmarks.reduce(
          (total, landmark) => total + (landmark.visibility ?? 1),
          0,
        ) /
          visibleLandmarks.length) *
          100,
      )
    : 0

  const isFullBodyVisible = FULL_BODY_LANDMARKS.every((index) =>
    visible(landmarks[index]),
  )
  const bodyCenter = {
    x: (shoulderCenter.x + hipCenter.x) / 2,
    y: (shoulderCenter.y + hipCenter.y) / 2,
  }
  const bodyHeight = visibleLandmarks.length
    ? Math.max(...visibleLandmarks.map((landmark) => landmark.y)) -
      Math.min(...visibleLandmarks.map((landmark) => landmark.y))
    : 0

  let guidance: PoseGuidance = 'ready'
  if (!isFullBodyVisible) guidance = 'step-back'
  else if (bodyHeight < 0.48) guidance = 'move-closer'
  else if (bodyCenter.x < 0.36 || bodyCenter.x > 0.64) guidance = 'move-center'

  return {
    angles,
    guidance,
    averageVisibility,
    isFullBodyVisible,
    bodyCenter,
    bodyScale: normalized.scale,
  }
}
