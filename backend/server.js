const express = require('express')

const app = express()

const songs = [
  {
    id: 1,
    title: 'Bài nhạc đầu tiên',
    artist: 'Nghệ sĩ mẫu',
    audioUrl: '/audio/demo.mp3',
  },
]

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.get('/api/songs', (_req, res) => {
  res.json({ data: songs })
})

app.listen(5000, '127.0.0.1', () => {
  console.log('API đang chạy tại http://127.0.0.1:5000')
})