<script setup>
import { computed } from 'vue'
import { usePlayerStore } from '../stores/player'

const player = usePlayerStore()
const currentTime = computed(() => formatTime(player.position))
const totalTime = computed(() => formatTime(player.duration))

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}
</script>

<template>
  <footer class="global-player">
    <section class="track-zone">
      <div class="player-cover">
        <img v-if="player.currentSong?.coverUrl" :src="player.currentSong.coverUrl" :alt="`Ảnh bìa ${player.currentSong.title}`" referrerpolicy="strict-origin-when-cross-origin">
        <span v-else>{{ player.currentSong?.title?.charAt(0) || 'E' }}</span>
      </div>
      <div class="song-information">
        <strong>{{ player.currentSong?.title || 'Chọn một bài hát' }}</strong>
        <small>{{ player.currentSong?.artist || 'Emptee Studio' }}</small>
      </div>
      <RouterLink v-if="player.currentSong && player.currentSong.sourceType !== 'spotify'" class="source-badge game" :to="{ path: '/game', query: { songId: player.currentSong.id } }">GAME</RouterLink>
      <span v-else class="source-badge" :class="{ spotify: player.currentSong?.sourceType === 'spotify' }">{{ player.currentSong?.sourceType === 'spotify' ? 'SPOTIFY' : 'LOCAL' }}</span>
    </section>

    <section class="playback-zone">
      <div class="transport-controls">
        <button type="button" :disabled="!player.queue.length" aria-label="Bài trước" @click="player.previous">|‹</button>
        <button class="play-button" type="button" :disabled="!player.currentSong || player.currentSong.sourceType === 'spotify'" :aria-label="player.playing ? 'Tạm dừng' : 'Phát'" @click="player.toggle">
          {{ player.playing ? 'Ⅱ' : '▶' }}
        </button>
        <button type="button" :disabled="!player.queue.length" aria-label="Bài tiếp theo" @click="player.next">›|</button>
      </div>
      <div class="progress-row">
        <time>{{ currentTime }}</time>
        <input class="progress" type="range" min="0" :max="player.duration || 1" step="0.01" :value="player.position" @input="player.seek($event.target.value)">
        <time>{{ totalTime }}</time>
      </div>
    </section>

    <section class="volume-zone">
      <span>VOL</span>
      <input class="volume" type="range" min="0" max="1" step="0.01" :value="player.volume" @input="player.setVolume($event.target.value)">
    </section>
  </footer>
</template>

<style scoped>
.global-player{position:fixed;z-index:60;right:0;bottom:0;left:var(--sidebar-width,220px);height:92px;display:grid;grid-template-columns:minmax(250px,1fr) minmax(320px,1.3fr) minmax(170px,.8fr);align-items:center;gap:22px;padding:9px 28px;border-top:1px solid rgba(255,255,255,.1);background:rgba(18,18,18,.98);box-shadow:0 -10px 35px rgba(0,0,0,.25);backdrop-filter:blur(20px);transition:left .25s ease}.track-zone{min-width:0;display:flex;align-items:center;gap:12px}.player-cover{width:54px;aspect-ratio:1;flex:0 0 auto;display:grid;place-items:center;overflow:hidden;border-radius:7px;color:#fff;background:#282828;font-size:19px;font-weight:800}.player-cover img{width:100%;height:100%;object-fit:cover}.song-information{min-width:0}.song-information strong,.song-information small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.song-information strong{font-size:13px}.song-information small{margin-top:4px;color:#a7a7a7;font-size:11px}.source-badge{flex:0 0 auto;padding:5px 7px;border:1px solid rgba(255,255,255,.15);border-radius:5px;color:#b3b3b3;font-size:10px;font-weight:800;letter-spacing:.06em;text-decoration:none}.source-badge.spotify{border-color:rgba(29,185,84,.45);color:#1ed760}.source-badge.game{border-color:rgba(139,92,246,.55);color:#a78bfa}.playback-zone{min-width:0;display:grid;gap:5px}.transport-controls{display:flex;align-items:center;justify-content:center;gap:18px}.transport-controls button{width:30px;height:30px;border:0;color:#b3b3b3;background:transparent;cursor:pointer;font-size:18px}.transport-controls button:hover{color:#fff}.transport-controls button:disabled{opacity:.3;cursor:not-allowed}.transport-controls .play-button{width:38px;height:38px;border-radius:50%;color:#121212;background:#fff;font-size:14px;transition:transform .16s ease}.transport-controls .play-button:hover:not(:disabled){color:#121212;transform:scale(1.06)}.progress-row{display:grid;grid-template-columns:38px minmax(100px,1fr) 38px;align-items:center;gap:8px}.progress-row time,.volume-zone span{color:#a7a7a7;font-size:10px;font-variant-numeric:tabular-nums}.progress,.volume{width:100%;height:4px;accent-color:#1db954;cursor:pointer}.volume-zone{display:grid;grid-template-columns:30px minmax(80px,140px);align-items:center;justify-content:end;gap:8px}
@media(max-width:900px){.global-player{grid-template-columns:minmax(180px,1fr) minmax(260px,1.2fr);padding-inline:16px}.volume-zone{display:none}}
@media(max-width:680px){.global-player{left:0;height:76px;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:8px 12px}.track-zone{gap:8px}.player-cover{width:43px}.source-badge,.progress-row,.volume-zone{display:none}.playback-zone{display:block}.transport-controls{gap:3px}.transport-controls button:first-child,.transport-controls button:last-child{display:none}.transport-controls .play-button{width:40px;height:40px}}
.global-player{isolation:isolate}
</style>
