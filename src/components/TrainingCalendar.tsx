import { useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays, Plus, Trash2 } from 'lucide-react'
import { localDateKey, type WorkoutRecord } from '../lib/dailyTraining'
import { dailyRecordStatus, EXERCISE_NAMES, scheduledSeconds, type ExerciseId, type TrainingDay, type TrainingSchedule } from '../lib/trainingSchedule'
import { availableExercises, FITNESS_EXERCISES, exerciseTargetReps, ROUND_REST_SECONDS, type Equipment } from '../lib/fitnessExercises'

type Props = { schedule: TrainingSchedule; records: WorkoutRecord[]; onChange: (schedule: TrainingSchedule) => void; onBack: () => void; equipment: Equipment[] }

export function TrainingCalendar({ schedule, records, onChange, onBack, equipment }: Props) {
  const available = availableExercises(equipment)
  const today = localDateKey()
  const todayIndex = schedule.days.findIndex((day) => day.date === today)
  const [week, setWeek] = useState(Math.max(0, Math.floor(todayIndex / 7)))
  const [selectedDate, setSelectedDate] = useState(todayIndex >= 0 ? today : schedule.startDate)
  const [notice, setNotice] = useState('')
  const day = schedule.days.find((item) => item.date === selectedDate) ?? schedule.days[0]
  const past = day.date < today
  const record = records.find((item) => localDateKey(item.createdAt) === day.date)
  const changeDay = (next: TrainingDay) => {
    onChange({ ...schedule, days: schedule.days.map((item) => item.date === next.date ? next : item) })
    setNotice('已自动保存，训练时会使用这天的安排。')
  }
  const changeExercise = (index: number, values: Partial<TrainingDay['exercises'][number]>) =>
    changeDay({ ...day, exercises: day.exercises.map((exercise, i) => i === index ? { ...exercise, ...values } : exercise) })

  return <section className="fitness-screen training-calendar">
    <button type="button" className="fitness-text-back" onClick={onBack}><ArrowLeft size={17} /> 返回今日训练</button>
    <div className="fitness-screen-heading"><span><CalendarDays size={16} /> MY TRAINING PLAN</span><h1>我的训练课表</h1><p>先看一周，再按自己的时间调整。今天和未来的安排都可以修改。</p></div>
    <div className="calendar-week-nav">
      <button type="button" aria-label="上一周" disabled={week === 0} onClick={() => setWeek(week - 1)}><ArrowLeft size={18} /></button>
      <strong>第 {week + 1} 周 <small> / 共 {schedule.weeks} 周</small></strong>
      <button type="button" aria-label="下一周" disabled={week >= schedule.weeks - 1} onClick={() => setWeek(week + 1)}><ArrowRight size={18} /></button>
    </div>
    <div className="calendar-days">
      {schedule.days.slice(week * 7, week * 7 + 7).map((item) => {
        const entry = records.find((value) => localDateKey(value.createdAt) === item.date)
        const date = new Date(item.date + 'T12:00:00')
        return <button type="button" key={item.date} className={`${item.date === selectedDate ? 'is-selected' : ''} ${item.kind === 'rest' ? 'is-rest' : ''}`} aria-pressed={item.date === selectedDate} onClick={() => { setSelectedDate(item.date); setNotice('') }}>
          <small>{date.toLocaleDateString('zh-CN', { weekday: 'short' })}{item.date === today ? ' · 今天' : ''}</small>
          <strong>{date.getMonth() + 1}/{date.getDate()}</strong><span>{item.title}</span>
          <small>{entry ? entry.completed ? '已完成安排' : '已练一部分' : item.kind === 'rest' ? '休息日' : `${item.rounds} 轮 · 约 ${Math.ceil(scheduledSeconds(item) / 60)} 分钟`}</small>
        </button>
      })}
    </div>
    <section className="calendar-editor" aria-label="调整当天安排">
      <div className="calendar-editor-heading"><div><small>{day.date}{day.date === today ? ' · 今天' : ''}</small><h2>{day.title}</h2></div><strong>{day.kind === 'rest' ? '恢复时间' : `约 ${Math.ceil(scheduledSeconds(day) / 60)} 分钟`}</strong></div>
      {record && <p className="calendar-record-note">{dailyRecordStatus(record)} · 累计 {Math.floor(record.duration / 60)} 分 {record.duration % 60} 秒。调整课表不会改变已保存的记录。</p>}
      {past && <p>这一天已经过去，保留当时的安排供你查看。</p>}
      <fieldset disabled={past}>
        <div className="calendar-controls">
          <label>这天的安排<select value={day.kind} onChange={(event) => {
            const kind = event.target.value as TrainingDay['kind']
            changeDay({ ...day, kind, title: kind === 'rest' ? '休息与恢复' : '自选训练', rounds: kind === 'rest' ? 0 : 2,
              exercises: day.exercises.length ? day.exercises : [{ id: 'squat', seconds: 25, rest: 25 }, { id: 'bridge', seconds: 25, rest: 25 }, { id: 'plank', seconds: 20, rest: 25 }] })
          }}><option value="train">训练日</option><option value="rest">休息日</option></select></label>
          {day.kind === 'train' && <label>循环轮数<select value={day.rounds} onChange={(event) => changeDay({ ...day, rounds: Number(event.target.value) })}>{[1, 2, 3].map((round) => <option value={round} key={round}>{round} 轮</option>)}</select></label>}
        </div>
        {day.kind === 'rest' ? <p className="calendar-rest-message">今天留给恢复。可以轻松走走、舒展身体，不需要补做昨天的训练。</p> : <>
          <p className="calendar-field-hint">每个动作按下面的顺序进行，每轮结束后休息 {ROUND_REST_SECONDS} 秒。计次动作设置目标次数；平板支撑设置保持秒数。</p>
          {day.exercises.map((exercise, index) => <div className="calendar-exercise-row" key={index}>
            <label>动作 {index + 1}<select value={exercise.id} onChange={(event) => changeExercise(index, { id: event.target.value as ExerciseId, reps: undefined, repSource: 'custom' })}>{!available.some((item) => item.id === exercise.id) && <option value={exercise.id}>{EXERCISE_NAMES[exercise.id]}（需对应器械）</option>}{available.map(({ id, name }) => <option key={id} value={id} disabled={day.exercises.some((item, i) => i !== index && item.id === id)}>{name}</option>)}</select></label>
            {exercise.id === 'plank' ? <label>保持时长<select value={exercise.seconds} onChange={(event) => changeExercise(index, { seconds: Number(event.target.value) })}>{Array.from({ length: 10 }, (_, i) => 15 + i * 5).map((value) => <option key={value} value={value}>{value} 秒</option>)}</select></label> : <label>目标次数<input type="number" min={1} max={100} value={exerciseTargetReps({ ...FITNESS_EXERCISES.find(item => item.id === exercise.id)!, workSeconds: exercise.seconds, targetReps: exercise.reps })} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1 && value <= 100) changeExercise(index, { reps: value, repSource: 'custom' }) }} /></label>}
            <label>动作间休息<select value={exercise.rest} onChange={(event) => changeExercise(index, { rest: Number(event.target.value) })}>{Array.from({ length: 10 }, (_, i) => 15 + i * 5).map((value) => <option key={value} value={value}>{value} 秒</option>)}</select></label>
            <button type="button" aria-label={`移除动作 ${index + 1}`} disabled={day.exercises.length <= 1} onClick={() => changeDay({ ...day, exercises: day.exercises.filter((_, i) => i !== index) })}><Trash2 size={17} /></button>
          </div>)}
          <button className="calendar-add" type="button" disabled={day.exercises.length >= 5} onClick={() => {
            const id = available.map((exercise) => exercise.id).find((candidate) => !day.exercises.some((exercise) => exercise.id === candidate))
            if (id) changeDay({ ...day, exercises: [...day.exercises, { id, seconds: 25, rest: 25 }] })
          }}><Plus size={16} /> 添加动作（最多 5 个）</button>
        </>}
      </fieldset>
      <p className="calendar-save-notice" role="status">{notice}</p>
    </section>
    <p className="calendar-field-hint">课表根据你的训练天数、基础和侧重部位安排；先从能轻松坚持的量开始，觉得吃力时可减少轮数或增加休息。</p>
  </section>
}
