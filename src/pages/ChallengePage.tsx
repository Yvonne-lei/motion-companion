import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getMediaTrack, getSelectedMediaTrackId } from '../lib/mediaLibrary'
import { DanceExperiencePage } from './DanceExperiencePage'

type ChallengeSource = {
  title: string
  videoUrl: string
  musicUrl: string | null
}

const DEFAULT_SOURCE: ChallengeSource = {
  title: '大众健美操一级',
  videoUrl: '/media/aerobics-follow-v2.mp4',
  musicUrl: null,
}

export function ChallengePage() {
  const [source, setSource] = useState<ChallengeSource | null>(null)

  useEffect(() => {
    let disposed = false
    const objectUrls: string[] = []

    const loadSource = async () => {
      const selectedId = getSelectedMediaTrackId()
      if (selectedId === 'default') {
        if (!disposed) setSource(DEFAULT_SOURCE)
        return
      }

      const track = await getMediaTrack(selectedId)
      if (disposed) return
      if (!track || track.mode !== 'dance') {
        setSource(DEFAULT_SOURCE)
        return
      }

      const musicUrl = URL.createObjectURL(track.audioBlob)
      const videoUrl = track.videoBlob
        ? URL.createObjectURL(track.videoBlob)
        : DEFAULT_SOURCE.videoUrl
      objectUrls.push(musicUrl)
      if (track.videoBlob) objectUrls.push(videoUrl)

      if (!disposed) setSource({ title: track.title, videoUrl, musicUrl })
    }

    void loadSource().catch(() => { if (!disposed) setSource(DEFAULT_SOURCE) })
    return () => {
      disposed = true
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  if (!source) {
    return (
      <main className="challenge-loading">
        <LoaderCircle className="spin" size={28} />
        <strong>正在载入挑战曲目</strong>
      </main>
    )
  }

  return (
    <DanceExperiencePage
      referenceVideoUrl={source.videoUrl}
      referenceMusicUrl={source.musicUrl}
      trackTitle={source.title}
    />
  )
}
