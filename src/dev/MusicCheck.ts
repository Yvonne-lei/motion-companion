import { listMediaTracks } from '../lib/mediaLibrary'
if (!import.meta.env.DEV || location.hostname !== 'music-check-20261229.localhost') throw new Error('Isolated local development origin only')
const result = document.getElementById('result')!
function silence(seconds: number) {
  const count = 8000 * seconds, bytes = new ArrayBuffer(44 + count * 2), view = new DataView(bytes)
  const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)) }
  text(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); text(8, 'WAVE'); text(12, 'fmt ')
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true); view.setUint32(28, 16000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  text(36, 'data'); view.setUint32(40, count * 2, true)
  return new Blob([bytes], { type: 'audio/wav' })
}
document.getElementById('seed')!.onclick = async () => {
  if ((await indexedDB.databases()).some(db => db.name === 'motion-vision-media')) { result.textContent = 'Fixture already present; no records changed.'; return }
  const request = indexedDB.open('motion-vision-media', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('tracks', { keyPath: 'id' })
  request.onsuccess = () => {
    const db = request.result, tx = db.transaction('tracks', 'readwrite'), store = tx.objectStore('tracks')
    for (const [index, title] of ['Older dance reference', '运动音乐A', '运动音乐B'].entries()) store.put({ id: `fixture-${index}`, title, artist: 'Silent integration fixture', audioName: `${index}.wav`, audioBlob: silence(4 + index), videoName: index ? null : 'fixture.mp4', videoBlob: index ? null : new Blob(), coverBlob: null, duration: 4 + index, createdAt: 1000 + index })
    tx.oncomplete = () => { db.close(); localStorage.setItem('motion-vision-fitness-profile', JSON.stringify({ name: 'Local integration fixture', equipment: [], level: '入门' })); result.textContent = 'Seeded v1 library: older video + two latest audio-only songs. All audio is silence.' }
  }
}
document.getElementById('verify')!.onclick = async () => {
  const dance = await listMediaTracks('dance'), exercise = await listMediaTracks('exercise')
  const passed = dance.length === 1 && dance[0].id === 'fixture-0' && exercise.length === 3 && exercise.some(t => t.id === 'fixture-1') && exercise.some(t => t.id === 'fixture-2') && exercise.every(t => !t.videoBlob)
  result.textContent = JSON.stringify({ passed, dance: dance.map(t => ({ id: t.id, title: t.title })), exercise: exercise.map(t => ({ id: t.id, title: t.title })) }, null, 2)
}
