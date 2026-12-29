const MIN_BPM = 72
const MAX_BPM = 156
const ANALYSIS_SAMPLE_RATE = 22050

function downmix(buffer: AudioBuffer) {
  const length = buffer.length
  const mono = new Float32Array(length)
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const samples = buffer.getChannelData(channel)
    for (let index = 0; index < length; index += 1) {
      mono[index] += samples[index] / buffer.numberOfChannels
    }
  }
  return mono
}

export function detectBeatTimes(
  samples: Float32Array,
  sampleRate: number,
  durationSeconds: number,
) {
  const hopSize = 512
  const frameSize = 1024
  const frameCount = Math.max(0, Math.floor((samples.length - frameSize) / hopSize))
  if (frameCount < 32) return []

  const energy = new Float32Array(frameCount)
  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * hopSize
    let sum = 0
    for (let index = 0; index < frameSize; index += 1) {
      const sample = samples[start + index]
      sum += sample * sample
    }
    energy[frame] = Math.log1p(sum / frameSize * 1000)
  }

  const novelty = new Float32Array(frameCount)
  for (let frame = 8; frame < frameCount; frame += 1) {
    let localMean = 0
    for (let offset = 1; offset <= 8; offset += 1) {
      localMean += energy[frame - offset]
    }
    localMean /= 8
    novelty[frame] = Math.max(0, energy[frame] - localMean)
  }

  let noveltyMean = 0
  for (const value of novelty) noveltyMean += value
  noveltyMean /= novelty.length
  for (let frame = 0; frame < novelty.length; frame += 1) {
    novelty[frame] = Math.max(0, novelty[frame] - noveltyMean * 0.65)
  }

  const framesPerSecond = sampleRate / hopSize
  const minLag = Math.round(framesPerSecond * 60 / MAX_BPM)
  const maxLag = Math.round(framesPerSecond * 60 / MIN_BPM)
  let bestLag = minLag
  let bestCorrelation = Number.NEGATIVE_INFINITY

  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let correlation = 0
    for (let frame = lag; frame < novelty.length; frame += 1) {
      correlation += novelty[frame] * novelty[frame - lag]
    }
    const bpm = 60 * framesPerSecond / lag
    const tempoPreference = 1 - Math.min(Math.abs(bpm - 122) / 180, 0.18)
    correlation *= tempoPreference
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation
      bestLag = lag
    }
  }

  let bestPhase = 0
  let bestPhaseScore = Number.NEGATIVE_INFINITY
  for (let phase = 0; phase < bestLag; phase += 1) {
    let score = 0
    for (let frame = phase; frame < novelty.length; frame += bestLag) {
      let localPeak = novelty[frame]
      for (let offset = -2; offset <= 2; offset += 1) {
        localPeak = Math.max(localPeak, novelty[frame + offset] ?? 0)
      }
      score += localPeak
    }
    if (score > bestPhaseScore) {
      bestPhaseScore = score
      bestPhase = phase
    }
  }

  const beatInterval = bestLag / framesPerSecond
  const firstBeat = bestPhase / framesPerSecond
  const beats: number[] = []
  for (
    let time = firstBeat;
    time < durationSeconds - 0.25;
    time += beatInterval
  ) {
    if (time >= 0.4) beats.push(Number(time.toFixed(4)))
  }
  return beats
}

export async function analyzeAudioBeats(sourceUrl: string) {
  const response = await fetch(sourceUrl)
  if (!response.ok) throw new Error('无法读取音乐文件')
  const encodedAudio = await response.arrayBuffer()
  const context = new AudioContext({ sampleRate: ANALYSIS_SAMPLE_RATE })
  try {
    const audioBuffer = await context.decodeAudioData(encodedAudio)
    return detectBeatTimes(
      downmix(audioBuffer),
      audioBuffer.sampleRate,
      audioBuffer.duration,
    )
  } finally {
    await context.close()
  }
}
