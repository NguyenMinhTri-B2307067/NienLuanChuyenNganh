import assert from 'node:assert/strict'
import test from 'node:test'

import { generateBeatmapNotes, generateDifficultySet } from './beatmap.js'

const input = {
  bpm: 120,
  duration: 18,
  peaks: Array.from({ length: 34 }, (_, index) => 0.5 + index * 0.5),
}

test('sinh note hợp lệ và tăng dần theo thời gian', () => {
  const notes = generateBeatmapNotes({ ...input, difficulty: 'normal' })
  assert.ok(notes.length > 0)

  for (let index = 0; index < notes.length; index += 1) {
    assert.ok(notes[index].lane >= 0 && notes[index].lane <= 3)
    assert.equal(notes[index].type, 'tap')
    if (index > 0) assert.ok(notes[index].time > notes[index - 1].time)
  }
})

test('mật độ note tăng từ Easy đến Hard', () => {
  const beatmaps = generateDifficultySet(input)
  assert.ok(beatmaps[0].notes.length < beatmaps[1].notes.length)
  assert.ok(beatmaps[1].notes.length < beatmaps[2].notes.length)
})

test('kết quả sinh beatmap có tính xác định', () => {
  const first = generateBeatmapNotes({ ...input, difficulty: 'hard' })
  const second = generateBeatmapNotes({ ...input, difficulty: 'hard' })
  assert.deepEqual(first, second)
})

test('từ chối BPM và độ khó không hợp lệ', () => {
  assert.throws(() => generateBeatmapNotes({ ...input, bpm: 0, difficulty: 'easy' }))
  assert.throws(() => generateBeatmapNotes({ ...input, difficulty: 'expert' }))
})
