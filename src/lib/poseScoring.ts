import type { JointAngles, PoseLandmark } from './poseMath'

const JOINT_POINTS: Record<keyof JointAngles, number[]> = {
  leftElbow: [11, 13, 15], rightElbow: [12, 14, 16],
  leftShoulder: [13, 11, 23], rightShoulder: [14, 12, 24],
  leftHip: [11, 23, 25], rightHip: [12, 24, 26],
  leftKnee: [23, 25, 27], rightKnee: [24, 26, 28], torsoLean: [11, 12, 23, 24],
}

export function jointConfidence(landmarks: PoseLandmark[]) {
  return Object.fromEntries(Object.entries(JOINT_POINTS).map(([key, ids]) => {
    const required = key === 'leftShoulder' || key === 'rightShoulder' ? ids.slice(0, 2) : ids
    return [key, Math.min(...required.map((id) => {
      const point = landmarks[id]
      return point && Number.isFinite(point.x) && Number.isFinite(point.y)
        && point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1
        ? Math.min(point.visibility ?? 1, point.presence ?? 1) : 0
    }))]
  })) as Record<keyof JointAngles, number>
}

// A missing joint is excluded, never interpreted as an incorrect pose.
export function calculateTrackedPoseScore(user: JointAngles, reference: JointAngles,
  userPoints: PoseLandmark[], referencePoints: PoseLandmark[]) {
  return danceMatch({ angles: user, landmarks: userPoints }, { angles: reference, landmarks: referencePoints })
}

export type DancePoseSample = { angles: JointAngles; landmarks: PoseLandmark[]; aspect?: number }

const SEGMENTS = [[11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]]
const mirrorPoint = (id: number) => id % 2 ? id + 1 : id - 1
const closeness = (degrees: number) => 100 * Math.exp(-((Math.max(0, degrees - 6) / 32) ** 2))

// Regional and worst-joint terms stop straight legs or the torso from hiding
// an incorrect arm. Compare signed changes using the SAME mirror mapping.
export function danceMatch(user: DancePoseSample, reference: DancePoseSample,
  previousUser?: DancePoseSample, previousReference?: DancePoseSample) {
  const userPoints = user.landmarks, referencePoints = reference.landmarks
  const uc = jointConfidence(userPoints), rc = jointConfidence(referencePoints)
  const scores = [false, true].map((mirrored) => {
    const groups: number[][] = [[], []]
    let motionError = 0, motionWeight = 0
    const puc = previousUser && jointConfidence(previousUser.landmarks)
    const prc = previousReference && jointConfidence(previousReference.landmarks)
    for (const key of Object.keys(JOINT_WEIGHTS) as (keyof JointAngles)[]) {
      if (key === 'torsoLean') continue
      const refKey = mirrored ? MIRRORED_KEYS[key] : key
      if (Math.min(uc[key], rc[refKey]) < .45) continue
      const upper = key.includes('Elbow') || key.includes('Shoulder')
      groups[upper ? 0 : 1].push(closeness(Math.abs(user.angles[key] - reference.angles[refKey])))
      if (previousUser && previousReference && puc && prc && Math.min(puc[key], prc[refKey]) >= .45) {
        const ud = user.angles[key] - previousUser.angles[key]
        const rd = reference.angles[refKey] - previousReference.angles[refKey]
        // Ignore tracker jitter; penalize wrong direction, missed movement and
        // extra movement rather than granting credit simply for being active.
        const w = Math.max(Math.abs(ud), Math.abs(rd))
        if (w >= 8) {
          motionError += Math.min(1, Math.max(0, Math.abs(ud - rd) - 5) / Math.max(12, Math.abs(rd))) * w
          motionWeight += w
        }
      }
    }
    if (groups[0].length < 2 || groups.flat().length < 3) return null
    const regionScores = groups.filter((group) => group.length).map((group) =>
      .65 * group.reduce((sum, value) => sum + value, 0) / group.length + .35 * Math.min(...group))
    let score = .6 * regionScores.reduce((sum, value) => sum + value, 0) / regionScores.length + .4 * Math.min(...regionScores)
    const directions: number[] = []
    for (const [a, b] of SEGMENTS) {
      const ra = mirrored ? mirrorPoint(a) : a, rb = mirrored ? mirrorPoint(b) : b
      const ids = [[userPoints, a, b], [referencePoints, ra, rb]] as const
      if (!ids.every(([points, first, last]) => [first, last].every((id) => {
        const p = points[id]
        return p && Math.min(p.visibility ?? 1, p.presence ?? 1) >= .45 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1
      }))) continue
      const ux = (userPoints[b].x - userPoints[a].x) * (user.aspect ?? 1)
      const uy = userPoints[b].y - userPoints[a].y
      const rx = (referencePoints[rb].x - referencePoints[ra].x) * (reference.aspect ?? 1) * (mirrored ? -1 : 1)
      const ry = referencePoints[rb].y - referencePoints[ra].y
      const length = Math.hypot(ux, uy) * Math.hypot(rx, ry)
      if (length < .0001) continue
      const degrees = Math.acos(Math.max(-1, Math.min(1, (ux * rx + uy * ry) / length))) * 180 / Math.PI
      directions.push(closeness(degrees))
    }
    if (directions.length) {
      const directionScore = .65 * directions.reduce((sum, value) => sum + value, 0) / directions.length + .35 * Math.min(...directions)
      score = Math.min(score, .6 * score + .4 * directionScore)
    }
    if (motionWeight) score *= 1 - .6 * motionError / motionWeight
    return Math.round(Math.max(0, Math.min(100, score)))
  }).filter((score): score is number => score !== null)
  return scores.length ? Math.max(...scores) : null
}

const JOINT_WEIGHTS: Record<keyof JointAngles, number> = {
  leftElbow: 1.2,
  rightElbow: 1.2,
  leftShoulder: 1.35,
  rightShoulder: 1.35,
  leftHip: 1,
  rightHip: 1,
  leftKnee: 1.15,
  rightKnee: 1.15,
  torsoLean: 0.8,
}

const MIRRORED_KEYS: Record<keyof JointAngles, keyof JointAngles> = {
  leftElbow: 'rightElbow',
  rightElbow: 'leftElbow',
  leftShoulder: 'rightShoulder',
  rightShoulder: 'leftShoulder',
  leftHip: 'rightHip',
  rightHip: 'leftHip',
  leftKnee: 'rightKnee',
  rightKnee: 'leftKnee',
  torsoLean: 'torsoLean',
}

function scoreAngleSet(
  user: JointAngles,
  reference: JointAngles,
  mirrored: boolean,
) {
  let weightedDifference = 0
  let totalWeight = 0

  for (const key of Object.keys(JOINT_WEIGHTS) as (keyof JointAngles)[]) {
    const referenceKey = mirrored ? MIRRORED_KEYS[key] : key
    const weight = JOINT_WEIGHTS[key]
    const difference = Math.abs(user[key] - reference[referenceKey])
    const toleratedDifference = Math.max(0, difference - 10)
    weightedDifference += toleratedDifference * weight
    totalWeight += weight
  }

  const averageDifference = weightedDifference / totalWeight
  return Math.max(0, Math.min(100, Math.round(100 - averageDifference * 0.82)))
}

export function calculatePoseScore(
  user: JointAngles,
  reference: JointAngles,
) {
  return Math.max(
    scoreAngleSet(user, reference, false),
    scoreAngleSet(user, reference, true),
  )
}

export function calculatePoseMotion(
  current: JointAngles,
  previous: JointAngles,
) {
  const keys = Object.keys(JOINT_WEIGHTS) as (keyof JointAngles)[]
  return keys.reduce(
    (total, key) => total + Math.abs(current[key] - previous[key]),
    0,
  ) / keys.length
}
