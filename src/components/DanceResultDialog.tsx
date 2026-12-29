import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Library, RefreshCw, X } from 'lucide-react'
import { danceGrade, type DanceResult } from '../lib/danceSessionScoring'

const timeLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export function DanceResultDialog({ result, title, onClose, onRestart }: {
  result: DanceResult; title: string; onClose: () => void; onRestart: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const complete = result.duration > 0 && result.watchedSeconds >= result.duration - 1
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog className="dance-results" ref={dialogRef} aria-labelledby="dance-results-title" aria-describedby="dance-results-note" onCancel={(event) => { event.preventDefault(); onClose() }} data-lenis-prevent>
      <header className="dance-results-header">
        <div><span>本次跟练</span><h2 id="dance-results-title">{complete ? '这一段，完成了' : result.watchedSeconds > 0 ? '先休息一下，也很好' : '准备好后再开始'}</h2></div>
        <button type="button" onClick={onClose} aria-label="关闭结果，返回跟练"><X size={20} /></button>
      </header>
      <p className="dance-results-track">{title}</p>
      <section className="dance-results-score" aria-label="本次动作评分">
        <div><span>平均动作分</span><strong>{result.score ?? '—'}{result.score !== null && <small> / 100</small>}</strong><p>{result.score === null ? '有效识别不足，暂不生成分数' : '按有效识别时长计算平均分'}</p></div>
        {result.score !== null && <div className="dance-results-grade"><span>动作等级</span><strong>{danceGrade(result.score)}</strong></div>}
      </section>
      <div className="dance-results-metrics">
        <div><span>跟练进度</span><strong>{timeLabel(result.watchedSeconds)}</strong><small>共 {timeLabel(Math.round(result.duration))}</small></div>
        <div><span>有效识别</span><strong>{timeLabel(result.validSeconds)}</strong><small>双方动作可对比的时长</small></div>
        <div><span>最高动作分</span><strong>{result.score === null ? '—' : Math.round(result.peak)}</strong><small>本次识别中的最高值</small></div>
      </div>
      <p id="dance-results-note" className="dance-results-note">{result.score === null ? '打开评分和摄像头，让当前动作需要的关节清楚可见，累计至少 1 秒可对比的动作后生成分数。上肢动作不要求腿脚入镜。' : '分数仅参考可见关节与示范者的动作相似程度。暂停、未开启评分或识别不到动作的时间不计入平均分。'}</p>
      <footer className="dance-results-actions"><button type="button" onClick={onRestart}><RefreshCw size={16} /> 再练一次</button><Link to="/dance"><Library size={16} /> 返回曲库</Link></footer>
    </dialog>
  )
}
