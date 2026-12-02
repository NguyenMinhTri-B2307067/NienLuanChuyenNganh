<script setup>
import { computed } from 'vue'
import { usePlayerStore } from '../stores/player'

const player = usePlayerStore()

const currentTime = computed(() => formatTime(player.position))
const totalTime = computed(() => formatTime(player.duration))

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'

  const minutes = Math.floor(seconds / 60)
  const remaining = Math.floor(seconds % 60)

  return `${minutes}:${String(remaining).padStart(2, '0')}`
}
</script>

<template>
  <footer class="global-player">
    <div class="player-cover">
      {{ player.currentSong?.title?.charAt(0) || 'R' }}
    </div>

    <div class="song-information">
      <strong>
        {{ player.currentSong?.title || 'Chọn một bài hát' }}
      </strong>

      <small>
        {{ player.currentSong?.artist || 'Emptee Studio' }}
      </small>
    </div>

    <button
      class="play-button"
      :disabled="!player.currentSong"
      @click="player.toggle"
    >
      {{ player.playing ? 'Ⅱ' : '▶' }}
    </button>

    <time>{{ currentTime }}</time>

    <input
      class="progress"
      type="range"
      min="0"
      :max="player.duration || 1"
      step="0.01"
      :value="player.position"
      @input="player.seek($event.target.value)"
    >

    <time>{{ totalTime }}</time>

    <span class="volume-label">VOL</span>

    <input
      class="volume"
      type="range"
      min="0"
      max="1"
      step="0.01"
      :value="player.volume"
      @input="player.setVolume($event.target.value)"
    >
  </footer>
</template>

<style scoped>
.global-player {
  position: fixed;
  z-index: 50;
  right: 0;
  bottom: 0;
  left: 0;
  height: 92px;
  display: grid;
  grid-template-columns:
    48px minmax(150px, 230px) 48px
    42px minmax(180px, 1fr) 42px
    30px 130px;
  align-items: center;
  gap: 12px;
  padding: 0 27px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(27, 30, 39, 0.97);
  backdrop-filter: blur(20px);
}

.player-cover {
  width: 46px;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  border-radius: 8px;
  color: #07100b;
  background: linear-gradient(135deg, #43ff82, #48c7e8);
  font: 900 18px Georgia, serif;
}

.song-information {
  min-width: 0;
}

.song-information strong,
.song-information small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.song-information strong {
  font-size: 13px;
}

.song-information small,
.global-player time,
.volume-label {
  color: #858b9a;
  font-size: 10px;
}

.play-button {
  width: 43px;
  aspect-ratio: 1;
  border: 0;
  border-radius: 50%;
  color: #07100b;
  background: #43ff82;
  cursor: pointer;
}

.play-button:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.progress,
.volume {
  width: 100%;
  accent-color: #43ff82;
}

@media (max-width: 680px) {
  .global-player {
    height: 76px;
    grid-template-columns: 42px minmax(0, 1fr) 42px;
    padding: 0 14px;
  }

  .global-player time,
  .progress,
  .volume-label,
  .volume {
    display: none;
  }
}
</style>