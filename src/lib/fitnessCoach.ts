import { calculateAngle, type PoseLandmark } from './poseMath'
import type { CoachMode } from './fitnessExercises'

export type CoachState = {
  phase: 'setup' | 'ready' | 'active'; reps: number; validSeconds: number
  candidate: string; candidateSince: number; cycleSince: number; lastTimestamp: number; lastRepAt: number
  lastSide: string; activeSide: string; issue: string; issueSince: number
  feedback: string; warning: boolean; tracking: boolean
  squatBaseline: { hipY: number; shoulderY: number; ankleY: number; kneeY: number; leg: number } | null
}
export function createCoachState(): CoachState {
  return { phase: 'setup', reps: 0, validSeconds: 0, candidate: '', candidateSince: 0, cycleSince: 0,
    lastTimestamp: 0, lastRepAt: 0, lastSide: '', activeSide: '', issue: '', issueSince: 0,
    feedback: '调整机位，让动作所需的关节清晰入镜', warning: false, tracking: false, squatBaseline: null }
}
type Sample = { landmarks: PoseLandmark[]; timestamp: number; aspect?: number; poseReady: boolean }

function blocked(state: CoachState, message: string, now: number, isPoseIssue = false): CoachState {
  const since = state.issue === message ? state.issueSince : now
  return { ...state, phase: 'setup', candidate: '', activeSide: '', lastTimestamp: now,
    issue: message, issueSince: since, tracking: false,
    feedback: isPoseIssue || now - since >= 550 ? message : state.feedback,
    warning: !isPoseIssue && now - since >= 550 }
}

export function updateFitnessCoach(mode: CoachMode, previous: CoachState, sample: Sample): CoachState {
  const { timestamp: now } = sample
  const points = sample.landmarks.map((point) => ({ ...point, x: point.x * (sample.aspect ?? 1) }))
  let state = previous.lastTimestamp && now - previous.lastTimestamp > 700
    ? { ...previous, phase: 'setup' as const, candidate: '', activeSide: '', tracking: false } : previous
  const raw = sample.landmarks
  const usable = (id: number) => {
    const point = raw[id]
    return point && Number.isFinite(point.x) && Number.isFinite(point.y)
      && (point.visibility ?? 1) >= .35 && (point.presence ?? 1) >= .35
      && point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1
  }
  const armsOnly = mode === 'arm-raise' || mode === 'lateral-raise' || mode === 'curl'
  if (!sample.poseReady || points.length < 33 || ![11, 12].some(usable)
    || (!armsOnly && ![23, 24].some(usable)))
    return blocked(state, '暂时看不清身体，请调整机位；当前不计次', now, true)

  // The waist may be outside an upper-body crop. Use a vertical torso axis
  // for shoulder angles rather than requiring invisible hips or feet.
  if (armsOnly && ![23, 24].every(usable)) {
    const height = Math.max(.15, Math.abs(points[11].x - points[12].x) * 1.5)
    for (const offset of [0, 1]) points[23 + offset] = { ...points[11 + offset], y: points[11 + offset].y + height }
  }

  const torso = Math.max(.05, Math.hypot((points[11].x + points[12].x - points[23].x - points[24].x) / 2,
    (points[11].y + points[12].y - points[23].y - points[24].y) / 2))
  const centerShoulder = { x: (points[11].x + points[12].x) / 2, y: (points[11].y + points[12].y) / 2 }
  const centerHip = { x: (points[23].x + points[24].x) / 2, y: (points[23].y + points[24].y) / 2 }
  const lean = Math.abs(Math.atan2(centerShoulder.x - centerHip.x, centerHip.y - centerShoulder.y) * 180 / Math.PI)
  const angle = (a: number, b: number, c: number) => calculateAngle(points[a], points[b], points[c])
  const sideIds = mode === 'squat' || mode === 'bridge' ? [11, 23, 25] : mode === 'plank' ? [11, 23, 25, 27]
    : mode === 'pushup' ? [11, 13, 15] : [11, 13, 15]
  const sideQuality = (offset: number) => Math.min(...sideIds.map((id) => usable(id + offset) ? raw[id + offset].visibility ?? 1 : 0))
  const side = sideQuality(0) >= sideQuality(1) ? 0 : 1
  const shoulder = 11 + side, elbow = 13 + side, wrist = 15 + side, hip = 23 + side, knee = 25 + side, ankle = 27 + side
  const floor = mode === 'bridge' || mode === 'plank'
  const required = mode === 'squat' ? [shoulder, hip, knee]
    : mode === 'high-knees' || mode === 'side-leg-raise' ? [23, 24, 25, 26, 27, 28]
    : mode === 'bridge' ? [shoulder, hip, knee] : mode === 'plank' ? [shoulder, hip, knee, ankle]
      : mode === 'pushup' ? [shoulder, elbow, wrist] : [shoulder, elbow, wrist]
  if (!required.every(usable)) {
    const names: Record<number, string> = { 11: '左肩', 12: '右肩', 13: '左肘', 14: '右肘', 15: '左手腕', 16: '右手腕', 23: '左髋', 24: '右髋', 25: '左膝', 26: '右膝', 27: '左脚踝', 28: '右脚踝' }
    const missing = required.filter((id) => !usable(id)).slice(0, 2).map((id) => names[id]).join('、')
    return blocked(state, `暂时看不清${missing}，请调整角度或光线${armsOnly ? '；不用拍到腿脚' : ''}`, now, true)
  }
  if ((floor || mode === 'pushup') && Math.abs(points[11].x - points[12].x) / torso > .7)
    return blocked(state, '请改用侧面机位，让身体轮廓更清楚', now, true)
  if (floor && Math.abs(points[shoulder].x - points[hip].x) < Math.abs(points[shoulder].y - points[hip].y) * .65)
    return blocked(state, '请在侧面机位做垫上动作，肩膀和髋部都要入镜', now, true)
  if (!floor && mode !== 'pushup' && lean > (mode === 'squat' ? 75 : 60))
    return blocked(state, mode === 'squat' ? '当前训练是深蹲，请先回到站姿' : '当前是站姿动作，请先站稳；练垫上动作请切换对应动作', now)

  let atBase = false, atPeak = false, movingSide = '', tip = '', issue = ''
  // One clearly visible arm can supply the cycle when the other is occluded.
  // Form feedback remains separate from the count.
  const leftArmVisible = [11, 13, 15].every(usable), rightArmVisible = [12, 14, 16].every(usable)
  const selectedShoulder = angle(elbow, shoulder, hip), selectedElbow = angle(shoulder, elbow, wrist)
  const leftShoulder = leftArmVisible ? angle(13, 11, 23) : selectedShoulder
  const rightShoulder = rightArmVisible ? angle(14, 12, 24) : selectedShoulder
  const leftElbow = leftArmVisible ? angle(11, 13, 15) : selectedElbow
  const rightElbow = rightArmVisible ? angle(12, 14, 16) : selectedElbow
  if (mode === 'arm-raise' || mode === 'lateral-raise') {
    const shoulders = (leftShoulder + rightShoulder) / 2
    atBase = shoulders < 45
    atPeak = mode === 'arm-raise' ? Math.min(leftShoulder, rightShoulder) >= 110 : Math.min(leftShoulder, rightShoulder) >= 50
    if (Math.abs(leftShoulder - rightShoulder) > 30) issue = '两只手臂尽量同步，先放下再一起抬起'
    else if (shoulders > 45 && Math.min(leftElbow, rightElbow) < 140) issue = '手肘稍微伸展一些，再慢慢抬起'
    else if (mode === 'lateral-raise' && shoulders > 115) issue = '抬到肩膀附近就好，不用继续举高'
    tip = mode === 'arm-raise' ? '双手从两侧举向头顶，再慢慢放下' : '双手抬至接近肩高，再慢慢放下'
  } else if (mode === 'curl') {
    atBase = Math.min(leftElbow, rightElbow) > 130
    atPeak = Math.max(leftElbow, rightElbow) < 100
    if (Math.max(leftShoulder, rightShoulder) > 35) issue = '上臂靠近身体，主要移动前臂'
    else if (Math.abs(leftElbow - rightElbow) > 35) issue = '双臂慢慢同步，不需要赶速度'
    tip = '上臂靠近身体，弯肘后控制放下'
  } else if (mode === 'squat') {
    const knees = angle(hip, knee, ankle)
    // Front views can project a bent knee almost straight. Also measure a
    // complete hip descent/return relative to the user's standing leg length.
    let baseline = state.squatBaseline
    if (state.phase === 'setup' && (!usable(ankle) || knees >= 145) && !baseline) {
      baseline = { hipY: points[hip].y, shoulderY: points[shoulder].y, ankleY: points[ankle].y, kneeY: points[knee].y,
        leg: Math.max(.1, usable(ankle) ? points[ankle].y - points[hip].y : (points[knee].y - points[hip].y) * 2) }
      state = { ...state, squatBaseline: baseline }
    }
    const descent = baseline ? (points[hip].y - baseline.hipY) / baseline.leg : 0
    const shoulderDescent = baseline ? (points[shoulder].y - baseline.shoulderY) / baseline.leg : 0
    const anchorDescent = baseline ? (usable(ankle) ? points[ankle].y - baseline.ankleY : points[knee].y - baseline.kneeY) / baseline.leg : 0
    const feetStable = baseline ? Math.abs(anchorDescent) < .22 : false
    atBase = (!usable(ankle) || knees >= 145) && (!baseline || descent < .12)
    atPeak = (usable(ankle) && knees <= 138) || (descent >= .16 && shoulderDescent > .06 && descent - anchorDescent >= .10 && feetStable)
    if (usable(25) && usable(26) && usable(27) && usable(28) && Math.abs(angle(23, 25, 27) - angle(24, 26, 28)) > 35) issue = '左右腿尽量均匀发力，保持身体稳定'
    tip = '在舒适范围内屈膝，再平稳站直；侧前方机位更容易识别'
  } else if (mode === 'pushup') {
    const bend = angle(shoulder, elbow, wrist)
    atBase = bend > 135; atPeak = bend < 122
    if (usable(hip) && usable(ankle) && angle(shoulder, hip, ankle) < 155) issue = '肩、髋和脚踝尽量保持一条直线'
    tip = '保持身体稳定，屈肘靠近墙面后再推回'
  } else if (mode === 'bridge') {
    const bend = angle(shoulder, hip, knee)
    atBase = bend < 148; atPeak = bend > 155
    if (usable(ankle) && angle(hip, knee, ankle) > 145) issue = '先屈膝踩稳脚掌，再做臀桥'
    tip = '收紧臀部抬髋，再控制落下'
  } else if (mode === 'plank') {
    const bodyAngle = angle(shoulder, hip, ankle)
    const dx = points[ankle].x - points[shoulder].x
    if (Math.abs(dx) < Math.abs(points[ankle].y - points[shoulder].y) * 1.5)
      return blocked(state, '请在侧面机位撑地，让肩、髋、脚踝都看清', now, true)
    if (bodyAngle < 155) {
      const expectedY = points[shoulder].y + (points[ankle].y - points[shoulder].y) * (points[hip].x - points[shoulder].x) / dx
      issue = points[hip].y > expectedY ? '髋部稍微抬高，让身体接近一条直线' : '髋部稍微放低，让身体接近一条直线'
    }
    if (issue) return blocked(state, issue, now)
    const dt = state.tracking ? Math.min(.25, Math.max(0, (now - state.lastTimestamp) / 1000)) : 0
    return { ...state, lastTimestamp: now, tracking: true, warning: false, issue: '',
      validSeconds: state.validSeconds + dt, feedback: '身体线条保持稳定，继续均匀呼吸', phase: 'ready' }
  } else {
    const left = mode === 'high-knees' ? (points[23].y - points[25].y) / torso : (points[23].x - points[27].x) / torso
    const right = mode === 'high-knees' ? (points[24].y - points[26].y) / torso : (points[28].x - points[24].x) / torso
    const threshold = mode === 'high-knees' ? -.45 : .45
    atBase = Math.max(left, right) < (mode === 'high-knees' ? -.60 : .28)
    atPeak = Math.max(left, right) > threshold && Math.min(left, right) < threshold
    movingSide = left > right ? 'left' : 'right'
    if (mode === 'side-leg-raise' && Math.min(angle(23, 25, 27), angle(24, 26, 28)) < 145) issue = '腿部尽量自然伸展，先站稳再侧抬'
    tip = mode === 'high-knees' ? '左右交替抬膝，再把脚轻轻放回' : '左右交替向侧方抬腿，再控制收回'
  }
  // Form feedback and rep recognition are separate. A completed cycle can
  // count without claiming it was standard. Plank still requires a stable line.
  const issueSince = issue && state.issue === issue ? state.issueSince : now
  const warning = Boolean(issue) && now - issueSince >= 550
  state = { ...state, lastTimestamp: now, tracking: true, warning, issue, issueSince, feedback: warning ? issue : tip }
  const candidate = atBase ? 'base' : atPeak ? `peak-${movingSide}` : ''
  const candidateSince = candidate === state.candidate ? state.candidateSince : now
  state = { ...state, candidate, candidateSince }
  const stable = candidate !== '' && now - candidateSince >= 60
  if (state.phase === 'setup') {
    if (stable && atBase) return { ...state, phase: 'ready', feedback: '准备好了，可以开始动作' }
    return { ...state, feedback: warning ? issue : '先回到起始姿势，稳定一下再开始' }
  }
  if (state.phase === 'ready' && atPeak && stable) {
    if (movingSide && movingSide === state.lastSide) return { ...state, feedback: '这一侧完成了，下一次换另一侧', warning: true }
    return { ...state, phase: 'active', cycleSince: now, activeSide: movingSide, feedback: warning ? issue : '已识别动作，慢慢回到起始姿势' }
  }
  // Alternating knees can move directly from one raised side to the other
  // without a frame where both legs are completely down.
  if (mode === 'high-knees' && state.phase === 'active' && stable && atPeak
    && movingSide !== state.activeSide && now - state.cycleSince >= 250 && now - state.lastRepAt >= 400)
    return { ...state, reps: state.reps + 1, lastRepAt: now, lastSide: state.activeSide,
      activeSide: movingSide, cycleSince: now, feedback: warning ? issue : '已计一次，继续左右交替' }
  if (state.phase === 'active' && stable && atBase && now - state.cycleSince >= 220 && now - state.lastRepAt >= 450)
    return { ...state, phase: 'ready', reps: state.reps + 1, lastRepAt: now, lastSide: state.activeSide,
      feedback: warning ? `已计一次。${issue}` : '完成一次，继续保持平稳' }
  return state.phase === 'active' ? { ...state, feedback: warning ? issue : '慢慢还原，回到起始姿势再计一次' } : state
}
