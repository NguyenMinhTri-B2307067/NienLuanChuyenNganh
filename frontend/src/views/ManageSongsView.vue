<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const songs = ref([])
const loading = ref(true)
const saving = ref(false)
const deletingId = ref(0)
const error = ref('')
const message = ref('')
const search = ref('')
const editingId = ref(0)
const genres = ['Electronic', 'Pop', 'Piano', 'Lo-fi', 'Other']

const emptyForm = () => ({
  title: '',
  artist: '',
  genre: 'Other',
  bpm: 120,
  duration: 18,
  sourceType: 'synth',
  audioUrl: '',
  spotifyUrl: '',
  coverUrl: '',
  color: 'linear-gradient(135deg, #1db954, #2368b5 55%, #7928ca)',
})
const form = reactive(emptyForm())

const filteredSongs = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  if (!keyword) return songs.value
  return songs.value.filter((song) => [
    song.title,
    song.artist,
    song.genre,
    song.sourceType,
  ].some((value) => String(value || '').toLowerCase().includes(keyword)))
})

const spotifyCount = computed(() => (
  songs.value.filter((song) => song.sourceType === 'spotify').length
))

onMounted(loadSongs)
watch(() => auth.catalogVersion, () => loadSongs(true))

async function loadSongs(silent = false) {
  if (!silent) loading.value = true
  error.value = ''
  try {
    const response = await fetch('/api/songs')
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || 'Không tải được danh sách bài hát')
    songs.value = result.data || []
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    if (!silent) loading.value = false
  }
}

function resetForm() {
  Object.assign(form, emptyForm())
  editingId.value = 0
  error.value = ''
}

function editSong(song) {
  editingId.value = song.id
  Object.assign(form, {
    title: song.title || '',
    artist: song.artist || '',
    genre: song.genre || 'Other',
    bpm: Number(song.bpm || 120),
    duration: Number(song.duration || 0),
    sourceType: song.sourceType || 'local',
    audioUrl: song.audioUrl || '',
    spotifyUrl: song.spotifyUrl || '',
    coverUrl: song.coverUrl || '',
    color: song.color || emptyForm().color,
  })
  message.value = ''
  error.value = ''
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

async function submitSong() {
  saving.value = true
  error.value = ''
  message.value = ''
  const isEditing = Boolean(editingId.value)
  const payload = {
    ...form,
    bpm: Number(form.bpm),
    duration: Number(form.duration),
    audioUrl: form.audioUrl.trim(),
  }

  try {
    const response = await auth.authorizedFetch(
      isEditing ? `/api/songs/${editingId.value}` : '/api/songs',
      {
        method: isEditing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    )
    const result = await response.json()
    if (!response.ok) throw new Error(result.message || 'Không thể lưu bài hát')

    if (isEditing) {
      const index = songs.value.findIndex((song) => song.id === editingId.value)
      if (index >= 0) songs.value[index] = result.data
      message.value = `Đã cập nhật “${result.data.title}”.`
    } else {
      songs.value.unshift(result.data)
      message.value = `Đã thêm “${result.data.title}”.`
    }
    resetForm()
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    saving.value = false
  }
}

async function deleteSong(song) {
  const accepted = window.confirm(
    `Xóa “${song.title}”? Beatmap và thành tích liên quan cũng sẽ bị xóa.`,
  )
  if (!accepted) return

  deletingId.value = song.id
  error.value = ''
  message.value = ''
  try {
    const response = await auth.authorizedFetch(`/api/songs/${song.id}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      const result = await response.json()
      throw new Error(result.message || 'Không thể xóa bài hát')
    }
    songs.value = songs.value.filter((item) => item.id !== song.id)
    if (editingId.value === song.id) resetForm()
    message.value = `Đã xóa “${song.title}”.`
  } catch (requestError) {
    error.value = requestError.message
  } finally {
    deletingId.value = 0
  }
}

function sourceLabel(sourceType) {
  return {
    local: 'Local',
    synth: 'Synth',
    spotify: 'Spotify',
  }[sourceType] || sourceType
}
</script>

<template>
  <main class="manage-page">
    <header class="page-header">
      <div>
        <small>SONG CATALOG CRUD</small>
        <h1>Quản lý bài hát</h1>
        <p>Thêm, xem, sửa, xóa và tìm kiếm dữ liệu trong bảng <code>songs</code>.</p>
      </div>
      <RouterLink to="/">Về thư viện</RouterLink>
    </header>

    <section class="summary-grid" aria-label="Thống kê thư viện">
      <article><strong>{{ songs.length }}</strong><span>Tổng bài hát</span></article>
      <article><strong>{{ spotifyCount }}</strong><span>Nguồn Spotify</span></article>
      <article><strong>{{ songs.length - spotifyCount }}</strong><span>Nguồn có âm thanh</span></article>
    </section>

    <p v-if="message" class="notice success">{{ message }}</p>
    <p v-if="error" class="notice error">{{ error }}</p>

    <div class="crud-layout">
      <section class="form-panel">
        <header>
          <div>
            <small>{{ editingId ? 'UPDATE' : 'CREATE' }}</small>
            <h2>{{ editingId ? 'Sửa bài hát' : 'Thêm bài hát' }}</h2>
          </div>
          <button v-if="editingId" type="button" class="text-button" @click="resetForm">Hủy sửa</button>
        </header>

        <form @submit.prevent="submitSong">
          <label>
            <span>Tên bài hát</span>
            <input v-model.trim="form.title" required maxlength="160" placeholder="Ví dụ: Electric Dreams">
          </label>

          <label>
            <span>Nghệ sĩ</span>
            <input v-model.trim="form.artist" required maxlength="160" placeholder="Ví dụ: Nova Pulse">
          </label>

          <div class="two-columns">
            <label>
              <span>Thể loại</span>
              <select v-model="form.genre" required>
                <option v-for="genre in genres" :key="genre" :value="genre">{{ genre }}</option>
              </select>
            </label>
            <label>
              <span>Loại nguồn</span>
              <select v-model="form.sourceType">
                <option value="synth">Synth</option>
                <option value="local">Local URL</option>
                <option value="spotify">Spotify</option>
              </select>
            </label>
          </div>

          <div class="two-columns">
            <label>
              <span>BPM</span>
              <input v-model.number="form.bpm" required type="number" min="30" max="300" placeholder="120">
            </label>
            <label>
              <span>Thời lượng (giây)</span>
              <input v-model.number="form.duration" required type="number" min="0" step="0.001">
            </label>
          </div>

          <label v-if="form.sourceType !== 'spotify'">
            <span>Audio URL</span>
            <input
              v-model.trim="form.audioUrl"
              :required="form.sourceType === 'local'"
              maxlength="500"
              :placeholder="form.sourceType === 'synth' ? 'Để trống để dùng âm thanh synth mặc định' : '/uploads/bai-hat.mp3'"
            >
          </label>

          <label v-else>
            <span>Spotify URL</span>
            <input
              v-model.trim="form.spotifyUrl"
              required
              maxlength="500"
              type="url"
              placeholder="https://open.spotify.com/track/..."
            >
          </label>

          <label>
            <span>Ảnh bìa URL</span>
            <input v-model.trim="form.coverUrl" maxlength="500" type="url" placeholder="https://.../cover.jpg">
          </label>

          <label>
            <span>Màu nền CSS</span>
            <input v-model.trim="form.color" maxlength="255">
          </label>

          <p class="form-note">
            Bài mới chưa có beatmap vẫn xuất hiện trong thư viện, nhưng chưa được đưa vào Rhythm Game.
          </p>
          <button class="primary-button" type="submit" :disabled="saving">
            {{ saving ? 'Đang lưu…' : editingId ? 'Lưu thay đổi' : 'Thêm bài hát' }}
          </button>
        </form>
      </section>

      <section class="catalog-panel">
        <header class="catalog-toolbar">
          <div><small>READ & DELETE</small><h2>Danh sách bài hát</h2></div>
          <label class="catalog-search">
            <span>⌕</span>
            <input v-model="search" type="search" placeholder="Tìm tên, nghệ sĩ, thể loại…">
          </label>
        </header>

        <p v-if="loading" class="empty-state">Đang tải danh sách…</p>
        <p v-else-if="!filteredSongs.length" class="empty-state">Không tìm thấy bài hát phù hợp.</p>

        <div v-else class="song-list">
          <article v-for="song in filteredSongs" :key="song.id" class="song-row">
            <div class="row-cover" :style="{ background: song.color }">
              <img v-if="song.coverUrl" :src="song.coverUrl" :alt="`Ảnh bìa ${song.title}`">
              <span v-else>{{ song.title.charAt(0).toUpperCase() }}</span>
            </div>
            <div class="row-main">
              <strong>{{ song.title }}</strong>
              <span>{{ song.artist }}</span>
              <div class="badges">
                <i>{{ song.genre }}</i>
                <i>{{ sourceLabel(song.sourceType) }}</i>
                <i>{{ song.beatmapCount }} beatmap</i>
              </div>
            </div>
            <div class="row-actions">
              <button type="button" class="edit-button" @click="editSong(song)">Sửa</button>
              <button
                type="button"
                class="delete-button"
                :disabled="deletingId === song.id"
                @click="deleteSong(song)"
              >{{ deletingId === song.id ? 'Đang xóa…' : 'Xóa' }}</button>
            </div>
          </article>
        </div>
      </section>
    </div>
  </main>
</template>

<style scoped>
.manage-page {
  min-height: calc(100vh - 92px);
  padding: 34px clamp(18px, 4vw, 58px) 54px;
  color: #fff;
  background:
    radial-gradient(circle at 18% 0, rgba(29, 185, 84, .12), transparent 28%),
    #121212;
}

.page-header,
.catalog-toolbar,
.form-panel>header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}

.page-header small,
.form-panel small,
.catalog-panel small {
  color: #1ed760;
  font-size: .75rem;
  font-weight: 900;
  letter-spacing: .16em;
}

.page-header h1 {
  margin: 7px 0;
  font-size: clamp(2.2rem, 5vw, 4.5rem);
  line-height: 1;
}

.page-header p {
  margin: 0;
  color: #a7a7a7;
  font-size: 1rem;
}

.page-header a,
.text-button {
  padding: 11px 15px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 20px;
  color: white;
  background: #242424;
  font-size: .9rem;
  text-decoration: none;
  cursor: pointer;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 28px 0 18px;
}

.summary-grid article {
  display: grid;
  gap: 4px;
  padding: 18px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 14px;
  background: #181818;
}

.summary-grid strong { color: #1ed760; font-size: 1.8rem; }
.summary-grid span { color: #a7a7a7; font-size: .9rem; }

.notice {
  margin: 14px 0;
  padding: 13px 16px;
  border-radius: 10px;
  font-size: .9rem;
}
.notice.success { color: #9bf6ba; background: rgba(29, 185, 84, .12); }
.notice.error { color: #ff9bb4; background: rgba(255, 80, 125, .09); }

.crud-layout {
  display: grid;
  grid-template-columns: minmax(310px, 390px) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.form-panel,
.catalog-panel {
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 14px;
  background: #181818;
}

.form-panel {
  position: sticky;
  top: 18px;
  padding: 21px;
}

.form-panel h2,
.catalog-panel h2 { margin: 5px 0 0; font-size: 1.5rem; }
.form-panel form { display: grid; gap: 14px; margin-top: 22px; }
.form-panel label { display: grid; gap: 7px; }
.form-panel label>span { color: #d0d0d0; font-size: .88rem; font-weight: 700; }

.form-panel input,
.form-panel select,
.catalog-search input {
  width: 100%;
  min-height: 45px;
  padding: 0 12px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 10px;
  outline: 0;
  color: white;
  background: #242424;
}

.form-panel select {
  appearance: none;
  padding-right: 36px;
  background-image: linear-gradient(45deg, transparent 50%, #8790a2 50%), linear-gradient(135deg, #8790a2 50%, transparent 50%);
  background-position: calc(100% - 17px) 19px, calc(100% - 12px) 19px;
  background-repeat: no-repeat;
  background-size: 5px 5px;
}

.form-panel input:focus,
.form-panel select:focus,
.catalog-search input:focus {
  border-color: #1db954;
  box-shadow: 0 0 0 3px rgba(29, 185, 84, .1);
}

.two-columns { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.form-note { margin: 0; color: #a7a7a7; font-size: .82rem; line-height: 1.5; }
.primary-button {
  min-height: 49px;
  border: 0;
  border-radius: 20px;
  color: #07110a;
  background: #1db954;
  font-weight: 900;
  cursor: pointer;
}
.primary-button:disabled { cursor: wait; opacity: .5; }
.primary-button:hover:not(:disabled) { background: #1ed760; }

.catalog-panel { padding: 21px; }
.catalog-toolbar { align-items: center; margin-bottom: 18px; }
.catalog-search {
  width: min(330px, 48%);
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 8px;
  padding-left: 12px;
  border-radius: 10px;
  color: #a7a7a7;
  background: #242424;
}
.catalog-search input { padding-left: 0; border: 0; background: transparent; }
.song-list { display: grid; gap: 8px; }
.song-row {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  align-items: center;
  gap: 14px;
  padding: 11px;
  border: 1px solid rgba(255, 255, 255, .06);
  border-radius: 12px;
  background: #242424;
}
.row-cover {
  width: 64px;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 9px;
  font-family: "Plus Jakarta Sans", sans-serif;
  font-size: 1.6rem;
  font-weight: 800;
}
.row-cover img { width: 100%; height: 100%; object-fit: cover; }
.row-main { min-width: 0; }
.row-main>strong,
.row-main>span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row-main>strong { font-size: 1rem; }
.row-main>span { margin-top: 3px; color: #a7a7a7; font-size: .85rem; }
.badges { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px; }
.badges i {
  padding: 3px 6px;
  border: 1px solid rgba(255, 255, 255, .08);
  border-radius: 5px;
  color: #a7a7a7;
  font-size: .7rem;
  font-style: normal;
}
.row-actions { display: flex; gap: 7px; }
.row-actions button {
  min-width: 58px;
  min-height: 37px;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
}
.edit-button { border: 1px solid rgba(29, 185, 84, .4); color: #1ed760; }
.delete-button { border: 1px solid rgba(255, 97, 137, .35); color: #ff7195; }
.row-actions button:disabled { cursor: wait; opacity: .45; }
.empty-state { padding: 60px 20px; color: #a7a7a7; text-align: center; }

@media (max-width: 1000px) {
  .crud-layout { grid-template-columns: 1fr; }
  .form-panel { position: static; }
}

@media (max-width: 680px) {
  .manage-page { padding: 23px 12px 110px; }
  .page-header { display: grid; }
  .page-header a { justify-self: start; }
  .summary-grid { grid-template-columns: 1fr; }
  .catalog-toolbar { display: grid; }
  .catalog-search { width: 100%; }
  .two-columns { grid-template-columns: 1fr; }
  .song-row { grid-template-columns: 52px minmax(0, 1fr); }
  .row-cover { width: 52px; }
  .row-actions { grid-column: 1 / -1; justify-content: flex-end; }
}
</style>
