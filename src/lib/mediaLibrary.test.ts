import { describe, expect, it } from 'vitest'
import { orderMediaTracks, nextPlaylistTrackId, type MediaTrack } from './mediaLibrary'
const track = (id: string, mode: MediaTrack['mode'], order: number, createdAt: number) => ({ id, mode, order, createdAt } as MediaTrack)
describe('separate ordered music libraries', () => {
  const tracks = [track('dance-a', 'dance', 0, 1), track('exercise-a', 'exercise', 2, 3), track('exercise-b', 'exercise', 0, 2), track('exercise-c', 'exercise', 1, 1)]
  it('uses the saved exercise order and excludes dance tracks', () => {
    expect(orderMediaTracks(tracks, 'exercise').map(t => t.id)).toEqual(['exercise-b', 'exercise-c', 'exercise-a'])
    expect(orderMediaTracks(tracks, 'dance').map(t => t.id)).toEqual(['dance-a'])
    expect(tracks[0].id).toBe('dance-a')
  })
  it('advances in library order, loops at the end and handles a removed current song', () => {
    const ordered = orderMediaTracks(tracks, 'exercise')
    expect(nextPlaylistTrackId(ordered, 'exercise-b')).toBe('exercise-c')
    expect(nextPlaylistTrackId(ordered, 'exercise-a')).toBe('exercise-b')
    expect(nextPlaylistTrackId(ordered, 'removed')).toBe('exercise-b')
    expect(nextPlaylistTrackId([], 'removed')).toBeNull()
    expect(nextPlaylistTrackId([ordered[0]], ordered[0].id)).toBe(ordered[0].id)
  })
})
