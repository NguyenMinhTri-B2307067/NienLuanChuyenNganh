const DIFFICULTY_CONFIG = {
  easy: { beatsPerNote: 2, alignTolerance: 0.2 },
  normal: { beatsPerNote: 1, alignTolerance: 0.14 },
  hard: { beatsPerNote: 0.5, alignTolerance: 0.09 },
}

const LANE_PATTERNS = {
  easy: [0, 1, 2, 3, 2, 1],
  normal: [0, 2, 1, 3, 1, 2, 0, 3],
  hard: [0, 1, 3, 2, 0, 2, 1, 3, 2, 1, 0, 3],
}

export function generateBeatmapNotes({ peaks = [], duration, bpm, difficulty }) {
  const config = DIFFICULTY_CONFIG[difficulty]
  const numericDuration = Number(duration)
  const numericBpm = Number(bpm)

  if (!config) throw new Error(`Độ khó không hợp lệ: ${difficulty}`)
  if (!Number.isFinite(numericDuration) || numericDuration <= 0) {
    throw new Error('Thời lượng bài hát không hợp lệ')
  }
  if (!Number.isFinite(numericBpm) || numericBpm < 30 || numericBpm > 300) {
    throw new Error('BPM phải nằm trong khoảng 30–300')
  }

  const validPeaks = peaks
    .map(Number)
    .filter((time) => Number.isFinite(time) && time >= 0 && time < numericDuration)
    .sort((a, b) => a - b)

  const beatSeconds = 60 / numericBpm
  const spacing = beatSeconds * config.beatsPerNote
  const startTime = Math.max(0.35, validPeaks[0] || 0.5)
  const endTime = Math.max(startTime, numericDuration - 0.3)
  const pattern = LANE_PATTERNS[difficulty]
  const patternOffset = (Math.round(numericBpm) + Math.round(numericDuration)) % pattern.length
  const notes = []
  let previousTime = -Infinity

  for (let scheduled = startTime; scheduled <= endTime; scheduled += spacing) {
    const aligned = findNearestPeak(validPeaks, scheduled, config.alignTolerance)
    let noteTime = aligned ?? scheduled

    if (noteTime - previousTime < spacing * 0.55) noteTime = scheduled
    if (noteTime - previousTime < spacing * 0.55) continue

    const timeMs = Math.round(noteTime * 1000)
    notes.push({
      time: timeMs,
      lane: pattern[(notes.length + patternOffset) % pattern.length],
      type: 'tap',
    })
    previousTime = noteTime
  }

  return notes
}

export function generateDifficultySet(input) {
  return ['easy', 'normal', 'hard'].map((difficulty) => ({
    difficulty,
    notes: generateBeatmapNotes({ ...input, difficulty }),
  }))
}

function findNearestPeak(peaks, target, tolerance) {
  let nearest = null
  let smallestDistance = tolerance + Number.EPSILON

  for (const peak of peaks) {
    if (peak < target - tolerance) continue
    if (peak > target + tolerance) break
    const distance = Math.abs(peak - target)
    if (distance < smallestDistance) {
      nearest = peak
      smallestDistance = distance
    }
  }

  return nearest
}
