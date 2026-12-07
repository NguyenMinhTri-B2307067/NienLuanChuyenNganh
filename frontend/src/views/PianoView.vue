<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const notes = [
  { id: 'C4', label: 'C', key: 'A', frequency: 261.63, type: 'white' },
  { id: 'CS4', label: 'C♯', key: 'W', frequency: 277.18, type: 'black', position: 12.5 },
  { id: 'D4', label: 'D', key: 'S', frequency: 293.66, type: 'white' },
  { id: 'DS4', label: 'D♯', key: 'E', frequency: 311.13, type: 'black', position: 25 },
  { id: 'E4', label: 'E', key: 'D', frequency: 329.63, type: 'white' },
  { id: 'F4', label: 'F', key: 'F', frequency: 349.23, type: 'white' },
  { id: 'FS4', label: 'F♯', key: 'T', frequency: 369.99, type: 'black', position: 50 },
  { id: 'G4', label: 'G', key: 'G', frequency: 392, type: 'white' },
  { id: 'GS4', label: 'G♯', key: 'Y', frequency: 415.3, type: 'black', position: 62.5 },
  { id: 'A4', label: 'A', key: 'H', frequency: 440, type: 'white' },
  { id: 'AS4', label: 'A♯', key: 'U', frequency: 466.16, type: 'black', position: 75 },
  { id: 'B4', label: 'B', key: 'J', frequency: 493.88, type: 'white' },
  { id: 'C5', label: 'C', key: 'K', frequency: 523.25, type: 'white' },
]

const whiteNotes = notes.filter((note) => note.type === 'white')
const blackNotes = notes.filter((note) => note.type === 'black')
const noteByKey = new Map(notes.map((note) => [note.key.toLowerCase(), note]))

const waveform = ref('triangle')
const octave = ref(0)
const volume = ref(70)
const release = ref(0.8)
const sustain = ref(true)
const bpm = ref(120)
const metronomeOn = ref(false)
const metronomeBeat = ref(0)
const activeNoteIds = ref([])
const isRecording = ref(false)
const isPlayingRecording = ref(false)
const recordedEvents = ref([])
const recordStartedAt = ref(0)
const recordingElapsed = ref(0)
const hasSavedTake = ref(false)
const status = ref('Chạm một phím để bắt đầu')
const visualizer = ref(null)

let audioContext
let masterGain
let analyser
let animationFrame
let playbackTimers = []
let metronomeTimer
let recordingTimer
const voices = new Map()
const pressedKeys = new Set()

const octaveLabel = computed(() => (octave.value > 0 ? `+${octave.value}` : `${octave.value}`))
const recordingDuration = computed(() => {
  if (isRecording.value) return Math.max(1, Math.ceil(recordingElapsed.value / 1000))
  const lastEvent = recordedEvents.value.at(-1)
  return lastEvent ? Math.max(1, Math.ceil(lastEvent.at / 1000)) : 0
})

function ensureAudio() {
  if (!audioContext) {
    audioContext = new AudioContext()
    masterGain = audioContext.createGain()
    analyser = audioContext.createAnalyser()
    analyser.fftSize = 128
    masterGain.gain.value = volume.value / 100
    masterGain.connect(analyser)
    analyser.connect(audioContext.destination)
    nextTick(drawVisualizer)
  }

  if (audioContext.state === 'suspended') audioContext.resume()
}

function updateActiveNotes() {
  activeNoteIds.value = [...voices.keys()]
}

function captureEvent(note, action) {
  if (!isRecording.value || isPlayingRecording.value) return
  recordedEvents.value.push({
    noteId: note.id,
    action,
    octave: octave.value,
    at: performance.now() - recordStartedAt.value,
  })
}

function playNote(note, capture = true, octaveShift = octave.value) {
  ensureAudio()
  if (voices.has(note.id)) return

  const oscillator = audioContext.createOscillator()
  const noteGain = audioContext.createGain()
  const now = audioContext.currentTime

  oscillator.type = waveform.value
  oscillator.frequency.value = note.frequency * (2 ** octaveShift)
  noteGain.gain.setValueAtTime(0.0001, now)
  noteGain.gain.exponentialRampToValueAtTime(0.72, now + 0.018)
  oscillator.connect(noteGain)
  noteGain.connect(masterGain)
  oscillator.start(now)

  voices.set(note.id, { oscillator, noteGain })
  updateActiveNotes()
  status.value = `${note.label}${note.id.endsWith('5') ? '5' : '4'} · ${note.key}`
  if (capture) captureEvent(note, 'down')
}

function stopNote(note, capture = true) {
  const voice = voices.get(note.id)
  if (!voice || !audioContext) return

  const now = audioContext.currentTime
  const tail = sustain.value ? release.value : 0.08
  voice.noteGain.gain.cancelScheduledValues(now)
  voice.noteGain.gain.setValueAtTime(Math.max(voice.noteGain.gain.value, 0.0001), now)
  voice.noteGain.gain.exponentialRampToValueAtTime(0.0001, now + tail)
  voice.oscillator.stop(now + tail + 0.03)
  voices.delete(note.id)
  updateActiveNotes()
  if (capture) captureEvent(note, 'up')
}

function stopAllNotes() {
  notes.forEach((note) => stopNote(note, false))
  pressedKeys.clear()
}

function handleKeyDown(event) {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  const note = noteByKey.get(event.key.toLowerCase())
  if (!note || pressedKeys.has(note.id)) return
  event.preventDefault()
  pressedKeys.add(note.id)
  playNote(note)
}

function handleKeyUp(event) {
  const note = noteByKey.get(event.key.toLowerCase())
  if (!note) return
  event.preventDefault()
  pressedKeys.delete(note.id)
  stopNote(note)
}

function pointerDown(note, event) {
  event.currentTarget.setPointerCapture?.(event.pointerId)
  playNote(note)
}

function changeVolume() {
  if (!masterGain || !audioContext) return
  masterGain.gain.setTargetAtTime(volume.value / 100, audioContext.currentTime, 0.02)
}

function toggleRecording() {
  if (isRecording.value) {
    isRecording.value = false
    clearInterval(recordingTimer)
    stopAllNotes()
    status.value = `Đã ghi ${recordingDuration.value} giây`
    return
  }

  stopPlayback()
  recordedEvents.value = []
  recordStartedAt.value = performance.now()
  recordingElapsed.value = 0
  isRecording.value = true
  recordingTimer = window.setInterval(() => {
    recordingElapsed.value = performance.now() - recordStartedAt.value
  }, 100)
  status.value = 'Đang ghi lại phần trình diễn…'
}

function playRecording() {
  if (!recordedEvents.value.length || isPlayingRecording.value) return
  stopAllNotes()
  ensureAudio()
  isPlayingRecording.value = true
  status.value = 'Đang phát bản ghi…'

  recordedEvents.value.forEach((event) => {
    const note = notes.find((item) => item.id === event.noteId)
    if (!note) return
    playbackTimers.push(setTimeout(() => {
      if (event.action === 'down') playNote(note, false, Number(event.octave || 0))
      else stopNote(note, false)
    }, event.at))
  })

  const lastAt = recordedEvents.value.at(-1)?.at || 0
  playbackTimers.push(setTimeout(() => {
    isPlayingRecording.value = false
    stopAllNotes()
    status.value = 'Phát lại hoàn tất'
  }, lastAt + Math.max(900, release.value * 1000)))
}

function stopPlayback() {
  playbackTimers.forEach(clearTimeout)
  playbackTimers = []
  isPlayingRecording.value = false
  stopAllNotes()
}

function clearRecording() {
  stopPlayback()
  clearInterval(recordingTimer)
  isRecording.value = false
  recordedEvents.value = []
  recordingElapsed.value = 0
  status.value = 'Bản ghi đã được xóa'
}

function saveRecording() {
  if (!recordedEvents.value.length) return
  localStorage.setItem('emptee-piano-take', JSON.stringify({
    events: recordedEvents.value,
    waveform: waveform.value,
    bpm: bpm.value,
    savedAt: new Date().toISOString(),
  }))
  hasSavedTake.value = true
  status.value = 'Đã lưu bản ghi trên trình duyệt'
}

function restoreRecording() {
  try {
    const saved = JSON.parse(localStorage.getItem('emptee-piano-take') || 'null')
    if (!saved?.events?.length) return
    stopPlayback()
    recordedEvents.value = saved.events
    waveform.value = saved.waveform || waveform.value
    bpm.value = Number(saved.bpm || bpm.value)
    status.value = `Đã khôi phục bản ghi ${recordingDuration.value} giây`
  } catch {
    localStorage.removeItem('emptee-piano-take')
    hasSavedTake.value = false
  }
}

function playMetronomeClick() {
  ensureAudio()
  metronomeBeat.value = (metronomeBeat.value % 4) + 1
  const oscillator = audioContext.createOscillator()
  const clickGain = audioContext.createGain()
  const now = audioContext.currentTime
  oscillator.frequency.value = metronomeBeat.value === 1 ? 1200 : 820
  clickGain.gain.setValueAtTime(0.16, now)
  clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055)
  oscillator.connect(clickGain)
  clickGain.connect(masterGain)
  oscillator.start(now)
  oscillator.stop(now + 0.06)
}

function startMetronome() {
  clearInterval(metronomeTimer)
  metronomeOn.value = true
  metronomeBeat.value = 0
  playMetronomeClick()
  metronomeTimer = window.setInterval(playMetronomeClick, 60000 / bpm.value)
}

function stopMetronome() {
  clearInterval(metronomeTimer)
  metronomeOn.value = false
  metronomeBeat.value = 0
}

function toggleMetronome() {
  if (metronomeOn.value) stopMetronome()
  else startMetronome()
}

watch(bpm, () => {
  if (metronomeOn.value) startMetronome()
})

function drawVisualizer() {
  const canvas = visualizer.value
  if (!canvas || !analyser) return
  const context = canvas.getContext('2d')
  const data = new Uint8Array(analyser.frequencyBinCount)

  const render = () => {
    animationFrame = requestAnimationFrame(render)
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const ratio = window.devicePixelRatio || 1
    if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
      canvas.width = width * ratio
      canvas.height = height * ratio
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    analyser.getByteFrequencyData(data)
    context.clearRect(0, 0, width, height)
    const gradient = context.createLinearGradient(0, 0, width, 0)
    gradient.addColorStop(0, '#7c5cff')
    gradient.addColorStop(0.5, '#35e8ff')
    gradient.addColorStop(1, '#44ff9a')
    context.fillStyle = gradient
    const gap = 4
    const barWidth = Math.max(3, (width - gap * data.length) / data.length)
    data.forEach((value, index) => {
      const barHeight = Math.max(2, (value / 255) * (height - 10))
      context.globalAlpha = 0.35 + value / 360
      context.fillRect(index * (barWidth + gap), height - barHeight, barWidth, barHeight)
    })
    context.globalAlpha = 1
  }
  render()
}

onMounted(() => {
  hasSavedTake.value = Boolean(localStorage.getItem('emptee-piano-take'))
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  window.addEventListener('blur', stopAllNotes)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  window.removeEventListener('blur', stopAllNotes)
  stopPlayback()
  stopMetronome()
  clearInterval(recordingTimer)
  cancelAnimationFrame(animationFrame)
  audioContext?.close()
})
</script>

<template>
  <main class="piano-studio">
    <header class="studio-header">
      <RouterLink class="back-button" to="/" aria-label="Về thư viện">E</RouterLink>
      <div>
        <small>EMPTEE LABS / INSTRUMENT</small>
        <h1>Piano Studio</h1>
      </div>
      <div class="header-status">
        <span :class="{ recording: isRecording }"></span>
        {{ isRecording ? 'ĐANG GHI' : 'AUDIO READY' }}
      </div>
    </header>

    <section class="studio-stage">
      <div class="stage-heading">
        <div>
          <small>LIVE SYNTHESIZER</small>
          <h2>Chạm phím. Tạo giai điệu.</h2>
          <p>Dùng A–K trên bàn phím hoặc chơi trực tiếp bằng chuột.</p>
        </div>
        <div class="now-playing">
          <span>NOW PLAYING</span>
          <strong>{{ status }}</strong>
        </div>
      </div>

      <canvas ref="visualizer" class="visualizer" aria-label="Phổ âm thanh"></canvas>

      <div class="keyboard-shell">
        <div class="keyboard-glow"></div>
        <div class="piano-keys" aria-label="Đàn piano ảo">
          <button
            v-for="note in whiteNotes"
            :key="note.id"
            :class="['piano-key', 'white-key', { active: activeNoteIds.includes(note.id) }]"
            type="button"
            :aria-label="`${note.label}, phím ${note.key}`"
            @pointerdown="pointerDown(note, $event)"
            @pointerup="stopNote(note)"
            @pointercancel="stopNote(note)"
            @pointerleave="stopNote(note)"
          >
            <span>{{ note.label }}</span>
            <kbd>{{ note.key }}</kbd>
          </button>

          <button
            v-for="note in blackNotes"
            :key="note.id"
            :class="['piano-key', 'black-key', { active: activeNoteIds.includes(note.id) }]"
            :style="{ '--position': `${note.position}%` }"
            type="button"
            :aria-label="`${note.label}, phím ${note.key}`"
            @pointerdown="pointerDown(note, $event)"
            @pointerup="stopNote(note)"
            @pointercancel="stopNote(note)"
            @pointerleave="stopNote(note)"
          >
            <span>{{ note.label }}</span>
            <kbd>{{ note.key }}</kbd>
          </button>
        </div>
      </div>
    </section>

    <section class="control-deck">
      <div class="control-group sound-control">
        <small>SOUND</small>
        <label>
          <span>Waveform</span>
          <select v-model="waveform">
            <option value="sine">Sine</option>
            <option value="triangle">Triangle</option>
            <option value="square">Square</option>
            <option value="sawtooth">Sawtooth</option>
          </select>
        </label>
        <div class="octave-control">
          <span>Octave</span>
          <button type="button" :disabled="octave <= -1" @click="octave--">−</button>
          <strong>{{ octaveLabel }}</strong>
          <button type="button" :disabled="octave >= 1" @click="octave++">+</button>
        </div>
        <div class="metronome-control">
          <label>
            <span>Tốc độ nhịp <b>{{ bpm }}</b></span>
            <input v-model.number="bpm" type="range" min="60" max="180" step="1">
          </label>
          <button :class="{ active: metronomeOn }" type="button" @click="toggleMetronome">
            <i>{{ metronomeOn ? metronomeBeat : '•' }}</i>
            {{ metronomeOn ? 'Dừng nhịp' : 'Bật nhịp' }}
          </button>
        </div>
      </div>

      <div class="control-group mix-control">
        <small>MIX</small>
        <label>
          <span>Volume <b>{{ volume }}%</b></span>
          <input v-model.number="volume" type="range" min="0" max="100" @input="changeVolume">
        </label>
        <label>
          <span>Độ ngân <b>{{ release.toFixed(1) }}s</b></span>
          <input v-model.number="release" type="range" min="0.1" max="2" step="0.1">
        </label>
        <button :class="['sustain-toggle', { active: sustain }]" type="button" @click="sustain = !sustain">
          Sustain {{ sustain ? 'ON' : 'OFF' }}
        </button>
      </div>

      <div class="control-group record-control">
        <small>RECORDER</small>
        <div class="record-summary">
          <strong>{{ recordedEvents.length ? `${recordingDuration}s` : '--' }}</strong>
          <span>{{ recordedEvents.length ? `${recordedEvents.length} sự kiện` : 'Chưa có bản ghi' }}</span>
        </div>
        <div class="record-actions">
          <button :class="['record-button', { active: isRecording }]" type="button" @click="toggleRecording">
            <span></span>{{ isRecording ? 'Dừng ghi' : 'Ghi âm' }}
          </button>
          <button type="button" :disabled="!recordedEvents.length || isRecording" @click="playRecording">▶ Phát lại</button>
          <button type="button" :disabled="!recordedEvents.length || isRecording" @click="saveRecording">Lưu</button>
          <button type="button" :disabled="!hasSavedTake || isRecording" @click="restoreRecording">Khôi phục</button>
          <button type="button" :disabled="!recordedEvents.length" @click="clearRecording">Xóa</button>
        </div>
      </div>
    </section>
  </main>
</template>

<style scoped>
.piano-studio{min-height:100vh;padding:22px 28px 30px;overflow:auto;color:#fff;background:radial-gradient(circle at 78% 15%,rgba(29,185,84,.16),transparent 28%),radial-gradient(circle at 16% 72%,rgba(29,185,84,.08),transparent 30%),#121212;font-family:"Plus Jakarta Sans",system-ui,sans-serif}.studio-header{display:flex;align-items:center;gap:15px;max-width:1440px;margin:0 auto}.back-button{width:46px;aspect-ratio:1;display:grid;place-items:center;border-radius:12px;color:#07110a;background:#1db954;font-weight:800;text-decoration:none;box-shadow:0 0 24px rgba(29,185,84,.22)}.back-button:hover{background:#1ed760}.studio-header>div:nth-child(2){flex:1}.studio-header small,.stage-heading small,.control-group>small{color:#1ed760;font-size:11px;font-weight:800;letter-spacing:.16em}.studio-header h1{margin:3px 0 0;font-size:24px}.header-status{display:flex;align-items:center;gap:9px;padding:11px 15px;border:1px solid rgba(255,255,255,.08);border-radius:99px;color:#a7a7a7;background:#181818;font-size:11px;font-weight:800;letter-spacing:.08em}.header-status>span{width:8px;aspect-ratio:1;border-radius:50%;background:#1db954;box-shadow:0 0 12px rgba(29,185,84,.75)}.header-status>span.recording{background:#ff4b72;box-shadow:0 0 14px #ff4b72;animation:pulse 1s infinite}.studio-stage{max-width:1440px;margin:24px auto 0;padding:28px;border:1px solid rgba(255,255,255,.08);border-radius:20px;background:#181818;box-shadow:0 28px 90px rgba(0,0,0,.32)}.stage-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:25px}.stage-heading h2{margin:7px 0 6px;font-size:clamp(25px,3vw,42px);letter-spacing:-.04em}.stage-heading p{margin:0;color:#a7a7a7;font-size:14px}.now-playing{min-width:240px;padding:13px 16px;border-left:2px solid #1db954;background:linear-gradient(90deg,rgba(29,185,84,.1),transparent)}.now-playing span,.now-playing strong{display:block}.now-playing span{color:#8c8c8c;font-size:10px;font-weight:800;letter-spacing:.15em}.now-playing strong{margin-top:6px;color:#fff;font-size:13px}.visualizer{width:100%;height:78px;display:block;margin:20px 0 14px;opacity:.9}.keyboard-shell{position:relative;padding:18px 18px 22px;border-radius:14px;background:#0d0d0d;box-shadow:inset 0 1px rgba(255,255,255,.06),0 20px 45px rgba(0,0,0,.35)}.keyboard-glow{position:absolute;right:12%;bottom:-10px;left:12%;height:40px;border-radius:50%;background:rgba(29,185,84,.3);filter:blur(30px)}.piano-keys{position:relative;height:270px;display:flex;isolation:isolate;overflow:hidden;border-radius:10px;user-select:none;touch-action:none}.piano-key{border:0;cursor:pointer;transition:transform .07s,background .12s,box-shadow .12s}.piano-key kbd{display:grid;place-items:center;font:800 12px/1 system-ui}.white-key{position:relative;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:10px;padding-bottom:17px;border-right:1px solid #c7c9d2;color:#25283a;background:linear-gradient(180deg,#f8f9ff 0%,#dfe2ec 84%,#c9cedc 100%);box-shadow:inset 0 -9px 0 #b8becc}.white-key:last-of-type{border-right:0}.white-key>span{font-size:12px;font-weight:900}.white-key kbd{width:31px;aspect-ratio:1;border:1px solid #aeb5c7;border-radius:8px;color:#44495b;background:#e9ebf2;box-shadow:0 3px 0 #aeb4c2}.white-key.active{z-index:1;background:linear-gradient(180deg,#e8ffef,#76e99e 86%,#1db954);box-shadow:inset 0 -5px 0 #188f43,0 0 26px rgba(29,185,84,.48)}.black-key{position:absolute;z-index:3;top:0;left:var(--position);width:7.7%;height:61%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:9px;padding:0 3px 13px;transform:translateX(-50%);border:1px solid #303030;border-radius:0 0 9px 9px;color:#d0d0d0;background:linear-gradient(180deg,#242424,#090909 82%,#181818);box-shadow:inset 0 -7px 0 #242424,0 12px 17px rgba(0,0,0,.5)}.black-key>span{font-size:10px}.black-key kbd{width:28px;aspect-ratio:1;border:1px solid #3f3f3f;border-radius:7px;color:#fff;background:#242424}.black-key.active{background:linear-gradient(180deg,#1ed760,#167a38);box-shadow:inset 0 -4px 0 #0f5d29,0 0 28px rgba(29,185,84,.58)}.piano-key.active{transform:translateY(4px)}.black-key.active{transform:translateX(-50%) translateY(3px)}.control-deck{max-width:1440px;display:grid;grid-template-columns:1fr 1.15fr 1.4fr;gap:14px;margin:14px auto 0}.control-group{min-height:164px;padding:18px;border:1px solid rgba(255,255,255,.08);border-radius:14px;background:#181818}.control-group label{display:grid;gap:8px;color:#a7a7a7;font-size:12px}.control-group label>span{display:flex;justify-content:space-between}.control-group label b{color:#fff}.sound-control label{margin-top:18px}.sound-control select{width:100%;padding:10px 35px 10px 11px;border:1px solid rgba(255,255,255,.08);border-radius:10px;outline:0;color:#fff;background:#242424 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8'%3E%3Cpath d='m1 1 5 5 5-5' fill='none' stroke='%23b3b3b3' stroke-width='1.5'/%3E%3C/svg%3E") no-repeat right 12px center;appearance:none}.sound-control select:focus{border-color:#1db954}.octave-control{display:grid;grid-template-columns:1fr 34px 35px 34px;align-items:center;gap:5px;margin-top:12px;color:#a7a7a7;font-size:12px}.octave-control button,.record-actions button{border:1px solid rgba(255,255,255,.08);border-radius:8px;color:#fff;background:#242424;cursor:pointer}.octave-control button:hover:not(:disabled),.record-actions button:hover:not(:disabled){border-color:rgba(29,185,84,.5);color:#1ed760}.octave-control button{height:32px}.octave-control strong{text-align:center}.mix-control{display:grid;grid-template-columns:1fr 1fr;gap:12px 18px}.mix-control>small{grid-column:1/-1}.mix-control input{accent-color:#1db954}.sustain-toggle{grid-column:1/-1;align-self:end;padding:10px;border:1px solid rgba(255,255,255,.08);border-radius:10px;color:#a7a7a7;background:#242424;cursor:pointer}.sustain-toggle.active{border-color:rgba(29,185,84,.4);color:#1ed760;background:rgba(29,185,84,.12)}.record-control{display:grid;grid-template-columns:1fr auto;gap:14px}.record-control>small{grid-column:1/-1}.record-summary strong,.record-summary span{display:block}.record-summary strong{font-size:29px}.record-summary span{margin-top:4px;color:#a7a7a7;font-size:12px}.record-actions{display:flex;align-items:end;gap:7px}.record-actions button{height:38px;padding:0 12px;font-size:12px}.record-actions button:disabled,.octave-control button:disabled{cursor:not-allowed;opacity:.35}.record-button span{width:8px;aspect-ratio:1;display:inline-block;margin-right:6px;border-radius:50%;background:#ff4c72}.record-button.active{border-color:#ff4c72;color:#ff7996;background:rgba(255,76,114,.1)}@keyframes pulse{50%{opacity:.35;transform:scale(.72)}}@media(max-width:920px){.control-deck{grid-template-columns:1fr 1fr}.record-control{grid-column:1/-1}.piano-keys{height:230px}}@media(max-width:640px){.piano-studio{padding:14px 10px 22px}.studio-header{align-items:flex-start}.header-status{padding:9px;font-size:9px}.studio-stage{margin-top:15px;padding:16px 10px}.stage-heading{display:block}.now-playing{min-width:0;margin-top:17px}.visualizer{height:55px}.keyboard-shell{padding:9px}.piano-keys{height:205px}.white-key{padding-bottom:10px}.white-key>span,.black-key>span{display:none}.white-key kbd{width:27px}.black-key{width:9.5%}.black-key kbd{width:23px}.control-deck{grid-template-columns:1fr}.record-control{grid-column:auto}.mix-control{grid-template-columns:1fr}.mix-control>small,.sustain-toggle{grid-column:auto}.record-control{display:block}.record-actions{margin-top:15px;flex-wrap:wrap}}
</style>

<style scoped>
.metronome-control {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: end;
  gap: 10px;
  margin-top: 13px;
}

.metronome-control label {
  margin: 0;
}

.metronome-control input {
  width: 100%;
  accent-color: #1db954;
}

.metronome-control button {
  height: 36px;
  padding: 0 11px;
  border: 1px solid rgba(255, 255, 255, .09);
  border-radius: 9px;
  color: #a7a7a7;
  background: #242424;
  cursor: pointer;
}

.metronome-control button.active {
  border-color: rgba(29, 185, 84, .4);
  color: #1ed760;
  background: rgba(29, 185, 84, .12);
}

.metronome-control i {
  display: inline-grid;
  width: 18px;
  font-style: normal;
}

.sound-control {
  min-height: 220px;
}

.record-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}

@media (max-width: 640px) {
  .record-actions {
    justify-content: flex-start;
  }
}
</style>
