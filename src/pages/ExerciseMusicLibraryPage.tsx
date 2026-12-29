import { ArrowDown, ArrowLeft, ArrowUp, Headphones, Music2, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { deleteMediaTrack, listMediaTracks, saveMediaTrack, saveMediaTrackOrder, type MediaTrack } from '../lib/mediaLibrary'

function durationOf(file: File) {
  return new Promise<number>(resolve => {
    const audio = document.createElement('audio')
    const url = URL.createObjectURL(file)
    const done = (duration: number) => { audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url); resolve(duration) }
    audio.onloadedmetadata = () => done(Number.isFinite(audio.duration) ? audio.duration : 0)
    audio.onerror = () => done(0)
    audio.src = url
  })
}

export function ExerciseMusicLibraryPage() {
  const [tracks, setTracks] = useState<MediaTrack[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const previewRef = useRef<HTMLAudioElement>(null)
  const previewUrlRef = useRef('')
  useEffect(() => {
    let disposed = false
    void listMediaTracks('exercise').then(items => { if (!disposed) setTracks(items) }).catch(() => { if (!disposed) setNotice('暂时无法读取曲库，请刷新重试。') })
    return () => { disposed = true; URL.revokeObjectURL(previewUrlRef.current) }
  }, [])

  const stopPreview = () => { previewRef.current?.pause(); setPreviewId(null) }
  const preview = async (track: MediaTrack) => {
    const audio = previewRef.current
    if (!audio) return
    if (previewId === track.id && !audio.paused) { stopPreview(); return }
    audio.pause()
    URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = URL.createObjectURL(track.audioBlob)
    audio.src = previewUrlRef.current
    try { await audio.play(); setPreviewId(track.id) } catch { setNotice('这首音乐无法播放，请检查文件格式。'); setPreviewId(null) }
  }
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    setBusy(true); setNotice('正在保存音乐…')
    let saved = 0
    try {
      const current = await listMediaTracks('exercise')
      let order = Math.max(-1, ...current.map(track => track.order ?? track.createdAt)) + 1
      for (const file of files) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i.test(file.name)) continue
        await saveMediaTrack({ id: crypto.randomUUID(), mode: 'exercise', order: order++, title: file.name.replace(/\.[^.]+$/, ''), artist: '我的运动音乐', audioName: file.name, audioBlob: file, videoName: null, videoBlob: null, coverBlob: null, duration: await durationOf(file), createdAt: Date.now() })
        saved++
      }
      setTracks(await listMediaTracks('exercise'))
      setNotice(saved ? `已添加 ${saved} 首，排在歌单末尾。上下移动可调整播放顺序。` : '请选择浏览器支持的音频文件。')
    } catch { setTracks(await listMediaTracks('exercise').catch(() => tracks)); setNotice(`已保存 ${saved} 首，其余文件保存失败，请检查浏览器剩余空间。`) }
    finally { setBusy(false) }
  }
  const move = async (index: number, offset: number) => {
    const next = [...tracks], target = index + offset
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setBusy(true)
    try { await saveMediaTrackOrder('exercise', next.map(track => track.id)); setTracks(await listMediaTracks('exercise')); setNotice('播放顺序已保存，下次打开仍按这个顺序播放。') }
    catch { setNotice('顺序保存失败，请刷新后重试。') }
    finally { setBusy(false) }
  }
  const remove = async (track: MediaTrack) => {
    if (!window.confirm(`从运动曲库移除《${track.title}》？舞动曲库不会受影响。`)) return
    setBusy(true)
    try { if (previewId === track.id) stopPreview(); await deleteMediaTrack(track.id); setTracks(await listMediaTracks('exercise')); setNotice('已从运动曲库移除。') }
    catch { setNotice('移除失败，请重试。') }
    finally { setBusy(false) }
  }
  return <main className="exercise-music-library">
    <header><Link to="/exercise"><ArrowLeft size={18} /> 返回运动模式</Link><span><Headphones size={18} /> EXERCISE PLAYLIST</span></header>
    <nav className="music-mode-links" aria-label="曲库模式"><Link to="/exercise/music" aria-current="page">运动曲库</Link><Link to="/dance">舞动曲库</Link></nav>
    <section className="exercise-playlist-heading"><div><small>YOUR TRAINING SOUNDTRACK</small><h1>运动专属歌单</h1><p>按下面的顺序连续播放，播完列表后从头循环。训练暂停，音乐也暂停。</p><p>这里与舞动曲库独立管理，可一次上传多首音乐。</p></div>
      <label className={`exercise-upload-music ${busy ? 'is-busy' : ''}`}><Plus size={19} /> {busy ? '正在保存…' : '添加运动音乐'}<input aria-label="上传运动音乐" type="file" accept="audio/*" multiple disabled={busy} onChange={event => void upload(event)} /></label>
    </section>
    <audio ref={previewRef} onEnded={() => setPreviewId(null)} />
    <p className="exercise-music-notice" role="status">{notice || `${tracks.length} 首音乐 · 顺序自动保存 · 仅存于当前浏览器`}</p>
    <ol className="exercise-playlist" aria-label="运动音乐播放顺序">{tracks.map((track, index) => <li key={track.id}>
      <span className="playlist-position">{String(index + 1).padStart(2, '0')}</span>
      <button type="button" className="playlist-preview" aria-label={`${previewId === track.id ? '暂停试听' : '试听'} ${track.title}`} onClick={() => void preview(track)}>{previewId === track.id ? <Pause size={19} /> : <Play size={19} />}</button>
      <div className="playlist-track-name"><strong>{track.title}</strong><small>{track.duration ? `${Math.floor(track.duration / 60)}:${String(Math.round(track.duration) % 60).padStart(2, '0')}` : '音频文件'}</small></div>
      <div className="playlist-order-controls"><button type="button" aria-label={`上移 ${track.title}`} disabled={busy || index === 0} onClick={() => void move(index, -1)}><ArrowUp size={17} /></button><button type="button" aria-label={`下移 ${track.title}`} disabled={busy || index === tracks.length - 1} onClick={() => void move(index, 1)}><ArrowDown size={17} /></button><button type="button" aria-label={`移除 ${track.title}`} disabled={busy} onClick={() => void remove(track)}><Trash2 size={16} /></button></div>
    </li>)}</ol>
    {!tracks.length && <div className="exercise-playlist-empty"><Music2 size={38} /><h2>先添加几首喜欢的音乐</h2><p>添加后回到运动模式，选择“按曲库顺序播放”即可。</p></div>}
    <Link className="exercise-playlist-start" to="/exercise" onClick={() => localStorage.setItem('motion-vision-exercise-music-choice', 'playlist')}><Play size={18} /> 使用歌单，返回训练</Link>
  </main>
}
