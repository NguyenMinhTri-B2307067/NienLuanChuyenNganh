<script setup>
import { onMounted, ref } from 'vue'

const songs = ref([])
const selectedSong = ref(null)
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const response = await fetch('/api/songs')
    if (!response.ok) {
      throw new Error(`Không tải được thư viện (HTTP ${response.status}).`)
    }

    const result = await response.json()
    songs.value = result.data
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <main>
    <h1>Emptee Studio</h1>
    <h2>Thư viện nhạc</h2>

    <p v-if="loading">Đang tải bài hát…</p>
    <p v-else-if="error" role="alert">{{ error }}</p>
    <p v-else-if="songs.length === 0">Thư viện chưa có bài hát.</p>

    <ul v-else>
      <li v-for="song in songs" :key="song.id">
        <button type="button" @click="selectedSong = song">
          {{ song.title }} — {{ song.artist }}
        </button>
      </li>
    </ul>

    <section v-if="selectedSong">
      <h2>{{ selectedSong.title }}</h2>
      <audio
        :key="selectedSong.id"
        :src="selectedSong.audioUrl"
        controls
      ></audio>
    </section>
  </main>
</template>