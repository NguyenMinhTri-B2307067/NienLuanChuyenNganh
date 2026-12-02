<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { generateDifficultySet } from '../utils/beatmap'

const MAX_FILE_SIZE = 30 * 1024 * 1024
const BAR_COUNT = 96

const fileInput = ref(null)
const selectedFile = ref(null)
const previewUrl = ref('')
const waveform = ref([])
const detectedPeaks = ref([])
const analyzing = ref(false)
const saving = ref(false)
const generatingBeatmaps = ref(false)
const error = ref('')
const savedSong = ref(null)
const savedBeatmaps = ref([])
const analysis = ref(null)
const form = ref({
  title: '',
  artist: 'Unknown Artist',
  genre: 'Electronic',
  bpm: 120,
})

const canSave = computed(() => (
  selectedFile.value
  && analysis.value
  && form.value.title.trim()
  && form.value.artist.trim()
  && !analyzing.value
  && !saving.value
))

const formattedDuration = computed(() => formatTime(analysis.value?.duration || 0))
const formattedSize = computed(() => formatBytes(selectedFile.value?.size || 0))
const canGenerateBeatmaps = computed(() => (
  savedSong.value
  && analysis.value
  && !generatingBeatmaps.value
))
const normalBeatmap = computed(() => savedBeatmaps.value.find((item) => item.difficulty === 'normal'))

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
})

function openFilePicker() {
  fileInput.value?.click()
}

function handleDrop(event) {
  const [file] = event.dataTransfer?.files || []
  if (file) processFile(file)
}

function handleFileInput(event) {
  const [file] = event.target.files || []
  if (file) processFile(file)
  event.target.value = ''
}

async function processFile(file) {
  error.value = ''
  savedSong.value = null
  savedBeatmaps.value = []

  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!['mp3', 'wav'].includes(extension)) {
    error.value = 'Chỉ chấp nhận file MP3 hoặc WAV.'
    return
  }
  if (file.size > MAX_FILE_SIZE) {
    error.value = 'File âm thanh không được vượt quá 30 MB.'
    return
  }

  analyzing.value = true
  waveform.value = []
  detectedPeaks.value = []

  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = URL.createObjectURL(file)
  selectedFile.value = file
  form.value.title = file.name.replace(/\.[^.]+$/, '')

  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) {
    error.value = 'Trình duyệt không hỗ trợ Web Audio API.'
    analyzing.value = false
    return
  }

  const audioContext = new AudioContextClass()
  try {
    const arrayBuffer = await file.arrayBuffer()
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0))
    waveform.value = createWaveform(audioBuffer, BAR_COUNT)

    const beatAnalysis = analyzeEnergy(audioBuffer)
    detectedPeaks.value = beatAnalysis.peaks
    form.value.bpm = beatAnalysis.bpm
    analysis.value = {
      duration: audioBuffer.duration,
      sampleRate: audioBuffer.sampleRate,
      channels: audioBuffer.numberOfChannels,
      peakCount: beatAnalysis.peaks.length,
      confidence: beatAnalysis.confidence,
    }
  } catch (decodeError) {
    selectedFile.value = null
    analysis.value = null
    error.value = `Không thể giải mã file âm thanh: ${decodeError.message}`
  } finally {
    await audioContext.close().catch(() => {})
    analyzing.value = false
  }
}

async function saveSong() {
  if (!canSave.value) return
  saving.value = true
  error.value = ''
  savedSong.value = null

  const payload = new FormData()
  payload.append('audio', selectedFile.value)
  payload.append('title', form.value.title.trim())
  payload.append('artist', form.value.artist.trim())
  payload.append('genre', form.value.genre)
  payload.append('bpm', String(Math.round(Number(form.value.bpm))))
  payload.append('duration', String(analysis.value.duration))

  try {
    const response = await fetch('/api/songs/upload', {
      method: 'POST',
      body: payload,
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || 'Không thể lưu bài hát')
    savedSong.value = result.data
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    saving.value = false
  }
}

async function generateAndSaveBeatmaps() {
  if (!canGenerateBeatmaps.value) return
  generatingBeatmaps.value = true
  error.value = ''

  try {
    const generated = generateDifficultySet({
      peaks: detectedPeaks.value,
      duration: analysis.value.duration,
      bpm: Math.round(Number(form.value.bpm)),
    })

    const results = await Promise.all(generated.map(async ({ difficulty, notes }) => {
      const response = await fetch('/api/beatmaps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          songId: savedSong.value.id,
          difficulty,
          bpm: Math.round(Number(form.value.bpm)),
          offsetMs: 0,
          notes,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || `Không thể lưu beatmap ${difficulty}`)
      return { ...result.data, noteCount: notes.length }
    }))

    savedBeatmaps.value = results
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    generatingBeatmaps.value = false
  }
}

function difficultyLabel(difficulty) {
  return { easy: 'Easy', normal: 'Normal', hard: 'Hard' }[difficulty] || difficulty
}

function createWaveform(audioBuffer, barCount) {
  const channel = audioBuffer.getChannelData(0)
  const blockSize = Math.max(1, Math.floor(channel.length / barCount))
  const values = []

  for (let bar = 0; bar < barCount; bar += 1) {
    const start = bar * blockSize
    const end = Math.min(channel.length, start + blockSize)
    let peak = 0
    for (let index = start; index < end; index += 1) {
      peak = Math.max(peak, Math.abs(channel[index]))
    }
    values.push(peak)
  }

  const maximum = Math.max(...values, 0.01)
  return values.map((value) => Math.max(0.08, value / maximum))
}

function analyzeEnergy(audioBuffer) {
  const channel = audioBuffer.getChannelData(0)
  const windowSize = Math.max(256, Math.floor(audioBuffer.sampleRate * 0.05))
  const energies = []

  for (let start = 0; start < channel.length; start += windowSize) {
    let sum = 0
    const end = Math.min(channel.length, start + windowSize)
    for (let index = start; index < end; index += 1) sum += Math.abs(channel[index])
    energies.push(sum / Math.max(1, end - start))
  }

  const average = energies.reduce((total, value) => total + value, 0) / Math.max(1, energies.length)
  const threshold = average * 1.35
  const minimumGap = 0.24
  const peaks = []
  let lastPeakTime = -minimumGap

  for (let index = 1; index < energies.length - 1; index += 1) {
    const time = (index * windowSize) / audioBuffer.sampleRate
    const isLocalPeak = energies[index] > threshold
      && energies[index] > energies[index - 1]
      && energies[index] >= energies[index + 1]
    if (isLocalPeak && time - lastPeakTime >= minimumGap) {
      peaks.push(Number(time.toFixed(3)))
      lastPeakTime = time
    }
  }

  const histogram = new Map()
  for (let index = 1; index < peaks.length; index += 1) {
    const interval = peaks[index] - peaks[index - 1]
    if (interval <= 0) continue
    let bpm = 60 / interval
    while (bpm < 70) bpm *= 2
    while (bpm > 180) bpm /= 2
    const rounded = Math.round(bpm)
    histogram.set(rounded, (histogram.get(rounded) || 0) + 1)
  }

  const sortedCandidates = [...histogram.entries()].sort((a, b) => b[1] - a[1])
  const bpm = sortedCandidates[0]?.[0] || 120
  const matchedIntervals = sortedCandidates[0]?.[1] || 0
  const confidence = peaks.length > 1
    ? Math.min(99, Math.round((matchedIntervals / (peaks.length - 1)) * 100))
    : 0

  return { bpm, confidence, peaks }
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60)
  const remaining = Math.floor(seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remaining}`
}

function formatBytes(bytes) {
  if (!bytes) return '0 MB'
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
</script>

<template>
  <main class="analyze-page">
    <header class="page-heading">
      <div>
        <span>WEB AUDIO LAB</span>
        <h1>Phân tích âm thanh</h1>
        <p>Đọc waveform, phát hiện điểm nhấn và chuẩn bị dữ liệu để sinh beatmap.</p>
      </div>
      <RouterLink to="/">Về thư viện</RouterLink>
    </header>

    <section class="studio-layout">
      <div class="workspace-card">
        <input
          ref="fileInput"
          class="file-input"
          type="file"
          accept=".mp3,.wav,audio/mpeg,audio/wav"
          @change="handleFileInput"
        >

        <button
          class="drop-zone"
          :class="{ ready: selectedFile }"
          type="button"
          @click="openFilePicker"
          @dragover.prevent
          @drop.prevent="handleDrop"
        >
          <span class="upload-icon">♫</span>
          <strong>{{ selectedFile ? selectedFile.name : 'Chọn file MP3 hoặc WAV' }}</strong>
          <small>{{ selectedFile ? `${formattedSize} · nhấn để chọn file khác` : 'Kéo thả file vào đây hoặc nhấn để duyệt' }}</small>
        </button>

        <div v-if="analyzing" class="analysis-loading">
          <span></span>
          <p>Đang giải mã và phân tích tín hiệu…</p>
        </div>

        <template v-if="analysis && !analyzing">
          <div class="waveform-card">
            <div class="waveform-heading">
              <div><span>WAVEFORM</span><strong>{{ form.title }}</strong></div>
              <time>{{ formattedDuration }}</time>
            </div>
            <div class="waveform" aria-label="Waveform của bài hát">
              <i
                v-for="(height, index) in waveform"
                :key="index"
                :style="{ height: `${height * 100}%` }"
              ></i>
            </div>
            <audio :src="previewUrl" controls preload="metadata"></audio>
          </div>

          <div class="metrics-grid">
            <article><small>BPM ƯỚC LƯỢNG</small><strong>{{ form.bpm }}</strong><span>{{ analysis.confidence }}% tin cậy</span></article>
            <article><small>ĐIỂM NHẤN</small><strong>{{ analysis.peakCount }}</strong><span>onset candidates</span></article>
            <article><small>SAMPLE RATE</small><strong>{{ (analysis.sampleRate / 1000).toFixed(1) }}k</strong><span>{{ analysis.channels }} channel</span></article>
            <article><small>THỜI LƯỢNG</small><strong>{{ formattedDuration }}</strong><span>{{ formattedSize }}</span></article>
          </div>

          <div class="timeline-preview">
            <span>PEAK TIMELINE</span>
            <div class="timeline-track">
              <i
                v-for="peak in detectedPeaks"
                :key="peak"
                :style="{ left: `${Math.min(100, (peak / analysis.duration) * 100)}%` }"
              ></i>
            </div>
          </div>
        </template>
      </div>

      <aside class="metadata-card">
        <div class="card-heading"><span>TRACK DATA</span><b>01</b></div>

        <label>
          <span>Tên bài hát</span>
          <input v-model="form.title" type="text" placeholder="Tên bài hát">
        </label>
        <label>
          <span>Nghệ sĩ</span>
          <input v-model="form.artist" type="text" placeholder="Tên nghệ sĩ">
        </label>
        <label>
          <span>Thể loại</span>
          <select v-model="form.genre">
            <option>Electronic</option>
            <option>Pop</option>
            <option>Piano</option>
            <option>Lo-fi</option>
            <option>Rock</option>
            <option>Other</option>
          </select>
        </label>
        <label>
          <span>BPM xác nhận</span>
          <input v-model.number="form.bpm" type="number" min="30" max="300">
          <small>Có thể điều chỉnh nếu kết quả tự động chưa chính xác.</small>
        </label>

        <button class="save-button" type="button" :disabled="!canSave" @click="saveSong">
          {{ saving ? 'Đang tải lên…' : 'Lưu vào thư viện' }}
        </button>

        <p v-if="error" class="status-message error">{{ error }}</p>
        <div v-if="savedSong" class="status-message success">
          <strong>Đã lưu “{{ savedSong.title }}”</strong>
          <span>File và metadata đã được ghi vào MySQL.</span>
        </div>

        <button
          v-if="savedSong && savedBeatmaps.length === 0"
          class="beatmap-button"
          type="button"
          :disabled="!canGenerateBeatmaps"
          @click="generateAndSaveBeatmaps"
        >
          {{ generatingBeatmaps ? 'Đang sinh beatmap…' : 'Sinh Easy / Normal / Hard' }}
        </button>

        <div v-if="savedBeatmaps.length" class="beatmap-results">
          <div class="beatmap-title"><span>BEATMAP READY</span><b>3 độ khó</b></div>
          <article v-for="beatmap in savedBeatmaps" :key="beatmap.id">
            <span>{{ difficultyLabel(beatmap.difficulty) }}</span>
            <strong>{{ beatmap.noteCount }} notes</strong>
          </article>
          <RouterLink
            v-if="normalBeatmap"
            :to="{ path: '/game', query: { songId: savedSong.id, beatmapId: normalBeatmap.id } }"
          >Chơi Normal</RouterLink>
        </div>

        <div class="next-step">
          <span>BƯỚC TIẾP THEO</span>
          <p v-if="savedBeatmaps.length">Mở Rhythm Game và đồng bộ note với thời gian phát âm thanh.</p>
          <p v-else>Lưu bài hát, sau đó sinh ba beatmap từ BPM và các điểm nhấn.</p>
        </div>
      </aside>
    </section>
  </main>
</template>

<style scoped>
.analyze-page{min-height:calc(100vh - 92px);padding:32px;color:#f6f8fb;background:radial-gradient(circle at 25% 5%,rgba(36,211,132,.12),transparent 26%),#070910}.page-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:30px;max-width:1220px;margin:0 auto 28px}.page-heading span,.card-heading span,.timeline-preview>span{color:#42fa83;font-size:.72rem;font-weight:900;letter-spacing:.16em}.page-heading h1{margin:8px 0;font-size:clamp(2rem,5vw,4.6rem);line-height:1}.page-heading p{max-width:620px;margin:0;color:#979dac;font-size:1rem}.page-heading>a{padding:11px 16px;border:1px solid rgba(255,255,255,.12);border-radius:10px;color:white;text-decoration:none}.studio-layout{max-width:1220px;display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:18px;margin:auto}.workspace-card,.metadata-card{border:1px solid rgba(255,255,255,.08);border-radius:18px;background:#12151d}.workspace-card{padding:18px}.file-input{display:none}.drop-zone{width:100%;min-height:145px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;border:1px dashed #4b5262;border-radius:14px;color:#f6f8fb;background:#0b0d13;cursor:pointer}.drop-zone:hover,.drop-zone.ready{border-color:#42fa83;background:rgba(66,250,131,.04)}.upload-icon{width:45px;aspect-ratio:1;display:grid;place-items:center;border-radius:12px;color:#07100b;background:#42fa83;font-size:1.3rem}.drop-zone strong{font-size:1rem}.drop-zone small{color:#89909f;font-size:.78rem}.analysis-loading{min-height:280px;display:grid;place-items:center;align-content:center;gap:14px;color:#aab0bd}.analysis-loading span{width:45px;aspect-ratio:1;border:3px solid rgba(66,250,131,.15);border-top-color:#42fa83;border-radius:50%;animation:spin .8s linear infinite}.waveform-card{margin-top:18px;padding:18px;border-radius:14px;background:#0b0d13}.waveform-heading{display:flex;align-items:flex-end;justify-content:space-between}.waveform-heading div{display:grid;gap:5px}.waveform-heading span{color:#7f8696;font-size:.68rem;letter-spacing:.12em}.waveform-heading strong{font-size:1.05rem}.waveform-heading time{color:#42fa83;font-variant-numeric:tabular-nums}.waveform{height:160px;display:flex;align-items:center;gap:3px;margin:18px 0}.waveform i{min-width:2px;flex:1;border-radius:2px;background:linear-gradient(#42fa83,#3e75f7);box-shadow:0 0 8px rgba(66,250,131,.14)}audio{width:100%;height:38px}.metrics-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:14px}.metrics-grid article{display:grid;gap:5px;padding:14px;border:1px solid rgba(255,255,255,.06);border-radius:12px;background:#171a23}.metrics-grid small{color:#747b8b;font-size:.63rem;letter-spacing:.1em}.metrics-grid strong{font-size:1.55rem}.metrics-grid span{color:#8f96a5;font-size:.72rem}.timeline-preview{margin-top:14px;padding:17px;border-radius:12px;background:#171a23}.timeline-track{position:relative;height:28px;margin-top:12px;border-radius:8px;background:#090b10}.timeline-track i{position:absolute;top:5px;width:2px;height:18px;background:#42fa83}.metadata-card{height:max-content;padding:21px;position:sticky;top:20px}.card-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:22px}.card-heading b{color:#414653;font-size:1.8rem}.metadata-card label{display:grid;gap:7px;margin-top:15px}.metadata-card label>span{color:#aab0bd;font-size:.8rem;font-weight:700}.metadata-card input,.metadata-card select{width:100%;min-height:45px;padding:0 12px;border:1px solid rgba(255,255,255,.09);border-radius:9px;outline:0;color:white;background:#0a0c11;font:inherit}.metadata-card input:focus,.metadata-card select:focus{border-color:#42fa83}.metadata-card label small{color:#737a89;font-size:.72rem;line-height:1.4}.save-button,.beatmap-button{width:100%;min-height:48px;margin-top:23px;border:0;border-radius:10px;color:#061009;background:#42fa83;font-weight:900;cursor:pointer}.beatmap-button{margin-top:12px;color:#d9ffe6;border:1px solid rgba(66,250,131,.32);background:rgba(66,250,131,.1)}.save-button:disabled,.beatmap-button:disabled{cursor:not-allowed;filter:grayscale(1);opacity:.38}.status-message{display:grid;gap:6px;margin:14px 0 0;padding:13px;border-radius:9px;font-size:.8rem;line-height:1.45}.status-message.error{color:#ff9db2;background:rgba(255,78,117,.1)}.status-message.success{color:#bafbd1;background:rgba(66,250,131,.1)}.beatmap-results{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:14px;padding:13px;border:1px solid rgba(66,250,131,.18);border-radius:10px;background:rgba(66,250,131,.05)}.beatmap-title{grid-column:1/-1;display:flex;justify-content:space-between;color:#42fa83;font-size:.68rem;letter-spacing:.08em}.beatmap-results article{display:grid;gap:3px;padding:9px 5px;border-radius:7px;background:#0a0d11;text-align:center}.beatmap-results article span{color:#8d94a3;font-size:.7rem}.beatmap-results article strong{font-size:.78rem}.beatmap-results>a{grid-column:1/-1;padding:10px;border-radius:7px;color:#061009;background:#42fa83;font-weight:900;text-align:center;text-decoration:none}.next-step{margin-top:22px;padding-top:18px;border-top:1px solid rgba(255,255,255,.08)}.next-step span{color:#6d7483;font-size:.65rem;letter-spacing:.12em}.next-step p{margin:7px 0 0;color:#9299a8;font-size:.78rem;line-height:1.5}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:900px){.studio-layout{grid-template-columns:1fr}.metadata-card{position:static}.metrics-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:620px){.analyze-page{padding:22px 12px 110px}.page-heading{display:block}.page-heading>a{display:inline-block;margin-top:18px}.workspace-card{padding:11px}.waveform{height:110px;gap:2px}.metrics-grid{grid-template-columns:1fr 1fr}}
</style>
