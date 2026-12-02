const generatedSources = new Map()

export function resolveAudioSource(song) {
  if (!song?.audioUrl?.startsWith('synth:')) return song?.audioUrl || ''

  const key = `${song.id}:${song.bpm}:${song.duration}`
  if (!generatedSources.has(key)) {
    generatedSources.set(key, createSynthTrackUrl(song.bpm || 120, song.duration || 18))
  }
  return generatedSources.get(key)
}

export function createSynthTrackUrl(bpm, duration) {
  const sampleRate = 22050
  const frameCount = Math.floor(sampleRate * duration)
  const data = new Float32Array(frameCount)
  const beatDuration = 60 / bpm
  const melody = [220, 277.18, 329.63, 415.3, 329.63, 277.18, 246.94, 329.63]

  for (let beat = 0; beat * beatDuration < duration; beat += 1) {
    const start = Math.floor(beat * beatDuration * sampleRate)
    const frequency = melody[beat % melody.length]
    const noteLength = Math.floor(sampleRate * Math.min(0.34, beatDuration * 0.72))

    for (let offset = 0; offset < noteLength && start + offset < data.length; offset += 1) {
      const time = offset / sampleRate
      const envelope = Math.exp(-time * 7.5)
      const tone = Math.sin(2 * Math.PI * frequency * time) * 0.2
      const harmonic = Math.sin(2 * Math.PI * frequency * 2 * time) * 0.06
      const click = offset < sampleRate * 0.025
        ? Math.sin(offset * 8.71) * Math.exp(-time * 65) * 0.28
        : 0
      data[start + offset] += (tone + harmonic + click) * envelope
    }
  }

  const bytes = new ArrayBuffer(44 + frameCount * 2)
  const view = new DataView(bytes)
  writeText(view, 0, 'RIFF')
  view.setUint32(4, 36 + frameCount * 2, true)
  writeText(view, 8, 'WAVE')
  writeText(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeText(view, 36, 'data')
  view.setUint32(40, frameCount * 2, true)

  for (let index = 0; index < frameCount; index += 1) {
    const sample = Math.max(-1, Math.min(1, data[index]))
    view.setInt16(44 + index * 2, sample * 0x7fff, true)
  }

  return URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
}

function writeText(view, offset, text) {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index))
  }
}
