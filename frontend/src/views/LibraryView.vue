<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import SpotifyEmbed from '../components/SpotifyEmbed.vue'
import { usePlayerStore } from '../stores/player'
import { useAuthStore } from '../stores/auth'

const router = useRouter()
const player = usePlayerStore()

const auth = useAuthStore()
const songs = ref([])
const scores = ref([])
const loading = ref(true)
const error = ref('')
const search = ref('')
const activeFilter = ref('Tất cả')
const selectedSpotify = ref(null)
const filters = ['Tất cả', 'Electronic', 'Pop', 'Piano', 'Lo-fi']

const filteredSongs = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  return songs.value.filter((song) => {
    const matchesFilter = activeFilter.value === 'Tất cả' || song.genre === activeFilter.value
    const matchesSearch = !keyword
      || song.title.toLowerCase().includes(keyword)
      || song.artist.toLowerCase().includes(keyword)
    return matchesFilter && matchesSearch
  })
})

const featuredSong = computed(() => selectedSpotify.value || player.currentSong || songs.value[0] || null)
const myRanking = computed(() => {
  const index = scores.value.findIndex((item) => Number(item.userId) === Number(auth.user?.id))
  if (index < 0) return null
  return { rank: index + 1, score: Number(scores.value[index].score || 0) }
})

onMounted(async () => {
  await Promise.all([loadSongs(), loadRanking()])
})
watch(() => auth.catalogVersion, () => loadSongs(true))
watch(() => auth.leaderboardVersion, loadRanking)
watch(() => player.currentSong?.id, (songId) => {
  if (selectedSpotify.value && selectedSpotify.value.id !== songId) selectedSpotify.value = null
})

async function loadSongs(silent = false) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    const response = await fetch('/api/songs')
    if (!response.ok) throw new Error(`Không tải được thư viện: HTTP ${response.status}`)
    const result = await response.json()
    songs.value = Array.isArray(result.data) ? result.data : []
    player.setQueue(songs.value)
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    if (!silent) loading.value = false
  }
}

async function loadRanking() {
  if (!auth.authenticated) {
    scores.value = []
    return
  }
  try {
    const response = await fetch('/api/leaderboard?limit=50')
    const result = await response.json()
    if (response.ok) scores.value = result.data || []
  } catch {
    scores.value = []
  }
}

function playSong(song) {
  if (!song) return
  if (song.sourceType === 'spotify') {
    player.selectExternal(song)
    selectedSpotify.value = song
    return
  }
  selectedSpotify.value = null
  if (player.currentSong?.id === song.id && player.playing) player.pause()
  else player.play(song)
}

function handleCoverError(song) {
  song.coverUrl = ''
}

async function logout() {
  await auth.logout()
}
</script>

<template>
  <div class="music-dashboard">
    <header class="dashboard-header">
      <div class="history-controls">
        <button type="button" aria-label="Quay lại" @click="router.go(-1)">‹</button>
        <button type="button" aria-label="Đi tới" @click="router.go(1)">›</button>
      </div>
      <label class="search-box">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input v-model="search" type="search" placeholder="Bạn muốn nghe gì?">
      </label>
      <div class="header-actions">
        <span v-if="auth.authenticated && myRanking" class="rank-chip">#{{ myRanking.rank }} · {{ myRanking.score.toLocaleString('vi-VN') }} điểm</span>
        <span v-if="auth.authenticated" class="live-state" :class="{ connected: auth.realtimeConnected }">{{ auth.realtimeConnected ? `${auth.onlineUsers} online` : 'Đang kết nối' }}</span>
        <RouterLink v-if="!auth.authenticated" class="login-link" to="/login">Đăng nhập</RouterLink>
        <details v-else class="account-menu">
          <summary><span class="avatar">{{ auth.initials }}</span><b>{{ auth.user.displayName }}</b><i>⌄</i></summary>
          <div class="account-dropdown">
            <strong>{{ auth.user.displayName }}</strong>
            <small>{{ auth.user.role === 'admin' ? 'Quản trị viên' : 'Người chơi' }}</small>
            <RouterLink to="/piano">Piano Studio</RouterLink>
            <RouterLink to="/leaderboard">Thành tích của tôi</RouterLink>
            <button type="button" @click="logout">Đăng xuất</button>
          </div>
        </details>
      </div>
    </header>

    <main class="music-content">
      <section class="wave-hero">
        <div class="wave-glow"></div>
        <div class="wave-copy">
          <small>YOUR DAILY SOUND</small>
          <h1>Your wave</h1>
          <p>{{ featuredSong?.artist || 'Emptee Studio' }} · Một nhịp điệu mới cho ngày hôm nay.</p>
          <div class="hero-actions">
            <button type="button" @click="playSong(featuredSong)">{{ player.playing && player.currentSong?.id === featuredSong?.id ? 'Tạm dừng' : 'Nghe ngay' }}</button>
            <RouterLink v-if="featuredSong?.sourceType !== 'spotify' && featuredSong?.beatmapCount > 0" :to="{ path: '/game', query: { songId: featuredSong.id } }">Chơi nhịp điệu</RouterLink>
          </div>
        </div>
        <span class="hero-genre">{{ featuredSong?.genre || 'Electronic' }}</span>
      </section>

      <section class="discovery-section">
        <div class="section-heading">
          <div><small>DISCOVER</small><h2>Khám phá mới</h2></div>
          <span>{{ filteredSongs.length }} bài hát</span>
        </div>
        <div class="filter-tabs">
          <button v-for="filter in filters" :key="filter" :class="{ active: activeFilter === filter }" type="button" @click="activeFilter = filter">{{ filter }}</button>
        </div>
      </section>

      <p v-if="loading" class="library-message">Đang tải thư viện…</p>
      <p v-else-if="error" class="library-error">{{ error }}</p>
      <p v-else-if="filteredSongs.length === 0" class="library-message">Không tìm thấy bài hát phù hợp.</p>

      <section v-else class="album-section">
        <h2>Bài hát nổi bật</h2>
        <div class="album-grid">
          <article v-for="song in filteredSongs" :key="song.id" :class="['album-card', { selected: player.currentSong?.id === song.id || selectedSpotify?.id === song.id }]">
            <div class="album-cover" :style="{ background: song.color }">
              <img v-if="song.coverUrl" :src="song.coverUrl" :alt="`Ảnh bìa ${song.title}`" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" @error="handleCoverError(song)">
              <span v-else>{{ song.title?.charAt(0).toUpperCase() || 'E' }}</span>
              <button type="button" :aria-label="song.sourceType === 'spotify' ? `Nghe ${song.title} trên Spotify` : `Phát ${song.title}`" @click="playSong(song)">{{ song.sourceType === 'spotify' ? '♫' : player.currentSong?.id === song.id && player.playing ? 'Ⅱ' : '▶' }}</button>
            </div>
            <strong>{{ song.title }}</strong>
            <small>{{ song.artist }}</small>
            <div class="album-meta">
              <span class="genre-badge">{{ song.genre }}</span>
              <RouterLink v-if="song.sourceType !== 'spotify' && song.beatmapCount > 0" class="play-game-badge" :to="{ path: '/game', query: { songId: song.id } }">◇ Chơi</RouterLink>
              <button v-else-if="song.sourceType === 'spotify'" class="listen-badge" type="button" @click="playSong(song)">♫ Nghe</button>
              <span v-else class="unavailable-badge">Chưa có map</span>
            </div>
          </article>
        </div>
      </section>
    </main>

    <aside class="curated-panel">
      <div v-if="selectedSpotify" class="spotify-compact">
        <div class="panel-title"><small>SPOTIFY PLAYER</small><button type="button" @click="selectedSpotify = null">×</button></div>
        <SpotifyEmbed :url="selectedSpotify.spotifyUrl" :title="`${selectedSpotify.title} trên Spotify`" />
      </div>
      <template v-else>
        <div class="curated-cover" :style="{ background: featuredSong?.color }">
          <img v-if="featuredSong?.coverUrl" :src="featuredSong.coverUrl" :alt="`Ảnh bìa ${featuredSong.title}`" referrerpolicy="strict-origin-when-cross-origin" @error="handleCoverError(featuredSong)">
          <span v-else>{{ featuredSong?.title?.charAt(0) || 'E' }}</span>
        </div>
        <small>ĐANG CHỌN</small>
        <h2>{{ featuredSong?.title || 'Your Wave' }}</h2>
        <p>{{ featuredSong?.artist || 'Emptee Studio' }} · {{ featuredSong?.sourceType === 'spotify' ? 'Phát bằng Spotify Embed.' : 'Sẵn sàng nghe và chơi nhịp điệu.' }}</p>
      </template>

      <div class="queue-heading"><strong>Danh sách phát</strong><span>{{ songs.length }}</span></div>
      <div class="queue">
        <div v-for="song in songs" :key="song.id" :class="['queue-row', { active: player.currentSong?.id === song.id || selectedSpotify?.id === song.id }]">
          <button class="queue-main" type="button" @click="playSong(song)">
            <i><b v-if="player.currentSong?.id === song.id && player.playing" class="sound-bars"><em></em><em></em><em></em></b><span v-else>{{ song.sourceType === 'spotify' ? 'S' : '♫' }}</span></i>
            <span><strong>{{ song.title }}</strong><small>{{ song.artist }}</small></span>
          </button>
          <RouterLink v-if="song.sourceType !== 'spotify' && song.beatmapCount > 0" class="queue-game" :to="{ path: '/game', query: { songId: song.id } }" :aria-label="`Chơi ${song.title}`">◇</RouterLink>
        </div>
      </div>
      <p v-if="player.error" class="player-error">{{ player.error }}</p>
    </aside>
  </div>
</template>

<style scoped>
.music-dashboard{height:100%;display:grid;grid-template-columns:minmax(0,1fr) 300px;grid-template-rows:64px minmax(0,1fr);gap:8px;padding:8px;color:#fff;background:#121212}.dashboard-header{grid-column:1/3;display:grid;grid-template-columns:auto minmax(260px,560px) 1fr;align-items:center;gap:12px;padding:8px 12px;border:1px solid rgba(255,255,255,.07);border-radius:10px;background:#181818}.history-controls{display:flex;gap:7px}.history-controls button{width:36px;aspect-ratio:1;border:0;border-radius:50%;color:#b3b3b3;background:#0d0d0d;cursor:pointer;font-size:24px;line-height:1}.history-controls button:hover{color:#fff;background:#282828}.search-box{height:43px;display:flex;align-items:center;gap:10px;padding:0 14px;border:1px solid transparent;border-radius:22px;background:#242424}.search-box:focus-within{border-color:#fff}.search-box svg{width:20px;fill:none;stroke:#b3b3b3;stroke-width:2;stroke-linecap:round}.search-box input{width:100%;border:0;outline:0;color:#fff;background:transparent;font-size:13px}.header-actions{min-width:0;display:flex;align-items:center;justify-content:flex-end;gap:8px}.rank-chip,.live-state{padding:7px 10px;border-radius:16px;color:#b3b3b3;background:#242424;font-size:11px;font-weight:600}.rank-chip{color:#d8c9ff;background:rgba(139,92,246,.16)}.live-state.connected{color:#1ed760}.login-link{padding:10px 15px;border-radius:20px;color:#07110a;background:#1db954;font-size:12px;font-weight:800;text-decoration:none}.account-menu{position:relative}.account-menu summary{height:42px;display:flex;align-items:center;gap:8px;padding:3px 10px 3px 3px;border-radius:22px;background:#0d0d0d;cursor:pointer;list-style:none}.account-menu summary::-webkit-details-marker{display:none}.avatar{width:36px;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;color:#07110a;background:#1db954;font-size:11px;font-weight:800}.account-menu summary b{max-width:110px;overflow:hidden;font-size:12px;text-overflow:ellipsis;white-space:nowrap}.account-menu summary i{color:#a7a7a7;font-style:normal}.account-dropdown{position:absolute;z-index:90;top:48px;right:0;width:210px;display:grid;padding:10px;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:#282828;box-shadow:0 18px 45px rgba(0,0,0,.45)}.account-dropdown>strong,.account-dropdown>small{padding:4px 8px}.account-dropdown>small{padding-bottom:9px;color:#a7a7a7;font-size:11px}.account-dropdown a,.account-dropdown button{padding:10px 8px;border:0;border-radius:5px;color:#fff;background:transparent;font-size:12px;text-align:left;text-decoration:none;cursor:pointer}.account-dropdown a:hover,.account-dropdown button:hover{background:rgba(255,255,255,.09)}.music-content{min-width:0;overflow-y:auto;padding:0 8px 36px;scrollbar-color:#555 transparent}.wave-hero{position:relative;height:158px;display:flex;align-items:center;justify-content:space-between;overflow:hidden;padding:24px 30px;border-radius:12px;background:linear-gradient(105deg,#0d2415,#173d25 52%,#101712)}.wave-glow{position:absolute;inset:auto 20% -90px;width:420px;height:190px;border-radius:50%;background:rgba(29,185,84,.35);filter:blur(65px)}.wave-copy{position:relative;z-index:2}.wave-copy>small,.section-heading small{color:#1ed760;font-size:11px;font-weight:800;letter-spacing:.13em}.wave-copy h1{margin:3px 0;font-size:32px}.wave-copy p{margin:0;color:#c5c5c5;font-size:12px}.hero-actions{display:flex;gap:9px;margin-top:14px}.hero-actions button,.hero-actions a{min-height:36px;padding:0 16px;border:1px solid rgba(255,255,255,.25);border-radius:18px;color:#fff;background:transparent;font-size:12px;font-weight:700;line-height:34px;text-decoration:none;cursor:pointer}.hero-actions button{border-color:#1db954;color:#07110a;background:#1db954}.hero-actions button:hover{background:#1ed760;transform:scale(1.02)}.hero-genre{position:relative;z-index:2;padding:9px 14px;border-radius:20px;color:#d7d7d7;background:rgba(0,0,0,.3);font-size:12px}.discovery-section{margin-top:22px}.section-heading{display:flex;align-items:flex-end;justify-content:space-between}.section-heading h2,.album-section h2{margin:4px 0 0;font-size:21px}.section-heading>span{color:#a7a7a7;font-size:12px}.filter-tabs{display:flex;gap:8px;margin-top:12px;overflow-x:auto}.filter-tabs button{padding:8px 14px;border:0;border-radius:18px;color:#b3b3b3;background:transparent;cursor:pointer;font-size:12px}.filter-tabs button:hover{color:#fff;background:#242424}.filter-tabs button.active{color:#121212;background:#fff;font-weight:700}.album-section{margin-top:22px}.album-grid{display:grid;grid-template-columns:repeat(5,minmax(130px,1fr));gap:15px;margin-top:13px}.album-card{min-width:0;padding:10px;border-radius:9px;transition:.2s ease}.album-card:hover,.album-card.selected{background:#1d1d1d}.album-cover{position:relative;aspect-ratio:1;display:grid;place-items:center;overflow:hidden;border-radius:8px;color:#fff;background:#282828;font-size:38px;font-weight:800;box-shadow:0 8px 25px rgba(0,0,0,.25)}.album-cover img,.curated-cover img{width:100%;height:100%;display:block;object-fit:cover}.album-cover button{position:absolute;right:6px;bottom:6px;width:34px;height:34px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;color:#07110a;background:#1db954;box-shadow:0 6px 16px rgba(0,0,0,.4);cursor:pointer;font-size:14px;line-height:1;opacity:0;transform:translateY(5px);transition:.2s ease}.album-cover button:hover{background:#1ed760;transform:scale(1.06)}.album-card:hover .album-cover button,.album-card.selected .album-cover button{opacity:1;transform:none}.album-card:hover .album-cover button:hover,.album-card.selected .album-cover button:hover{transform:scale(1.06)}.album-card>strong,.album-card>small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.album-card>strong{margin-top:10px;font-size:13px}.album-card>small{margin-top:4px;color:#a7a7a7;font-size:11px}.album-meta{display:flex;align-items:center;gap:5px;margin-top:9px}.album-meta>*{padding:4px 6px;border-radius:5px;font-size:11px;text-decoration:none}.genre-badge{color:#a7a7a7;background:#282828}.play-game-badge{margin-left:auto;color:#c4b5fd;background:rgba(139,92,246,.18)}.listen-badge{margin-left:auto;border:0;color:#07110a;background:#1db954;cursor:pointer;font-weight:700}.unavailable-badge{margin-left:auto;color:#777;background:#242424}.curated-panel{min-width:0;overflow-y:auto;padding:14px;border:1px solid rgba(255,255,255,.07);border-radius:10px;background:#181818;scrollbar-color:#555 transparent}.curated-cover{aspect-ratio:1;display:grid;place-items:center;overflow:hidden;margin-bottom:14px;border-radius:8px;color:#fff;background:#282828;font-size:42px;font-weight:800}.curated-panel>small,.panel-title small{color:#a7a7a7;font-size:11px;font-weight:700;letter-spacing:.1em}.curated-panel h2{margin:7px 0;font-size:21px}.curated-panel>p{margin:0;color:#a7a7a7;font-size:12px;line-height:1.55}.spotify-compact{display:grid;gap:10px;margin-bottom:18px}.panel-title{display:flex;align-items:center;justify-content:space-between}.panel-title button{width:28px;aspect-ratio:1;border:0;border-radius:50%;color:#b3b3b3;background:#282828;cursor:pointer;font-size:18px}.queue-heading{display:flex;align-items:center;justify-content:space-between;margin:20px 0 8px;padding-top:15px;border-top:1px solid rgba(255,255,255,.09)}.queue-heading strong{font-size:13px}.queue-heading span{color:#a7a7a7;font-size:11px}.queue{display:grid;gap:2px}.queue-row{min-width:0;display:grid;grid-template-columns:minmax(0,1fr) 32px;align-items:center;border-radius:7px}.queue-row:hover,.queue-row.active{background:rgba(255,255,255,.07)}.queue-main{min-width:0;min-height:52px;display:grid;grid-template-columns:36px minmax(0,1fr);align-items:center;gap:9px;padding:5px;border:0;color:#fff;background:transparent;cursor:pointer;text-align:left}.queue-main>i{width:34px;aspect-ratio:1;display:grid;place-items:center;border-radius:6px;color:#a7a7a7;background:#282828;font-style:normal}.queue-row.active .queue-main>i{color:#07110a;background:#1db954}.queue-main strong,.queue-main small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.queue-main strong{font-size:12px}.queue-main small{margin-top:3px;color:#a7a7a7;font-size:11px}.queue-game{width:28px;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;color:#c4b5fd;background:rgba(139,92,246,.17);text-decoration:none;opacity:0;transition:.15s ease}.queue-row:hover .queue-game{opacity:1}.sound-bars{height:15px;display:flex;align-items:flex-end;gap:2px}.sound-bars em{width:3px;background:#07110a;animation:sound .65s ease-in-out infinite alternate}.sound-bars em:nth-child(1){height:7px}.sound-bars em:nth-child(2){height:14px;animation-delay:.2s}.sound-bars em:nth-child(3){height:10px;animation-delay:.4s}.library-message{padding:45px;color:#a7a7a7;text-align:center}.library-error,.player-error{padding:13px;border-left:3px solid #ff6688;color:#ff91aa;background:rgba(255,102,136,.08);font-size:12px}@keyframes sound{to{height:4px}}
@media(max-width:1180px){.rank-chip{display:none}.album-grid{grid-template-columns:repeat(3,minmax(130px,1fr))}}
@media(max-width:980px){.music-dashboard{grid-template-columns:minmax(0,1fr)}.dashboard-header{grid-column:1}.curated-panel{display:none}.header-actions{min-width:auto}.live-state{display:none}}
@media(max-width:680px){.music-dashboard{display:block;height:auto;min-height:100%;padding:6px}.dashboard-header{position:sticky;z-index:30;top:0;grid-template-columns:auto minmax(0,1fr) auto}.history-controls button:last-child{display:none}.history-controls button{width:34px}.account-menu summary b,.account-menu summary i{display:none}.account-menu summary{padding:3px}.music-content{overflow:visible;padding:8px 3px 110px}.wave-hero{height:180px;padding:20px}.hero-genre{display:none}.album-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.album-card{padding:7px}.album-meta>*{font-size:10px}.section-heading h2,.album-section h2{font-size:19px}}
.music-dashboard{isolation:isolate}
</style>
<!-- UI shell v2: keeps Vite HMR style identity in sync after the layout migration. -->
