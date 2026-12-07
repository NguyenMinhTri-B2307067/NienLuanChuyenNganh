import { defineStore } from 'pinia'
import { io } from 'socket.io-client'

let socket = null
let bootstrapPromise = null

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    accessToken: '',
    ready: false,
    loading: false,
    error: '',
    realtimeConnected: false,
    onlineUsers: 0,
    leaderboardVersion: 0,
    catalogVersion: 0,
  }),

  getters: {
    authenticated: (state) => Boolean(state.user && state.accessToken),
    initials: (state) => (state.user?.displayName || 'ES')
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join(''),
  },

  actions: {
    async bootstrap() {
      if (this.ready) return this.authenticated
      if (bootstrapPromise) return bootstrapPromise

      bootstrapPromise = this.refreshSession(false)
        .catch(() => false)
        .finally(() => {
          this.ready = true
          bootstrapPromise = null
        })
      return bootstrapPromise
    },

    async login(credentials) {
      return this.submitAuth('/api/auth/login', credentials)
    },

    async register(payload) {
      return this.submitAuth('/api/auth/register', payload)
    },

    async submitAuth(path, payload) {
      this.loading = true
      this.error = ''
      try {
        const response = await fetch(path, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.message || 'Không thể xác thực')
        this.setSession(result.data)
        this.ready = true
        return true
      } catch (error) {
        this.error = error.message || 'Không thể kết nối máy chủ'
        return false
      } finally {
        this.loading = false
      }
    },

    setSession(data) {
      this.user = data.user
      this.accessToken = data.accessToken
      this.connectRealtime()
    },

    async refreshSession(showError = true) {
      try {
        const response = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.message || 'Phiên đăng nhập đã hết hạn')
        this.setSession(result.data)
        return true
      } catch (error) {
        this.clearSession()
        if (showError) this.error = error.message
        return false
      }
    },

    async authorizedFetch(input, options = {}, allowRetry = true) {
      const headers = new Headers(options.headers || {})
      if (this.accessToken) headers.set('Authorization', `Bearer ${this.accessToken}`)
      const response = await fetch(input, {
        ...options,
        credentials: 'include',
        headers,
      })

      if (response.status === 401 && allowRetry && await this.refreshSession(false)) {
        return this.authorizedFetch(input, options, false)
      }
      return response
    },

    connectRealtime() {
      if (!socket) {
        socket = io({ autoConnect: false })
        socket.on('connect', () => { this.realtimeConnected = true })
        socket.on('disconnect', () => { this.realtimeConnected = false })
        socket.on('presence:update', ({ onlineUsers }) => {
          this.onlineUsers = Number(onlineUsers || 0)
        })
        socket.on('leaderboard:updated', () => {
          this.leaderboardVersion += 1
        })
        socket.on('songs:updated', () => {
          this.catalogVersion += 1
        })
        socket.on('connect_error', (error) => {
          this.realtimeConnected = false
          if (error.message === 'unauthorized') this.refreshSession(false)
        })
      }
      socket.auth = { token: this.accessToken || '' }
      if (socket.connected) socket.disconnect()
      socket.connect()
    },

    async logout() {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
        })
      } finally {
        this.clearSession()
      }
    },

    clearSession() {
      this.user = null
      this.accessToken = ''
      this.realtimeConnected = false
      this.onlineUsers = 0
      this.connectRealtime()
    },
  },
})
