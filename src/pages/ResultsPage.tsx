import {
  ArrowRight, Camera, CheckCircle2, RotateCcw, Sparkles, Zap,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'

export function ResultsPage() {
  const [searchParams] = useSearchParams()
  const mode = searchParams.get('mode') ?? 'exercise'
  const exercise = searchParams.get('exercise') ?? 'squat'
  const reps = Math.max(0, Number(searchParams.get('reps')) || 0)
  const duration = Math.max(0, Number(searchParams.get('duration')) || 0)
  const exerciseName = exercise === 'arm-raise' ? '双臂上举' : '深蹲'
  const formattedDuration = `${String(Math.floor(duration / 60)).padStart(2, '0')}:${String(duration % 60).padStart(2, '0')}`

  if (mode === 'dance') {
    return (
      <div className="dance-result-page">
        <div className="dance-result-stage">
          <span className="dance-result-kicker"><Sparkles size={15} /> SESSION COMPLETE</span>
          <div className="dance-result-grade">A</div>
          <h1>STAGE CLEARED</h1>
          <p>人体骨架追踪已完成。节奏同步与动作相似度评分将在第三周接入。</p>
          <div className="dance-result-stats">
            <div><span>TRACKING</span><strong>33 POINTS</strong></div>
            <div><span>MODE</span><strong>FREE PRACTICE</strong></div>
            <div><span>ENGINE</span><strong>REALTIME</strong></div>
          </div>
          <div className="dance-result-actions">
            <Link className="button button-stage" to="/training?mode=dance">
              <Zap size={18} />再次登台
            </Link>
            <Link className="dance-result-link" to="/">
              返回模式大厅<ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page results-page exercise-result-page">
      <div className="result-heading">
        <span className="result-icon" aria-hidden="true"><CheckCircle2 size={32} /></span>
        <p className="eyebrow">{mode === 'exercise' ? '第二周训练结果' : '人体识别测试结果'}</p>
        <h1>{mode === 'exercise' ? `完成 ${reps} 次${exerciseName}` : '实时人体姿态识别基础已就绪'}</h1>
        <p className="lead">
          {mode === 'exercise'
            ? '系统只在动作依次经过准备、发力和回到起始位置后计数，半程动作不会加入结果。'
            : '当前版本已具备模型自动自检、33个关键点、实时骨架、关节角度和入镜指导。舞蹈相似度评分将在第三周接入。'}
        </p>
      </div>

      <section className="result-summary">
        <div className="result-item"><span>训练模式</span><strong>{mode === 'dance' ? '舞蹈跟练' : exerciseName}</strong></div>
        <div className="result-item"><span>{mode === 'exercise' ? '完成次数' : '模型运行'}</span><strong>{mode === 'exercise' ? `${reps} 次` : 'Worker后台推理'}</strong></div>
        <div className="result-item"><span>{mode === 'exercise' ? '有效训练' : '姿态数据'}</span><strong>{mode === 'exercise' ? formattedDuration : '33点与9项角度'}</strong></div>
        <div className="result-item"><span>识别方式</span><strong>{mode === 'exercise' ? '阶段状态机' : '距离与位置提示'}</strong></div>
      </section>

      <div className="result-actions">
        <Link
          className="button button-primary"
          to={`/training?mode=${mode}${mode === 'exercise' ? `&exercise=${exercise}` : ''}`}
        >
          <RotateCcw size={18} />再测试一次
        </Link>
        <Link className="button button-secondary" to="/">
          <Camera size={18} />返回训练选择<ArrowRight size={17} />
        </Link>
      </div>
    </div>
  )
}
