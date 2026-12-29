import { FITNESS_EXERCISES, exerciseWorkLabel } from './fitnessExercises'
import { localDateKey, type WorkoutRecord } from './dailyTraining'
import { dailyRecordStatus, EXERCISE_NAMES, scheduledSeconds, type TrainingSchedule } from './trainingSchedule'

export function recordsCsv(records: WorkoutRecord[]): string {
  const escape = (value: string | number) => `"${String(value).replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`
  return '\uFEFF' + [
    ['日期', '训练状态', '累计时长（秒，含组间休息）', '完成动作组数', '动作次数（含手动修正）', '识别保持时长（秒）', '身体感受'],
    ...records.map((record) => [localDateKey(record.createdAt), dailyRecordStatus(record), record.duration, record.exercises, record.reps, record.holdSeconds ?? 0, record.bodyFeeling]),
  ].map((row) => row.map(escape).join(',')).join('\r\n')
}

export function readableTrainingReport(records: WorkoutRecord[], schedule: TrainingSchedule | null, now = Date.now()): string {
  const lines = ['动见｜我的训练报告', `导出时间：${new Date(now).toLocaleString('zh-CN')}`, '',
    '一、训练概况', `记录天数：${records.length} 天`,
    `累计时长：${Math.floor(records.reduce((sum, record) => sum + record.duration, 0) / 60)} 分钟`,
    '说明：同一天分次训练合并；时长含组间休息，不含暂停。完成组数表示达到次数或保持时长，不代表姿势质量。', '', '二、每日记录']
  if (!records.length) lines.push('暂无训练记录。')
  records.forEach((record) => lines.push(`${localDateKey(record.createdAt)}｜${dailyRecordStatus(record)}`,
    `  时长 ${Math.floor(record.duration / 60)} 分 ${record.duration % 60} 秒｜完成 ${record.exercises} 组｜计次 ${record.reps} 次（含手动修正）｜识别保持 ${record.holdSeconds ?? 0} 秒｜感受：${record.bodyFeeling || '未填写'}`))
  lines.push('', '三、我的训练课表')
  if (!schedule) lines.push('尚未生成课表。')
  schedule?.days.forEach((day) => {
    lines.push(`${day.date}｜${day.kind === 'rest' ? '休息与恢复' : `${day.title}｜${day.rounds} 轮｜约 ${Math.ceil(scheduledSeconds(day) / 60)} 分钟`}`)
    if (day.kind === 'train') day.exercises.forEach((exercise, i) => lines.push(`  ${i + 1}. ${EXERCISE_NAMES[exercise.id]}：每轮 ${exerciseWorkLabel({ ...FITNESS_EXERCISES.find(item => item.id === exercise.id)!, workSeconds: exercise.seconds, targetReps: exercise.reps })}，动作间休息 ${exercise.rest} 秒`))
  })
  lines.push('', '此报告不包含音乐、视频或摄像头画面。完整数据请另外下载“完整备份”。')
  return '\uFEFF' + lines.join('\r\n')
}

export function downloadTrainingFile(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
