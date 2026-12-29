import {
  ArrowRight, ChevronLeft, Disc3, FileMusic, Film, Headphones, Library, Music2,
  Pause, Play, Plus, Sparkles, Trash2, Upload,
} from 'lucide-react'
import {
  useEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent,
} from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  deleteMediaTrack,
  listMediaTracks,
  saveMediaTrack,
  selectMediaTrack,
  type MediaTrack,
} from '../lib/mediaLibrary'

type LibraryTab = 'library' | 'upload'
type ClickRing = { id: number; x: number; y: number } | null

const DEFAULT_TRACK = {
  id: 'default',
  title: '大众健美操一级',
  artist: '动见示范曲',
  duration: 125,
  coverUrl: '',
  audioUrl: '/media/aerobics-follow-v2.mp4',
  hasVideo: true,
  isDefault: true,
}

function formatDuration(seconds: number) {
  const rounded = Math.max(0, Math.round(seconds))
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}

function getMediaDuration(file: File) {
  return new Promise<number>((resolve) => {
    const media = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio')
    const url = URL.createObjectURL(file)
    media.preload = 'metadata'
    media.onloadedmetadata = () => {
      resolve(Number.isFinite(media.duration) ? media.duration : 0)
      URL.revokeObjectURL(url)
    }
    media.onerror = () => {
      resolve(0)
      URL.revokeObjectURL(url)
    }
    media.src = url
  })
}

function createVideoCover(file: File) {
  return new Promise<Blob | null>((resolve) => {
    const video = document.createElement('video')
    const url = URL.createObjectURL(file)
    video.muted = true
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      video.currentTime = Math.min(0.6, Math.max(video.duration / 3, 0))
    }
    video.onseeked = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 640
      const context = canvas.getContext('2d')
      if (!context || !video.videoWidth || !video.videoHeight) {
        URL.revokeObjectURL(url)
        resolve(null)
        return
      }

      const sourceSize = Math.min(video.videoWidth, video.videoHeight)
      context.drawImage(
        video,
        (video.videoWidth - sourceSize) / 2,
        (video.videoHeight - sourceSize) / 2,
        sourceSize,
        sourceSize,
        0,
        0,
        canvas.width,
        canvas.height,
      )
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url)
        resolve(blob)
      }, 'image/jpeg', 0.82)
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    video.src = url
  })
}

export function MediaLibraryPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<LibraryTab>(
    searchParams.get('tab') === 'upload' ? 'upload' : 'library',
  )
  const [tracks, setTracks] = useState<MediaTrack[]>([])
  const [selectedId, setSelectedId] = useState('default')
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [clickRing, setClickRing] = useState<ClickRing>(null)
  const [previewingId, setPreviewingId] = useState<string | null>(null)
  const [mediaUrls, setMediaUrls] = useState<Record<string, { cover: string; audio: string }>>({})
  const previewRef = useRef<HTMLAudioElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)

  const refreshTracks = async () => setTracks(await listMediaTracks())

  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void refreshTracks()
  }, [])

  useEffect(() => {
    const urls: Record<string, { cover: string; audio: string }> = {}
    for (const track of tracks) {
      urls[track.id] = {
        cover: track.coverBlob
          ? URL.createObjectURL(track.coverBlob)
          : DEFAULT_TRACK.coverUrl,
        audio: URL.createObjectURL(track.audioBlob),
      }
    }
    // oxlint-disable-next-line react/set-state-in-effect
    setMediaUrls(urls)
    return () => {
      Object.values(urls).forEach(({ cover, audio }) => {
        if (cover.startsWith('blob:')) URL.revokeObjectURL(cover)
        URL.revokeObjectURL(audio)
      })
    }
  }, [tracks])

  const libraryItems = useMemo(() => [
    DEFAULT_TRACK,
    ...tracks.map((track) => ({
      id: track.id,
      title: track.title,
      artist: track.artist,
      duration: track.duration,
      coverUrl: mediaUrls[track.id]?.cover ?? DEFAULT_TRACK.coverUrl,
      audioUrl: mediaUrls[track.id]?.audio ?? '',
      hasVideo: Boolean(track.videoBlob),
      isDefault: false,
    })),
  ], [mediaUrls, tracks])

  const selectedTrack = libraryItems.find((track) => track.id === selectedId)
    ?? DEFAULT_TRACK

  const playClickSound = () => {
    const AudioContextClass = window.AudioContext
    const context = audioContextRef.current ?? new AudioContextClass()
    audioContextRef.current = context
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.setValueAtTime(760, context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(360, context.currentTime + 0.055)
    gain.gain.setValueAtTime(0.035, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.07)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.075)
  }

  const handlePagePointer = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    if (!target.closest('button, label, .library-track-card')) return
    playClickSound()
    setClickRing({ id: Date.now(), x: event.clientX, y: event.clientY })
  }

  const selectTrack = (id: string) => {
    setSelectedId(id)
    if (previewRef.current) previewRef.current.pause()
    setPreviewingId(null)
  }

  const togglePreview = async () => {
    const audio = previewRef.current
    if (!audio) return
    if (previewingId === selectedTrack.id && !audio.paused) {
      audio.pause()
      setPreviewingId(null)
      return
    }
    audio.src = selectedTrack.audioUrl
    audio.currentTime = 0
    await audio.play()
    setPreviewingId(selectedTrack.id)
  }

  const startChallenge = () => {
    selectMediaTrack(selectedTrack.id)
    navigate('/challenge')
  }

  const handleUpload = async () => {
    if (!audioFile) {
      setFormError('请先选择一首音乐。')
      return
    }

    setIsSaving(true)
    setFormError('')
    try {
      const [duration, coverBlob] = await Promise.all([
        getMediaDuration(audioFile),
        videoFile ? createVideoCover(videoFile) : Promise.resolve(null),
      ])
      const nextTrack: MediaTrack = {
        id: crypto.randomUUID(),
        title: title.trim() || audioFile.name.replace(/\.[^.]+$/, ''),
        artist: artist.trim() || '我的音乐',
        audioName: audioFile.name,
        videoName: videoFile?.name ?? null,
        audioBlob: audioFile,
        videoBlob: videoFile,
        coverBlob,
        duration,
        createdAt: Date.now(),
        mode: 'dance',
      }
      await saveMediaTrack(nextTrack)
      await refreshTracks()
      setSelectedId(nextTrack.id)
      setTitle('')
      setArtist('')
      setAudioFile(null)
      setVideoFile(null)
      setTab('library')
    } catch {
      setFormError('保存失败，请检查文件格式或浏览器剩余空间。')
    } finally {
      setIsSaving(false)
    }
  }

  const removeTrack = async (id: string) => {
    await deleteMediaTrack(id)
    if (selectedId === id) setSelectedId('default')
    await refreshTracks()
  }

  return (
    <main className="media-library-page" onPointerDownCapture={handlePagePointer}>
      {clickRing && (
        <i
          className="library-click-ring"
          key={clickRing.id}
          style={{ left: clickRing.x, top: clickRing.y }}
          aria-hidden="true"
        />
      )}
      <audio ref={previewRef} onEnded={() => setPreviewingId(null)} />

      <header className="library-header">
        <div className="library-brand">
          <Link className="library-back-home" to="/" title="返回模式选择">
            <ChevronLeft size={18} />
          </Link>
          <span><Music2 size={22} /></span>
          <div><strong>舞动曲库</strong><small>DANCE LIBRARY</small></div>
        </div>
        <div className="library-tabs" role="tablist" aria-label="曲库页面">
          <button
            className={tab === 'library' ? 'is-active' : ''}
            type="button"
            onClick={() => setTab('library')}
          >
            <Library size={17} /> 选择音乐
          </button>
          <button
            className={tab === 'upload' ? 'is-active' : ''}
            type="button"
            onClick={() => setTab('upload')}
          >
            <Plus size={17} /> 上传新曲
          </button>
        </div>
        <button className="library-quick-start" type="button" onClick={startChallenge}>
          继续挑战 <ArrowRight size={17} />
        </button>
      </header>
      <nav className="music-mode-links" aria-label="曲库模式"><Link to="/dance" aria-current="page">舞动曲库</Link><Link to="/exercise/music">运动曲库 · 顺序播放</Link></nav>

      {tab === 'library' ? (
        <section className="library-workspace">
          <div className="library-browser">
            <div className="library-section-heading">
              <div>
                <span>ALL MUSIC</span>
                <h1>选择挑战音乐</h1>
              </div>
              <strong>{libraryItems.length} TRACKS</strong>
            </div>

            <div className="library-track-grid">
              {libraryItems.map((track, index) => (
                <article
                  className={`library-track-card ${selectedTrack.id === track.id ? 'is-selected' : ''}`}
                  key={track.id}
                  onClick={() => selectTrack(track.id)}
                  style={{ '--track-index': index } as CSSProperties}
                >
                  <div className="track-cover">
                    {track.isDefault ? (
                      <video src="/media/aerobics-follow-v2.mp4#t=0.6" muted playsInline preload="metadata" aria-label="大众健美操视频封面" />
                    ) : track.coverUrl ? <img src={track.coverUrl} alt="" /> : <Disc3 className="track-placeholder" size={36} />}
                    <span>{track.hasVideo ? <Film size={14} /> : <Headphones size={14} />}</span>
                    <i><Disc3 size={19} /></i>
                  </div>
                  <div className="track-card-copy">
                    <small>{track.isDefault ? 'OFFICIAL' : 'MY TRACK'}</small>
                    <strong>{track.title}</strong>
                    <span>{track.artist}</span>
                  </div>
                  <b>{formatDuration(track.duration)}</b>
                  {!track.isDefault && (
                    <button
                      className="track-delete"
                      type="button"
                      title="删除曲目"
                      onClick={(event) => {
                        event.stopPropagation()
                        void removeTrack(track.id)
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </article>
              ))}
            </div>
          </div>

          <aside className="selected-track-panel">
            <div className="selected-track-art">
              {selectedTrack.isDefault ? (
                <video src="/media/aerobics-follow-v2.mp4#t=0.6" muted playsInline preload="metadata" aria-label="已选跟练视频封面" />
              ) : selectedTrack.coverUrl ? <img src={selectedTrack.coverUrl} alt="" /> : <Disc3 className="track-placeholder" size={100} />}
              <span><Sparkles size={16} /> SELECTED</span>
              <div className="selected-track-disc"><Disc3 size={84} /></div>
            </div>
            <div className="selected-track-copy">
              <small>NOW SELECTING</small>
              <h2>{selectedTrack.title}</h2>
              <p>{selectedTrack.artist}</p>
              <div className="track-tags">
                <span>{formatDuration(selectedTrack.duration)}</span>
                <span>{selectedTrack.hasVideo ? '跟练视频' : '默认示范视频'}</span>
              </div>
            </div>
            <div className="selected-track-actions">
              <button className="preview-track" type="button" onClick={() => void togglePreview()}>
                {previewingId === selectedTrack.id ? <Pause size={18} /> : <Play size={18} />}
                {previewingId === selectedTrack.id ? '暂停试听' : '试听'}
              </button>
              <button className="start-track-challenge" type="button" onClick={startChallenge}>
                开始挑战 <ArrowRight size={19} />
              </button>
            </div>
          </aside>
        </section>
      ) : (
        <section className="upload-workspace">
          <div className="upload-heading">
            <span>ADD TO COLLECTION</span>
            <h1>上传你的挑战曲目</h1>
            <p>音乐用于跟练播放，视频用于示范与动作对比评分。没有视频时会使用默认示范；建议选择与示范匹配的音乐。</p>
          </div>

          <div className="upload-form">
            <div className="upload-fields">
              <label className="text-field">
                <span>歌曲名称</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="不填写则使用文件名"
                />
              </label>
              <label className="text-field">
                <span>作者 / 备注</span>
                <input
                  value={artist}
                  onChange={(event) => setArtist(event.target.value)}
                  placeholder="例如：我的练习版本"
                />
              </label>
            </div>

            <div className="upload-drop-grid">
              <label className={`media-drop-zone ${audioFile ? 'has-file' : ''}`}>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(event) => setAudioFile(event.target.files?.[0] ?? null)}
                />
                <span><FileMusic size={31} /></span>
                <strong>{audioFile?.name ?? '选择音乐文件'}</strong>
                <small>必选 · MP3 / WAV / M4A 等浏览器支持格式</small>
              </label>
              <label className={`media-drop-zone video-drop-zone ${videoFile ? 'has-file' : ''}`}>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)}
                />
                <span><Film size={31} /></span>
                <strong>{videoFile?.name ?? '选择跟练视频'}</strong>
                <small>可选 · 上传后自动截取封面</small>
              </label>
            </div>

            {formError && <p className="upload-error">{formError}</p>}
            <button
              className="save-uploaded-track"
              type="button"
              disabled={isSaving}
              onClick={() => void handleUpload()}
            >
              <Upload size={19} />
              {isSaving ? '正在保存到曲库' : '保存到我的曲库'}
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
