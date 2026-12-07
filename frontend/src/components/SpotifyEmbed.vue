<script setup>
import { computed } from 'vue'

const props = defineProps({
  url: {
    type: String,
    required: true,
  },
  title: {
    type: String,
    default: 'Spotify Player',
  },
})

const allowedTypes = new Set([
  'track',
  'album',
  'playlist',
  'artist',
  'episode',
  'show',
])

const spotifyData = computed(() => {
  try {
    const parsed = new URL(props.url)
    if (parsed.hostname !== 'open.spotify.com') return null

    const parts = parsed.pathname.split('/').filter(Boolean)
    const typeIndex = parts.findIndex((part) => allowedTypes.has(part))
    if (typeIndex < 0) return null

    const type = parts[typeIndex]
    const id = parts[typeIndex + 1]
    if (!id || !/^[a-zA-Z0-9]+$/.test(id)) return null

    return {
      type,
      url: `https://open.spotify.com/embed/${type}/${id}`,
    }
  } catch {
    return null
  }
})

const playerHeight = computed(() => (
  ['track', 'episode'].includes(spotifyData.value?.type) ? 152 : 352
))
</script>

<template>
  <div class="spotify-embed">
    <iframe
      v-if="spotifyData"
      :src="spotifyData.url"
      :title="title"
      width="100%"
      :height="playerHeight"
      frameborder="0"
      allowfullscreen
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
      loading="lazy"
      referrerpolicy="strict-origin-when-cross-origin"
    ></iframe>

    <p v-else>Liên kết Spotify không hợp lệ.</p>
  </div>
</template>

<style scoped>
.spotify-embed {
  width: 100%;
  min-width: 280px;
}

.spotify-embed iframe {
  display: block;
  border: 0;
  border-radius: 14px;
}

.spotify-embed p {
  margin: 0;
  padding: 16px;
  border-radius: 10px;
  color: #ff93ad;
  background: #151821;
}
</style>
