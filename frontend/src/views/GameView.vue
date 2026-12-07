<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resolveAudioSource } from '../utils/audioSource'
import { useAuthStore } from '../stores/auth'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const audioRef = ref(null)
const loading = ref(true)
const error = ref('')
const song = ref(null)
const beatmap = ref(null)
const availableSongs = ref([])
const availableBeatmaps = ref([])
const notes = ref([])
const audioSource = ref('')
const gameState = ref('loading')
const currentTime = ref(0)
const score = ref(0)
const combo = ref(0)
const maxCombo = ref(0)
const perfectCount = ref(0)
const goodCount = ref(0)
const missCount = ref(0)
const judgement = ref('')
const activeLanes = ref([false, false, false, false])
const scoreSaved = ref(false)
const playerName = ref('Guest')
const scoreSaveState = ref('idle')
const scoreSaveError = ref('')

const KEYS = ['D', 'F', 'J', 'K']
const APPROACH_TIME = 1800
const PERFECT_WINDOW = 60
const GOOD_WINDOW = 130
let animationFrame = 0
let judgementTimer = 0

const visibleNotes = computed(() => notes.value
  .filter((note) => note.status === 'pending')
  .filter((note) => note.time >= currentTime.value - GOOD_WINDOW && note.time <= currentTime.value + APPROACH_TIME)
  .map((note) => {
    const progress = 1 - ((note.time - currentTime.value) / APPROACH_TIME)
    return { ...note, top: Math.max(-4, Math.min(94, progress * 88)) }
  }))

const progress = computed(() => {
  const durationMs = Number(song.value?.duration || 0) * 1000
  return durationMs ? Math.min(100, (currentTime.value / durationMs) * 100) : 0
})

const judgedCount = computed(() => perfectCount.value + goodCount.value + missCount.value)
const accuracy = computed(() => {
  if (!judgedCount.value) return 100
  const points = perfectCount.value * 100 + goodCount.value * 60
  return Number(((points / (judgedCount.value * 100)) * 100).toFixed(2))
})

const grade = computed(() => {
  if (accuracy.value >= 95) return 'S'
  if (accuracy.value >= 90) return 'A'
  if (accuracy.value >= 80) return 'B'
  if (accuracy.value >= 70) return 'C'
  return 'D'
})

onMounted(async () => {
  playerName.value = auth.user?.displayName || 'Guest'
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('keyup', handleKeyUp)
  await loadGame()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(animationFrame)
  clearTimeout(judgementTimer)
  window.removeEventListener('keydown', handleKeyDown)
  window.removeEventListener('keyup', handleKeyUp)
  audioRef.value?.pause()
})

async function loadGame() {
  audioRef.value?.pause()
  loading.value = true
  error.value = ''
  gameState.value = 'loading'

  try {
    const requestedSongId = Number(route.query.songId || 0)
    const requestedBeatmapId = Number(route.query.beatmapId || 0)

    const songsResponse = await fetch('/api/songs')
    const songsResult = await songsResponse.json()
    if (!songsResponse.ok) throw new Error(songsResult.message || 'Không tải được thư viện bài hát')

    availableSongs.value = (songsResult.data || []).filter((item) => (
      item.sourceType !== 'spotify' && item.audioUrl && item.beatmapCount > 0
    ))
    const selectedSong = availableSongs.value.find((item) => item.id === requestedSongId)
      || availableSongs.value[0]
    if (!selectedSong) throw new Error('Chưa có bài hát phù hợp để chơi Rhythm Game')

    const listResponse = await fetch(`/api/songs/${selectedSong.id}/beatmaps`)
    const listResult = await listResponse.json()
    if (!listResponse.ok) throw new Error(listResult.message || 'Không tải được danh sách beatmap')

    song.value = selectedSong
    availableBeatmaps.value = listResult.data || []
    audioSource.value = resolveAudioSource(song.value)

    const selected = availableBeatmaps.value.find((item) => item.id === requestedBeatmapId)
      || availableBeatmaps.value.find((item) => item.difficulty === 'normal')
      || availableBeatmaps.value[0]
    if (!selected) throw new Error('Bài hát này chưa có beatmap')

    await loadBeatmap(selected.id, false)
    await router.replace({
      path: '/game',
      query: { songId: selectedSong.id, beatmapId: selected.id },
    })
    await nextTick()
    audioRef.value?.load()
    gameState.value = 'ready'
  } catch (requestError) {
    error.value = requestError.message
    gameState.value = 'error'
  } finally {
    loading.value = false
  }
}

async function selectSong(event) {
  if (gameState.value === 'playing') return
  const songId = Number(event.target.value)
  if (!songId || songId === song.value?.id) return

  await router.replace({ path: '/game', query: { songId } })
  await loadGame()
}

async function loadBeatmap(id, updateRoute = true) {
  const response = await fetch(`/api/beatmaps/${id}`)
  const result = await response.json()
  if (!response.ok) throw new Error(result.message || 'Không tải được beatmap')

  beatmap.value = result.data
  notes.value = result.data.notes.map((note, index) => ({
    ...note,
    id: `${result.data.id}-${index}`,
    status: 'pending',
  }))
  resetStats()

  if (updateRoute) {
    await router.replace({
      path: '/game',
      query: { songId: song.value.id, beatmapId: result.data.id },
    })
  }
}

async function selectBeatmap(item) {
  if (gameState.value === 'playing') return
  audioRef.value?.pause()
  try {
    await loadBeatmap(item.id)
    gameState.value = 'ready'
  } catch (requestError) {
    error.value = requestError.message
    gameState.value = 'error'
  }
}

async function startGame() {
  if (!audioRef.value || !beatmap.value) return
  playerName.value = auth.user?.displayName || 'Guest'
  resetStats()
  audioRef.value.currentTime = 0
  try {
    await audioRef.value.play()
    gameState.value = 'playing'
    tick()
  } catch (playError) {
    error.value = playError.message || 'Trình duyệt không cho phép phát âm thanh'
    gameState.value = 'error'
  }
}

async function resumeGame() {
  if (!audioRef.value) return
  await audioRef.value.play()
  gameState.value = 'playing'
  tick()
}

function togglePause() {
  if (gameState.value === 'playing') {
    audioRef.value?.pause()
    gameState.value = 'paused'
    cancelAnimationFrame(animationFrame)
  } else if (gameState.value === 'paused') {
    resumeGame()
  }
}

function tick() {
  cancelAnimationFrame(animationFrame)
  const update = () => {
    if (gameState.value !== 'playing' || !audioRef.value) return
    currentTime.value = audioRef.value.currentTime * 1000

    for (const note of notes.value) {
      if (note.status === 'pending' && note.time < currentTime.value - GOOD_WINDOW) {
        applyJudgement(note, 'Miss')
      }
    }
    animationFrame = requestAnimationFrame(update)
  }
  animationFrame = requestAnimationFrame(update)
}

function judgeLane(lane) {
  activeLanes.value[lane] = true
  window.setTimeout(() => { activeLanes.value[lane] = false }, 90)
  if (gameState.value !== 'playing') return

  const candidates = notes.value
    .filter((note) => note.status === 'pending' && note.lane === lane)
    .map((note) => ({ note, delta: Math.abs(note.time - currentTime.value) }))
    .sort((a, b) => a.delta - b.delta)
  const closest = candidates[0]
  if (!closest || closest.delta > GOOD_WINDOW) return

  applyJudgement(closest.note, closest.delta <= PERFECT_WINDOW ? 'Perfect' : 'Good')
}

function applyJudgement(note, result) {
  if (note.status !== 'pending') return
  note.status = result.toLowerCase()

  if (result === 'Perfect') {
    perfectCount.value += 1
    combo.value += 1
    score.value += 1000 + Math.min(combo.value, 100) * 10
  } else if (result === 'Good') {
    goodCount.value += 1
    combo.value += 1
    score.value += 500 + Math.min(combo.value, 100) * 5
  } else {
    missCount.value += 1
    combo.value = 0
  }

  maxCombo.value = Math.max(maxCombo.value, combo.value)
  showJudgement(result)
}

function showJudgement(result) {
  judgement.value = result
  clearTimeout(judgementTimer)
  judgementTimer = window.setTimeout(() => { judgement.value = '' }, 320)
}

async function finishGame() {
  if (gameState.value === 'finished') return
  cancelAnimationFrame(animationFrame)
  for (const note of notes.value) {
    if (note.status === 'pending') applyJudgement(note, 'Miss')
  }
  currentTime.value = Number(song.value?.duration || 0) * 1000
  gameState.value = 'finished'
  await saveScore()
}

async function saveScore() {
  if (scoreSaved.value || scoreSaveState.value === 'saving' || !beatmap.value) return
  scoreSaveState.value = 'saving'
  scoreSaveError.value = ''
  try {
    const response = await auth.authorizedFetch('/api/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        beatmapId: beatmap.value.id,
        score: score.value,
        maxCombo: maxCombo.value,
        accuracy: accuracy.value,
        grade: grade.value,
      }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || 'Không thể lưu điểm')
    scoreSaved.value = true
    scoreSaveState.value = 'saved'
  } catch (requestError) {
    scoreSaved.value = false
    scoreSaveState.value = 'error'
    scoreSaveError.value = requestError.message || 'Không thể kết nối máy chủ'
  }
}

function resetStats() {
  cancelAnimationFrame(animationFrame)
  notes.value.forEach((note) => { note.status = 'pending' })
  currentTime.value = 0
  score.value = 0
  combo.value = 0
  maxCombo.value = 0
  perfectCount.value = 0
  goodCount.value = 0
  missCount.value = 0
  judgement.value = ''
  scoreSaved.value = false
  scoreSaveState.value = 'idle'
  scoreSaveError.value = ''
}

function handleKeyDown(event) {
  if (event.code === 'Escape') {
    event.preventDefault()
    togglePause()
    return
  }
  if (event.code === 'Space' && !event.repeat) {
    event.preventDefault()
    if (gameState.value === 'ready' || gameState.value === 'finished') startGame()
    else if (gameState.value === 'paused') resumeGame()
    return
  }

  const lane = KEYS.indexOf(event.key.toUpperCase())
  if (lane >= 0 && !event.repeat) {
    event.preventDefault()
    judgeLane(lane)
  }
}

function handleKeyUp(event) {
  const lane = KEYS.indexOf(event.key.toUpperCase())
  if (lane >= 0) activeLanes.value[lane] = false
}

function notesForLane(lane) {
  return visibleNotes.value.filter((note) => note.lane === lane)
}

function formatScore(value) {
  return Math.round(value).toString().padStart(7, '0')
}

function formatTime(milliseconds) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
</script>

<template>
  <main class="game-shell">
    <audio ref="audioRef" :src="audioSource" preload="auto" @ended="finishGame"></audio>
    <div class="ambient ambient-left"></div>
    <div class="ambient ambient-right"></div>

    <header class="game-header">
      <RouterLink to="/">Thoát</RouterLink>
      <div class="track-title">
        <small>{{ beatmap?.difficulty || 'RHYTHM MODE' }}</small>
        <strong>{{ song?.title || 'Emptee Studio' }}</strong>
        <span>{{ song?.artist || 'Emptee Studio' }}</span>
      </div>
      <button type="button" :disabled="!['playing', 'paused'].includes(gameState)" @click="togglePause">
        {{ gameState === 'paused' ? 'Tiếp tục' : 'Tạm dừng' }}
      </button>
    </header>

    <div class="progress-track"><i :style="{ width: `${progress}%` }"></i></div>

    <section class="score-hud">
      <div><small>SCORE</small><strong>{{ formatScore(score) }}</strong></div>
      <div class="hud-center"><span>{{ formatTime(currentTime) }}</span><b>{{ accuracy.toFixed(1) }}%</b></div>
      <div class="combo"><strong>{{ combo }}</strong><small>COMBO</small></div>
    </section>

    <section class="play-field" aria-label="Sân chơi Rhythm Game">
      <div
        v-for="(key, lane) in KEYS"
        :key="key"
        :class="['lane', `lane-${lane}`, { active: activeLanes[lane] }]"
        @pointerdown="judgeLane(lane)"
      >
        <i class="lane-guide"></i>
        <span
          v-for="note in notesForLane(lane)"
          :key="note.id"
          class="falling-note"
          :style="{ top: `${note.top}%` }"
        ></span>
        <button type="button" class="key-cap">{{ key }}</button>
      </div>
      <div class="judgement-line"></div>
    </section>

    <div v-if="judgement" :class="['judgement-pop', judgement.toLowerCase()]">{{ judgement }}</div>

    <div v-if="gameState !== 'playing'" class="game-overlay">
      <section v-if="loading" class="modal-card compact"><span class="loader"></span><p>Đang tải beatmap…</p></section>

      <section v-else-if="gameState === 'error'" class="modal-card">
        <small>LOAD ERROR</small>
        <h1>Không thể mở màn chơi</h1>
        <p>{{ error }}</p>
        <RouterLink to="/">Về thư viện</RouterLink>
      </section>

      <section v-else-if="gameState === 'ready'" class="modal-card ready-card">
        <small>READY TO PLAY</small>
        <h1>{{ song?.title }}</h1>
        <p>Dùng bốn phím để bắt note tại vạch sáng.</p>
        <label class="song-select-field">
          <span>Chọn bài hát</span>
          <select :value="song?.id" @change="selectSong">
            <option v-for="item in availableSongs" :key="item.id" :value="item.id">
              {{ item.title }} — {{ item.artist }}
            </option>
          </select>
        </label>
        <div class="difficulty-list">
          <button
            v-for="item in availableBeatmaps"
            :key="item.id"
            :class="{ selected: beatmap?.id === item.id }"
            type="button"
            @click="selectBeatmap(item)"
          >
            <span>{{ item.difficulty }}</span><b>{{ item.noteCount }} notes</b>
          </button>
        </div>
        <div class="key-preview"><kbd>D</kbd><kbd>F</kbd><kbd>J</kbd><kbd>K</kbd></div>
        <div class="player-name-field">
          <span>Người chơi</span>
          <strong>{{ playerName }}</strong>
        </div>
        <button class="primary-action" type="button" @click="startGame">Bắt đầu</button>
        <span class="shortcut">Nhấn Space để bắt đầu · Esc để tạm dừng</span>
      </section>

      <section v-else-if="gameState === 'paused'" class="modal-card compact">
        <small>PAUSED</small><h1>Tạm dừng</h1>
        <button class="primary-action" type="button" @click="resumeGame">Tiếp tục</button>
      </section>

      <section v-else-if="gameState === 'finished'" class="modal-card result-card">
        <small>RESULT</small>
        <div class="grade">{{ grade }}</div>
        <h1>{{ formatScore(score) }}</h1>
        <div class="result-grid">
          <span><b>{{ accuracy }}%</b>Accuracy</span>
          <span><b>{{ maxCombo }}</b>Max combo</span>
          <span><b>{{ perfectCount }}</b>Perfect</span>
          <span><b>{{ goodCount }}</b>Good</span>
          <span><b>{{ missCount }}</b>Miss</span>
        </div>
        <p v-if="scoreSaveState === 'saving'" class="save-status">Đang lưu thành tích…</p>
        <p v-else-if="scoreSaveState === 'saved'" class="save-status success">✓ Đã lưu thành tích của {{ playerName }}</p>
        <div v-else-if="scoreSaveState === 'error'" class="save-status error">
          <span>{{ scoreSaveError }}</span>
          <button type="button" @click="saveScore">Thử lưu lại</button>
        </div>
        <button class="primary-action" type="button" @click="startGame">Chơi lại</button>
        <RouterLink to="/leaderboard">Bảng xếp hạng</RouterLink>
        <RouterLink to="/">Về thư viện</RouterLink>
      </section>
    </div>
  </main>
</template>

<style scoped>
.game-shell{position:relative;width:100%;height:100vh;min-height:620px;overflow:hidden;color:#fff;background:linear-gradient(180deg,#27134d 0%,#101a37 42%,#090b16 100%);user-select:none}.game-shell:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(165deg,transparent 0 54px,rgba(255,255,255,.045) 55px 57px);opacity:.55}.ambient{position:absolute;width:45vw;height:72vh;top:8%;filter:blur(70px);opacity:.52}.ambient-left{left:-12%;background:#f32bc7}.ambient-right{right:-12%;background:#21c9ef}.game-header{position:relative;z-index:20;height:78px;display:grid;grid-template-columns:110px 1fr 110px;align-items:center;padding:0 28px;border-bottom:1px solid rgba(255,255,255,.1);background:rgba(5,8,19,.58);backdrop-filter:blur(16px)}.game-header>a,.game-header>button{min-height:38px;padding:0 14px;border:1px solid rgba(255,255,255,.18);border-radius:9px;color:#fff;background:rgba(255,255,255,.06);text-decoration:none;cursor:pointer;text-align:center;line-height:36px}.game-header>button:disabled{opacity:.35}.track-title{display:grid;justify-items:center}.track-title small{color:#54f6e3;font-size:.64rem;font-weight:900;letter-spacing:.18em;text-transform:uppercase}.track-title strong{margin-top:3px;font-size:1rem}.track-title span{margin-top:2px;color:#aab3c7;font-size:.7rem}.progress-track{position:absolute;z-index:22;top:76px;right:0;left:0;height:3px;background:rgba(255,255,255,.08)}.progress-track i{display:block;height:100%;background:linear-gradient(90deg,#54f6e3,#ef42cf);box-shadow:0 0 12px #54f6e3}.score-hud{position:absolute;z-index:12;top:105px;right:32px;left:32px;display:grid;grid-template-columns:1fr auto 1fr;align-items:start;pointer-events:none}.score-hud>div:first-child,.combo{display:grid}.score-hud small{color:#80f7e7;font-size:.65rem;font-weight:900;letter-spacing:.18em}.score-hud>div:first-child strong{font-size:2.3rem;font-variant-numeric:tabular-nums}.combo{justify-items:end}.combo strong{font-size:3rem;line-height:.9}.hud-center{display:flex;gap:16px;padding:8px 15px;border:1px solid rgba(255,255,255,.1);border-radius:20px;color:#c6cddd;background:rgba(6,9,22,.45);font-size:.72rem}.play-field{position:absolute;z-index:8;top:105px;bottom:0;left:50%;width:min(660px,72vw);display:grid;grid-template-columns:repeat(4,1fr);transform:translateX(-50%);clip-path:polygon(21% 0,79% 0,100% 100%,0 100%);background:rgba(4,7,16,.76);box-shadow:0 0 0 2px rgba(90,245,228,.22),0 0 60px rgba(45,190,239,.22)}.lane{position:relative;border-right:1px solid rgba(255,255,255,.1);cursor:pointer;overflow:hidden}.lane:first-child{border-left:1px solid rgba(255,255,255,.1)}.lane-guide{position:absolute;inset:0;background:linear-gradient(180deg,transparent,rgba(255,255,255,.025))}.lane.active{background:linear-gradient(0deg,rgba(85,255,214,.28),transparent 38%)}.falling-note{position:absolute;z-index:5;right:10%;left:10%;height:14px;border:2px solid white;border-radius:8px;background:#5cf4df;box-shadow:0 0 10px #5cf4df,0 0 22px rgba(92,244,223,.75)}.lane-1 .falling-note,.lane-2 .falling-note{background:#fa62dc;box-shadow:0 0 10px #fa62dc,0 0 22px rgba(250,98,220,.7)}.judgement-line{position:absolute;z-index:6;right:2%;bottom:11.5%;left:2%;height:3px;background:white;box-shadow:0 0 8px #fff,0 0 18px #49e9ff;pointer-events:none}.key-cap{position:absolute;z-index:8;bottom:4%;left:50%;width:58%;aspect-ratio:1.65;border:2px solid rgba(255,255,255,.9);border-radius:12px;color:white;background:rgba(17,25,47,.86);box-shadow:0 0 15px rgba(84,246,227,.22);transform:translateX(-50%);font-size:1.05rem;font-weight:900}.lane.active .key-cap{color:#07131a;background:#5cf4df;transform:translateX(-50%) scale(.94)}.judgement-pop{position:absolute;z-index:30;top:63%;left:50%;transform:translate(-50%,-50%);font-size:clamp(2rem,5vw,4.5rem);font-weight:1000;font-style:italic;text-transform:uppercase;text-shadow:0 0 12px currentColor;animation:pop .32s ease-out}.judgement-pop.perfect{color:#7effef}.judgement-pop.good{color:#ffd45c}.judgement-pop.miss{color:#ff5f93}.game-overlay{position:absolute;z-index:50;inset:0;display:grid;place-items:center;padding:18px;background:rgba(3,5,14,.55);backdrop-filter:blur(7px)}.modal-card{width:min(520px,94vw);display:grid;justify-items:center;padding:30px;border:1px solid rgba(255,255,255,.15);border-radius:20px;background:linear-gradient(145deg,rgba(27,31,54,.96),rgba(11,13,28,.96));box-shadow:0 25px 80px rgba(0,0,0,.5);text-align:center}.modal-card.compact{width:min(360px,90vw)}.modal-card>small{color:#59f5e3;font-weight:900;letter-spacing:.2em}.modal-card h1{margin:10px 0 5px;font-size:clamp(1.8rem,5vw,3rem)}.modal-card p{margin:5px 0 20px;color:#aeb5c6}.difficulty-list{width:100%;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0 18px}.difficulty-list button{display:grid;gap:4px;padding:11px 4px;border:1px solid rgba(255,255,255,.1);border-radius:9px;color:white;background:#111527;cursor:pointer;text-transform:capitalize}.difficulty-list button.selected{border-color:#59f5e3;background:rgba(89,245,227,.1)}.difficulty-list b{color:#858da2;font-size:.68rem}.key-preview{display:flex;gap:8px;margin:4px 0 18px}.key-preview kbd{width:42px;aspect-ratio:1;display:grid;place-items:center;border:1px solid #8ff9ed;border-radius:8px;background:#0b1020;box-shadow:0 5px 0 #26354f;font:900 1rem inherit}.primary-action,.modal-card>a{min-width:180px;padding:13px 22px;border:0;border-radius:10px;color:#071318;background:#59f5e3;font-weight:900;text-decoration:none;cursor:pointer}.modal-card>a{margin-top:10px}.shortcut{margin-top:13px;color:#727b91;font-size:.7rem}.loader{width:44px;aspect-ratio:1;border:3px solid rgba(89,245,227,.18);border-top-color:#59f5e3;border-radius:50%;animation:spin .7s linear infinite}.grade{font-size:5rem;font-weight:1000;line-height:1;color:#59f5e3;text-shadow:0 0 25px rgba(89,245,227,.5)}.result-card>h1{font-variant-numeric:tabular-nums}.result-grid{width:100%;display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:18px 0}.result-grid span{display:grid;gap:3px;padding:9px 3px;border-radius:8px;color:#8f97aa;background:#0d1120;font-size:.62rem}.result-grid b{color:white;font-size:.9rem}@keyframes pop{0%{opacity:0;transform:translate(-50%,-50%) scale(.55)}65%{opacity:1;transform:translate(-50%,-50%) scale(1.08)}100%{opacity:0;transform:translate(-50%,-60%) scale(1)}}@keyframes spin{to{transform:rotate(360deg)}}@media(max-width:700px){.game-shell{min-height:540px}.game-header{height:66px;grid-template-columns:76px 1fr 76px;padding:0 8px}.game-header>a,.game-header>button{padding:0 7px;font-size:.72rem}.track-title span{display:none}.progress-track{top:64px}.score-hud{top:82px;right:10px;left:10px}.score-hud>div:first-child strong{font-size:1.35rem}.combo strong{font-size:2rem}.hud-center{display:none}.play-field{top:72px;width:96vw;clip-path:polygon(10% 0,90% 0,100% 100%,0 100%)}.key-cap{width:72%;bottom:5%}.result-grid{grid-template-columns:repeat(3,1fr)}}
</style>

<style scoped>
.player-name-field {
  width: min(300px, 100%);
  display: grid;
  gap: 6px;
  margin-bottom: 14px;
  color: #8f98ad;
  font-size: .72rem;
  text-align: left;
}

.player-name-field input {
  width: 100%;
  min-height: 42px;
  padding: 0 13px;
  border: 1px solid rgba(255, 255, 255, .13);
  border-radius: 9px;
  outline: 0;
  color: white;
  background: #0b1020;
  font: inherit;
  font-size: .9rem;
}

.player-name-field input:focus {
  border-color: #59f5e3;
  box-shadow: 0 0 0 3px rgba(89, 245, 227, .08);
}

.player-name-field strong {
  min-height: 42px;
  display: flex;
  align-items: center;
  padding: 0 13px;
  border: 1px solid rgba(89, 245, 227, .2);
  border-radius: 9px;
  color: #59f5e3;
  background: #0b1020;
  font-size: .9rem;
}

.save-status {
  min-height: 32px;
  margin: -4px 0 12px !important;
  color: #9da6ba !important;
  font-size: .78rem;
}

.save-status.success {
  color: #59f5e3 !important;
}

.save-status.error {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #ff8dae !important;
}

.save-status.error button {
  padding: 6px 9px;
  border: 1px solid rgba(255, 141, 174, .4);
  border-radius: 7px;
  color: #ffb0c7;
  background: rgba(255, 93, 139, .08);
  cursor: pointer;
}

.song-select-field {
  width: 100%;
  display: grid;
  gap: 7px;
  margin: 3px 0 10px;
  color: #8f98ad;
  font-size: .72rem;
  text-align: left;
}

.song-select-field select {
  width: 100%;
  min-height: 44px;
  padding: 0 40px 0 13px;
  border: 1px solid rgba(89, 245, 227, .25);
  border-radius: 9px;
  outline: none;
  color: white;
  background: #0b1020;
  cursor: pointer;
}

.song-select-field select:focus {
  border-color: #59f5e3;
  box-shadow: 0 0 0 3px rgba(89, 245, 227, .08);
}
</style>
