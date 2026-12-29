import {
  Activity, ArrowRight, Dumbbell, Music2, Plus, ShieldCheck, Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { dailyQuote } from '../lib/dailyTraining'

export function HomePage() {
  const [quote, setQuote] = useState(() => dailyQuote())
  useEffect(() => {
    const timer = window.setInterval(() => setQuote(dailyQuote()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <main className="mode-hub">
      <header className="mode-hub-header">
        <div className="mode-hub-brand">
          <span><Activity size={21} /></span>
          <div><strong>动见</strong><small>MOTION COMPANION</small></div>
        </div>
        <div className="mode-hub-privacy">
          <ShieldCheck size={15} />
          摄像头画面仅在本机处理
        </div>
      </header>

      <section className="mode-hub-heading">
        <span>选择今天的训练方式</span>
        <h1>{quote}</h1>
        <p>舞动模式跟着音乐挑战；运动模式按计划训练、计次并获得实时动作提示。</p>
      </section>

      <section className="mode-choice-layout" aria-label="选择运动模式">
        <Link className="mode-choice mode-choice-exercise" to="/exercise">
          <div className="mode-choice-media">
            <img src="/samples/pose_model.png" alt="" />
            <span className="mode-choice-index">01</span>
          </div>
          <div className="mode-choice-copy">
            <span><Dumbbell size={18} /> BODY TRAINING</span>
            <h2>运动模式</h2>
            <p>按器械和目标安排训练，通过摄像头计次并获得动作提醒。</p>
            <strong>进入今日训练 <ArrowRight size={18} /></strong>
          </div>
        </Link>

        <Link className="mode-choice mode-choice-dance" to="/dance">
          <div className="mode-choice-media">
            <video
              src="/media/aerobics-follow-v2.mp4"
              muted
              autoPlay
              loop
              playsInline
              aria-label="舞动模式预览"
            />
            <span className="mode-choice-index">02</span>
          </div>
          <div className="mode-choice-copy">
            <span><Music2 size={18} /> RHYTHM CHALLENGE</span>
            <h2>舞动模式</h2>
            <p>跟着示范练习，通过摄像头对比动作，获得实时动作分。</p>
            <strong>进入舞动曲库 <ArrowRight size={18} /></strong>
          </div>
        </Link>

        <aside className="music-side-entry">
          <span><Sparkles size={16} /> 辅助入口</span>
          <Music2 size={28} />
          <strong>添加自己的音乐</strong>
          <p>运动歌单与舞动曲目分别管理，选择对应曲库添加。</p>
          <Link to="/dance?tab=upload" title="添加音乐">
            <Plus size={19} /> 添加舞动曲目
          </Link>
          <Link to="/exercise/music"><Plus size={19} /> 添加运动音乐</Link>
        </aside>
      </section>
    </main>
  )
}
