<script setup>
import { computed, onMounted, ref } from 'vue'
import { usePlayerStore } from '../stores/player'

const player = usePlayerStore()
const songs = ref([])
const loading = ref(true)
const error = ref('')
const search = ref('')
const activeFilter = ref('Tất cả')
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

const featuredSong = computed(() => player.currentSong || songs.value[0] || null)

onMounted(async () => {
  try {
    const response = await fetch('/api/songs')
    if (!response.ok) throw new Error(`Không tải được thư viện: HTTP ${response.status}`)
    const result = await response.json()
    songs.value = Array.isArray(result.data) ? result.data : []
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    loading.value = false
  }
})

function playSong(song) {
  if (player.currentSong?.id === song.id && player.playing) player.pause()
  else player.play(song)
}
</script>

<template>
  <div class="music-dashboard">
    <aside class="icon-sidebar">
      <RouterLink class="logo" to="/" aria-label="Emptee Studio">E</RouterLink>
      <nav aria-label="Điều hướng chính">
        <RouterLink to="/" title="Khám phá">▦</RouterLink>
        <RouterLink to="/game" title="Rhythm Game">◇</RouterLink>
        <RouterLink to="/leaderboard" title="Bảng xếp hạng">♛</RouterLink>
        <RouterLink to="/piano" title="Piano Studio">♩</RouterLink>
        <button type="button" title="Beatmap Editor">⌁</button>
      </nav>
      <span class="engine-state" title="Audio engine ready"></span>
    </aside>

    <header class="dashboard-header">
      <div class="breadcrumb"><span>Khám phá</span><b>›</b><strong>Top 2026</strong></div>
      <label class="search-box">
        <span>⌕</span>
        <input v-model="search" type="search" placeholder="Bạn muốn nghe gì?">
      </label>
      <div class="header-actions">
        <button type="button" title="Thư viện">▦</button>
        <button type="button" title="Thông báo">♧</button>
        <span class="avatar">MT</span>
      </div>
    </header>

    <main class="music-content">
      <section class="wave-hero">
        <div class="wave-glow"></div>
        <div class="wave-title">
          <button v-if="featuredSong" type="button" @click="playSong(featuredSong)">
            {{ player.playing ? 'Ⅱ' : '▶' }}
          </button>
          <div>
            <small>YOUR DAILY SOUND</small>
            <h1>Your wave</h1>
            <span>{{ featuredSong?.genre || 'Electronic rhythm' }}</span>
          </div>
        </div>
      </section>

      <section class="discovery-section">
        <div class="section-heading">
          <div><small>DISCOVER</small><h2>Khám phá mới</h2></div>
          <span>{{ filteredSongs.length }} bài hát</span>
        </div>
        <div class="filter-tabs">
          <button
            v-for="filter in filters"
            :key="filter"
            :class="{ active: activeFilter === filter }"
            type="button"
            @click="activeFilter = filter"
          >{{ filter }}</button>
        </div>
      </section>

      <p v-if="loading" class="library-message">Đang tải thư viện…</p>
      <p v-else-if="error" class="library-error">{{ error }}</p>
      <p v-else-if="filteredSongs.length === 0" class="library-message">Không tìm thấy bài hát phù hợp.</p>

      <section v-else class="album-section">
        <h2>Albums</h2>
        <div class="album-grid">
          <article
            v-for="song in filteredSongs"
            :key="song.id"
            :class="['album-card', { selected: player.currentSong?.id === song.id }]"
          >
            <div class="album-cover" :style="{ background: song.color }">
              <span>{{ song.title?.charAt(0).toUpperCase() || 'E' }}</span>
              <button type="button" :aria-label="`Phát ${song.title}`" @click="playSong(song)">
                {{ player.currentSong?.id === song.id && player.playing ? 'Ⅱ' : '▶' }}
              </button>
            </div>
            <strong>{{ song.title }}</strong>
            <small>{{ song.artist }}</small>
            <div class="album-meta"><span>{{ song.genre }}</span><span>{{ song.bpm }} BPM</span></div>
          </article>
        </div>
      </section>
    </main>

    <aside class="curated-panel">
      <div class="curated-cover" :style="{ background: featuredSong?.color }">
        {{ featuredSong?.title?.charAt(0) || 'E' }}
      </div>
      <small>CURATED ALBUM</small>
      <h2>{{ featuredSong?.title || 'Your Wave' }}</h2>
      <p>{{ featuredSong?.artist || 'Emptee Studio' }} · Tuyển tập dành cho những màn chơi nhịp điệu.</p>
      <div class="album-stats"><span>♥</span><b>456k lượt thích</b><small>{{ songs.length }} bài hát</small></div>
      <div class="queue">
        <button
          v-for="song in songs"
          :key="song.id"
          :class="{ active: player.currentSong?.id === song.id }"
          type="button"
          @click="playSong(song)"
        >
          <i>{{ player.currentSong?.id === song.id && player.playing ? 'Ⅱ' : '♫' }}</i>
          <span><strong>{{ song.title }}</strong><small>{{ song.artist }}</small></span>
          <time>{{ song.bpm }}</time>
        </button>
      </div>
      <p v-if="player.error" class="player-error">{{ player.error }}</p>
    </aside>
  </div>
</template>

<style scoped>
.music-dashboard{min-height:calc(100vh - 92px);display:grid;grid-template-columns:68px minmax(0,1fr) 270px;grid-template-rows:62px minmax(0,1fr);gap:10px;padding:10px;color:#f5f7fb;background:#070910}.icon-sidebar,.dashboard-header,.curated-panel{border:1px solid rgba(255,255,255,.06);border-radius:14px;background:#1b1e27}.icon-sidebar{grid-row:1/3;display:flex;flex-direction:column;align-items:center;padding:11px 8px}.logo{width:42px;aspect-ratio:1;display:grid;place-items:center;border-radius:12px 5px;color:#07100b;background:#43ff82;font-weight:900;text-decoration:none;transform:rotate(-3deg)}.icon-sidebar nav{display:grid;gap:10px;margin-top:33px}.icon-sidebar nav a,.icon-sidebar nav button{width:40px;aspect-ratio:1;display:grid;place-items:center;border:0;border-radius:11px;color:#858b9a;background:transparent;text-decoration:none;cursor:pointer;font-size:18px}.icon-sidebar nav a:hover,.icon-sidebar nav button:hover,.icon-sidebar nav a.router-link-active{color:#43ff82;background:rgba(67,255,130,.1)}.engine-state{width:8px;aspect-ratio:1;margin-top:auto;border-radius:50%;background:#43ff82;box-shadow:0 0 12px #43ff82}.dashboard-header{grid-column:2/4;display:grid;grid-template-columns:180px minmax(240px,1fr) auto;align-items:center;gap:10px;padding:8px}.breadcrumb,.search-box{height:44px;display:flex;align-items:center;gap:10px;padding:0 14px;border-radius:9px;background:#20232d}.breadcrumb{font-size:12px}.breadcrumb span{color:#858b9a}.search-box input{width:100%;border:0;outline:0;color:white;background:transparent}.header-actions{display:flex;align-items:center;gap:6px}.header-actions button{width:38px;aspect-ratio:1;border:0;border-radius:9px;color:#989eac;background:#20232d;cursor:pointer}.avatar{width:36px;aspect-ratio:1;display:grid;place-items:center;border-radius:50%;color:#07100b;background:#43ff82;font-size:11px;font-weight:900}.music-content{min-width:0;overflow:auto;padding:0 9px 34px}.wave-hero{position:relative;height:245px;display:grid;place-items:center;overflow:hidden;border-radius:14px;background:#080a12}.wave-glow{position:absolute;width:520px;height:220px;border-radius:50%;background:rgba(26,255,116,.3);filter:blur(65px)}.wave-title{position:relative;z-index:2;display:flex;align-items:center;gap:15px}.wave-title>button{width:48px;aspect-ratio:1;border:0;border-radius:13px;color:white;background:rgba(255,255,255,.11);cursor:pointer;font-size:18px}.wave-title small,.section-heading small{color:#43ff82;font-size:10px;font-weight:900;letter-spacing:.16em}.wave-title h1{margin:4px 0 8px;font-size:36px}.wave-title span{padding:8px 13px;border-radius:20px;color:#bcc1cd;background:rgba(255,255,255,.08);font-size:12px}.discovery-section{margin-top:27px}.section-heading{display:flex;align-items:flex-end;justify-content:space-between}.section-heading h2,.album-section h2{margin:5px 0 0;font-size:21px}.section-heading>span{color:#858b9a;font-size:12px}.filter-tabs{display:flex;gap:8px;margin-top:15px;overflow-x:auto}.filter-tabs button{padding:9px 14px;border:0;border-radius:19px;color:#9298a7;background:transparent;cursor:pointer}.filter-tabs button.active{color:white;background:#20232d}.album-section{margin-top:25px}.album-grid{display:grid;grid-template-columns:repeat(5,minmax(120px,1fr));gap:14px;margin-top:14px}.album-card{min-width:0}.album-cover{position:relative;aspect-ratio:1;display:grid;place-items:center;overflow:hidden;border:1px solid transparent;border-radius:11px;font:900 38px Georgia,serif;transition:.2s}.album-card.selected .album-cover{border-color:#43ff82;box-shadow:0 0 24px rgba(67,255,130,.12)}.album-cover button{position:absolute;right:10px;bottom:10px;width:38px;aspect-ratio:1;border:0;border-radius:50%;color:#07100b;background:#43ff82;cursor:pointer;opacity:0;transform:translateY(6px);transition:.2s}.album-card:hover .album-cover button,.album-card.selected .album-cover button{opacity:1;transform:none}.album-card>strong,.album-card>small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.album-card>strong{margin-top:9px;font-size:13px}.album-card>small{margin-top:3px;color:#858b9a;font-size:11px}.album-meta{display:flex;gap:5px;margin-top:8px}.album-meta span{padding:3px 5px;border:1px solid rgba(255,255,255,.08);border-radius:4px;color:#858b9a;font-size:9px}.curated-panel{padding:11px;overflow:auto}.curated-cover{aspect-ratio:1;display:grid;place-items:center;margin-bottom:14px;border-radius:10px;font:900 42px Georgia,serif}.curated-panel>small{color:#9da3b1;font-size:9px;font-weight:800}.curated-panel h2{margin:7px 0;font-size:24px}.curated-panel>p{color:#b3b7c3;font-size:12px;line-height:1.5}.album-stats{display:flex;align-items:center;gap:7px;margin:15px 0;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.08);font-size:9px}.queue{display:grid}.queue button{min-height:50px;display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:8px;border:0;border-radius:8px;color:white;background:transparent;cursor:pointer;text-align:left}.queue button:hover,.queue button.active{background:rgba(255,255,255,.055)}.queue i{width:32px;aspect-ratio:1;display:grid;place-items:center;border-radius:7px;color:#07100b;background:#43ff82;font-style:normal}.queue strong,.queue small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.queue strong{font-size:11px}.queue small,.queue time{margin-top:3px;color:#858b9a;font-size:9px}.library-message{padding:45px;color:#858b9a;text-align:center}.library-error,.player-error{padding:13px;border-left:3px solid #ff6688;color:#ff91aa;background:rgba(255,102,136,.08);font-size:12px}.player-error{margin-top:10px}.player-error{border-radius:6px}@media(max-width:1050px){.music-dashboard{grid-template-columns:68px minmax(0,1fr)}.dashboard-header{grid-column:2}.curated-panel{display:none}.album-grid{grid-template-columns:repeat(3,minmax(120px,1fr))}}@media(max-width:680px){.music-dashboard{display:block;padding:8px}.icon-sidebar{position:fixed;z-index:40;right:8px;bottom:82px;left:8px;height:57px;flex-direction:row}.icon-sidebar .logo,.engine-state{display:none}.icon-sidebar nav{width:100%;grid-template-columns:repeat(5,1fr);margin:0}.dashboard-header{display:grid;grid-template-columns:1fr auto}.breadcrumb{display:none}.music-content{padding:10px 5px 90px}.wave-hero{height:210px}.album-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>
