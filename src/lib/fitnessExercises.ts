export type Equipment = 'dumbbell' | 'band'
export type CoachMode = 'squat' | 'arm-raise' | 'lateral-raise' | 'side-leg-raise' | 'curl' | 'high-knees' | 'pushup' | 'bridge' | 'plank'
export type ExerciseId = 'squat' | 'bridge' | 'wall-pushup' | 'plank' | 'high-knees'
  | 'arm-raise' | 'lateral-raise' | 'side-leg-raise' | 'dumbbell-curl' | 'band-curl' | 'dumbbell-lateral' | 'dumbbell-squat'

export type FitnessExercise = {
  id: ExerciseId; name: string; focus: string; sets: number; rest: number; workSeconds: number; calories: number
  requirement: string; mistake: string; equipment?: Equipment; coach: CoachMode; view: string; countLabel: string; targetReps?: number
}

export const FITNESS_EXERCISES: FitnessExercise[] = [
  { id: 'squat', name: '徒手深蹲', focus: '腿部与臀部', coach: 'squat', view: '侧前方约45°，肩、髋和膝盖入镜即可', countLabel: '站起算1次', sets: 2, rest: 25, workSeconds: 25, calories: 0,
    requirement: '双脚自然分开，髋部向后坐，在舒适范围内屈膝，再平稳站直。', mistake: '避免左右腿明显不对称；不要为了深度勉强下蹲。' },
  { id: 'bridge', name: '臀桥', focus: '臀部与核心', coach: 'bridge', view: '侧面拍摄，肩膀、髋部和膝盖完整入镜', countLabel: '抬髋再落下算1次', sets: 2, rest: 25, workSeconds: 25, calories: 0,
    requirement: '仰卧屈膝，脚掌踩稳，收紧臀部抬髋，肩、髋、膝接近直线后控制落下。', mistake: '不要过度顶腰；让膝盖保持稳定。' },
  { id: 'wall-pushup', name: '靠墙俯卧撑', focus: '胸部与手臂', coach: 'pushup', view: '侧面拍摄，肩、肘和手腕入镜；拍到躯干更便于姿势提醒', countLabel: '屈肘后推回算1次', sets: 2, rest: 25, workSeconds: 25, calories: 0,
    requirement: '双手撑墙，身体保持一条直线，屈肘靠近墙面，再缓慢推回。', mistake: '避免塌腰；不要只移动头部。' },
  { id: 'plank', name: '平板支撑', focus: '核心稳定', coach: 'plank', view: '侧面拍摄，肩、髋、脚踝都要看清', countLabel: '累计保持秒数', sets: 2, rest: 25, workSeconds: 20, calories: 0,
    requirement: '前臂撑地，肩、髋和脚踝接近一条直线，腹部收紧并均匀呼吸。', mistake: '避免塌腰或抬臀过高，不要憋气。' },
  { id: 'high-knees', name: '原地高抬腿', focus: '心肺与下肢', coach: 'high-knees', view: '正面拍摄，髋、膝和双脚完整入镜', countLabel: '左右各抬一次分别计数', sets: 2, rest: 25, workSeconds: 25, calories: 0,
    requirement: '身体直立，左右交替抬膝，轻柔落地；可以用慢速抬膝代替跑跳。', mistake: '避免明显向后仰；左右交替，不要只抬同一侧。' },
  { id: 'arm-raise', name: '站姿双臂上举', focus: '肩部与上肢', coach: 'arm-raise', view: '正面拍摄，双手举过头顶时仍在画面内', countLabel: '举起再放下算1次', sets: 2, rest: 20, workSeconds: 25, calories: 0,
    requirement: '从双手自然下垂开始，双臂从身体两侧举到头顶附近，再慢慢放回。', mistake: '避免明显侧歪，双臂尽量同步；不勉强追求高度。' },
  { id: 'lateral-raise', name: '徒手侧平举', focus: '肩部与上肢', coach: 'lateral-raise', view: '正面拍摄，左右手腕和手肘都入镜', countLabel: '抬至肩高再放下算1次', sets: 2, rest: 20, workSeconds: 25, calories: 0,
    requirement: '双臂自然放下，向两侧抬至接近肩高，停稳后缓慢放下。', mistake: '不要把手抬得明显高于肩膀，保持身体稳定。' },
  { id: 'side-leg-raise', name: '站姿交替侧抬腿', focus: '臀部与下肢', coach: 'side-leg-raise', view: '正面拍摄，髋、膝、脚踝入镜', countLabel: '单侧抬起再收回算1次', sets: 2, rest: 25, workSeconds: 25, calories: 0,
    requirement: '站稳，左右腿交替向侧方小幅抬起，再控制收回；需要时轻扶稳固支撑物。', mistake: '避免为了抬高腿而侧倒身体，保持动作缓慢。' },
  { id: 'dumbbell-curl', name: '哑铃双臂弯举', focus: '手臂', equipment: 'dumbbell', coach: 'curl', view: '正面或略侧面，上臂、手肘和手腕清晰入镜', countLabel: '双臂弯起再放下算1次', sets: 2, rest: 30, workSeconds: 25, calories: 0,
    requirement: '选择容易控制的轻哑铃，上臂贴近身体，弯肘抬起后缓慢放下。', mistake: '避免甩动身体借力，上臂不要明显抬起。' },
  { id: 'band-curl', name: '弹力带双臂弯举', focus: '手臂', equipment: 'band', coach: 'curl', view: '正面或略侧面，手肘与手腕清晰入镜', countLabel: '双臂弯起再放下算1次', sets: 2, rest: 30, workSeconds: 25, calories: 0,
    requirement: '确认弹力带完好，双脚踩稳中段，双手握带，上臂靠近身体，弯肘后缓慢还原。', mistake: '不要松手回弹或甩动身体；阻力过大时换轻一些。' },
  { id: 'dumbbell-lateral', name: '轻哑铃侧平举', focus: '肩部', equipment: 'dumbbell', coach: 'lateral-raise', view: '正面拍摄，双侧肩、肘、腕完整入镜', countLabel: '抬至肩高再放下算1次', sets: 2, rest: 30, workSeconds: 25, calories: 0,
    requirement: '用容易控制的轻哑铃，手肘微屈，抬至接近肩高，再缓慢放回。', mistake: '不要借力甩动或抬过肩高；不适时停止。' },
  { id: 'dumbbell-squat', name: '轻哑铃深蹲', focus: '腿部与臀部', equipment: 'dumbbell', coach: 'squat', view: '侧前方约45°，肩、髋和膝盖入镜即可', countLabel: '站起算1次', sets: 2, rest: 30, workSeconds: 25, calories: 0,
    requirement: '能稳定完成徒手深蹲后，双手持轻哑铃自然下垂，控制下蹲并平稳站起。', mistake: '不要用过重哑铃；保持左右发力均匀。' },
]

export function availableExercises(equipment: Equipment[]) {
  return FITNESS_EXERCISES.filter((exercise) => !exercise.equipment || equipment.includes(exercise.equipment))
}

export type TrainingLevel = '入门' | '有一些基础' | '经常运动'
export const ROUND_REST_SECONDS = 60

// Product starting targets, not exact exercise-specific clinical prescriptions.
// Loaded strength stays around 8–12; higher bodyweight targets emphasize endurance.
export function recommendedExerciseVolume(exercise: Pick<FitnessExercise, 'coach' | 'equipment'>, level: string = '入门') {
  const index = level === '经常运动' ? 2 : level === '有一些基础' ? 1 : 0
  const targets: Record<CoachMode, number[]> = {
    squat: [12, 15, 20], bridge: [12, 15, 20], pushup: [12, 15, 20],
    'arm-raise': [12, 15, 20], 'lateral-raise': [12, 15, 20],
    curl: [10, 12, 12], 'side-leg-raise': [20, 24, 30],
    'high-knees': [40, 50, 60], plank: [0, 0, 0],
  }
  return {
    reps: exercise.equipment ? [10, 12, 12][index] : targets[exercise.coach][index],
    seconds: exercise.coach === 'plank' ? [20, 30, 40][index] : 25,
    rounds: index === 0 ? 2 : 3,
    rest: 60,
  }
}

export function exerciseTargetReps(exercise: Pick<FitnessExercise, 'coach' | 'workSeconds' | 'targetReps' | 'equipment'>, factor = 1) {
  if (exercise.coach === 'plank') return 0
  return Math.max(1, Math.min(100, Math.round((exercise.targetReps ?? recommendedExerciseVolume(exercise).reps) * factor)))
}

export function exerciseWorkLabel(exercise: Pick<FitnessExercise, 'coach' | 'workSeconds' | 'targetReps' | 'equipment'>, factor = 1) {
  return exercise.coach === 'plank' ? `保持 ${Math.max(15, Math.round(exercise.workSeconds * factor))} 秒` : `${exerciseTargetReps(exercise, factor)} 次`
}
