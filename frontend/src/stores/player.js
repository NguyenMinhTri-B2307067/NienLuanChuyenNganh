import { defineStore } from 'pinia'
import { resolveAudioSource } from '../utils/audioSource'

let audio = null
let animationFrame = 0

export const usePlayerStore = defineStore('player', {
  state: () => ({
    currentSong: null,
    playing: false,
    position: 0,
    duration: 0,
    volume: 0.75,
    loading: false,
    error: '',
  }),

  getters: {
    progress: (state) => state.duration
      ? Math.min(100, (state.position / state.duration) * 100)
      : 0,
  },

  actions: {
    ensureAudio() {
      if (audio) return audio

      audio = new Audio()
      audio.preload = 'metadata'
      audio.volume = this.volume

      audio.addEventListener('loadedmetadata', () => {
        this.duration = Number.isFinite(audio.duration) ? audio.duration : 0
        this.loading = false
      })

      audio.addEventListener('ended', () => {
        this.playing = false
        this.position = this.duration
        cancelAnimationFrame(animationFrame)
      })

      audio.addEventListener('error', () => {
        this.playing = false
        this.loading = false
        this.error = 'Không thể phát nguồn âm thanh này.'
        cancelAnimationFrame(animationFrame)
      })

      return audio
    },

    resolveSource(song) {
      return resolveAudioSource(song)
    },

    async play(song = this.currentSong) {
      if (!song) return false
      const player = this.ensureAudio()
      this.error = ''

      if (this.currentSong?.id !== song.id) {
        this.loading = true
        player.src = this.resolveSource(song)
        this.currentSong = song
        this.position = 0
        this.duration = Number(song.duration || 0)
      }

      try {
        await player.play()
        this.playing = true
        this.loading = false
        this.tick()
        return true
      } catch (error) {
        this.playing = false
        this.loading = false
        this.error = error.message || 'Trình duyệt không cho phép phát âm thanh.'
        return false
      }
    },

    pause() {
      if (!audio) return
      audio.pause()
      this.position = audio.currentTime || 0
      this.playing = false
      cancelAnimationFrame(animationFrame)
    },

    toggle() {
      if (this.playing) this.pause()
      else this.play()
    },

    seek(value) {
      if (!audio) return
      audio.currentTime = Math.max(0, Math.min(Number(value), this.duration || 0))
      this.position = audio.currentTime
    },

    setVolume(value) {
      this.volume = Number(value)
      if (audio) audio.volume = this.volume
    },

    tick() {
      cancelAnimationFrame(animationFrame)
      const update = () => {
        if (!audio || !this.playing) return
        this.position = audio.currentTime || 0
        this.duration = Number.isFinite(audio.duration) ? audio.duration : this.duration
        animationFrame = requestAnimationFrame(update)
      }
      animationFrame = requestAnimationFrame(update)
    },
  },
})
