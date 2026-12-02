const express = require('express')
const { mkdirSync } = require('node:fs')
const { unlink } = require('node:fs/promises')
const { extname, join } = require('node:path')
const { randomUUID } = require('node:crypto')
const multer = require('multer')
const {
  closeDatabase,
  getDatabaseState,
  initializeDatabase,
  query,
} = require('./db')

const app = express()
const port = Number(process.env.PORT || 5000)
const uploadDirectory = join(__dirname, 'uploads')

mkdirSync(uploadDirectory, { recursive: true })

const allowedAudioExtensions = new Set(['.mp3', '.wav'])
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDirectory,
    filename: (_req, file, callback) => {
      callback(null, `${Date.now()}-${randomUUID()}${extname(file.originalname).toLowerCase()}`)
    },
  }),
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const extension = extname(file.originalname).toLowerCase()
    if (!allowedAudioExtensions.has(extension)) {
      return callback(new Error('Chỉ chấp nhận file MP3 hoặc WAV'))
    }
    return callback(null, true)
  },
})

const fallbackSongs = [
  { id: 1, title: 'Electric Dreams', artist: 'Nova Pulse', genre: 'Electronic', bpm: 128, duration: 18, audioUrl: 'synth:128', color: 'linear-gradient(135deg, #64d7ff, #4355c8 58%, #d449a0)' },
  { id: 2, title: 'After Midnight', artist: 'Lunar Echo', genre: 'Lo-fi', bpm: 92, duration: 18, audioUrl: 'synth:92', color: 'linear-gradient(135deg, #f19b44, #39b9a7 55%, #24376f)' },
  { id: 3, title: 'Silent Motion', artist: 'Ari Lane', genre: 'Piano', bpm: 110, duration: 18, audioUrl: 'synth:110', color: 'linear-gradient(135deg, #9b1e31, #3b1220 60%, #e55b78)' },
  { id: 4, title: 'Neon Skyline', artist: 'Future Youth', genre: 'Pop', bpm: 120, duration: 18, audioUrl: 'synth:120', color: 'linear-gradient(135deg, #7e4ab0, #f08956 58%, #29184e)' },
  { id: 5, title: 'Five Signals', artist: 'White Lines', genre: 'Electronic', bpm: 136, duration: 18, audioUrl: 'synth:136', color: 'linear-gradient(135deg, #4454d5, #ee8c9f 52%, #1f265d)' },
]

app.use(express.json({ limit: '2mb' }))
app.use('/uploads', express.static(uploadDirectory, {
  fallthrough: false,
  maxAge: '1h',
}))

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)
}

function mapSong(row) {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    genre: row.genre,
    bpm: Number(row.bpm),
    duration: Number(row.duration),
    audioUrl: row.audio_url,
    coverUrl: row.cover_url,
    color: row.color,
    createdAt: row.created_at,
  }
}

function requireDatabase(_req, res, next) {
  const state = getDatabaseState()
  if (state.connected) return next()

  return res.status(503).json({
    message: 'MySQL chưa sẵn sàng. Hãy bật MySQL và kiểm tra file backend/.env.',
    database: state,
  })
}

function positiveInteger(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback
}

async function removeUploadedFile(file) {
  if (!file?.path) return
  await unlink(file.path).catch(() => {})
}

app.get('/api/health', (_req, res) => {
  const database = getDatabaseState()
  res.json({
    status: 'ok',
    database: database.connected ? 'mysql' : 'fallback',
    databaseName: database.database,
    databaseError: database.error,
  })
})

app.get('/api/songs', asyncRoute(async (_req, res) => {
  if (!getDatabaseState().connected) {
    return res.json({ data: fallbackSongs, source: 'fallback' })
  }

  const [rows] = await query(`
    SELECT id, title, artist, genre, bpm, duration, audio_url, cover_url, color, created_at
    FROM songs
    ORDER BY created_at DESC, id ASC
  `)
  return res.json({ data: rows.map(mapSong), source: 'mysql' })
}))

app.get('/api/songs/:id', asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id)

  if (!getDatabaseState().connected) {
    const song = fallbackSongs.find((item) => item.id === id)
    return song
      ? res.json({ data: song, source: 'fallback' })
      : res.status(404).json({ message: 'Không tìm thấy bài hát' })
  }

  const [rows] = await query(`
    SELECT id, title, artist, genre, bpm, duration, audio_url, cover_url, color, created_at
    FROM songs WHERE id = ?
  `, [id])

  if (!rows[0]) return res.status(404).json({ message: 'Không tìm thấy bài hát' })
  return res.json({ data: mapSong(rows[0]), source: 'mysql' })
}))

app.post('/api/songs', requireDatabase, asyncRoute(async (req, res) => {
  const {
    title,
    artist,
    genre = 'Other',
    bpm = 120,
    duration = 0,
    audioUrl,
    coverUrl = null,
    color = null,
  } = req.body

  if (!title?.trim() || !artist?.trim() || !audioUrl?.trim()) {
    return res.status(400).json({ message: 'title, artist và audioUrl là bắt buộc' })
  }

  const numericBpm = positiveInteger(bpm, 120)
  const numericDuration = Number(duration)

  if (numericBpm < 30 || numericBpm > 300 || !Number.isFinite(numericDuration) || numericDuration < 0) {
    return res.status(400).json({ message: 'BPM hoặc thời lượng không hợp lệ' })
  }

  const [result] = await query(`
    INSERT INTO songs (title, artist, genre, bpm, duration, audio_url, cover_url, color)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [title.trim(), artist.trim(), genre.trim(), numericBpm, numericDuration, audioUrl.trim(), coverUrl, color])

  const [rows] = await query(`
    SELECT id, title, artist, genre, bpm, duration, audio_url, cover_url, color, created_at
    FROM songs WHERE id = ?
  `, [result.insertId])

  return res.status(201).json({ data: mapSong(rows[0]) })
}))

app.post(
  '/api/songs/upload',
  requireDatabase,
  upload.single('audio'),
  asyncRoute(async (req, res) => {
    const {
      title,
      artist,
      genre = 'Other',
      bpm = 120,
      duration = 0,
    } = req.body

    if (!req.file) {
      return res.status(400).json({ message: 'Vui lòng chọn file MP3 hoặc WAV' })
    }

    const numericBpm = positiveInteger(bpm, 120)
    const numericDuration = Number(duration)

    if (!title?.trim() || !artist?.trim()) {
      await removeUploadedFile(req.file)
      return res.status(400).json({ message: 'Tên bài hát và nghệ sĩ là bắt buộc' })
    }

    if (numericBpm < 30 || numericBpm > 300 || !Number.isFinite(numericDuration) || numericDuration <= 0) {
      await removeUploadedFile(req.file)
      return res.status(400).json({ message: 'BPM hoặc thời lượng không hợp lệ' })
    }

    const audioUrl = `/uploads/${req.file.filename}`
    const color = 'linear-gradient(135deg, #19d98b, #2368b5 55%, #7928ca)'

    try {
      const [result] = await query(`
        INSERT INTO songs (title, artist, genre, bpm, duration, audio_url, color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [title.trim(), artist.trim(), genre.trim(), numericBpm, numericDuration, audioUrl, color])

      const [rows] = await query(`
        SELECT id, title, artist, genre, bpm, duration, audio_url, cover_url, color, created_at
        FROM songs WHERE id = ?
      `, [result.insertId])

      return res.status(201).json({ data: mapSong(rows[0]) })
    } catch (error) {
      await removeUploadedFile(req.file)
      throw error
    }
  }),
)

app.get('/api/songs/:songId/beatmaps', requireDatabase, asyncRoute(async (req, res) => {
  const songId = positiveInteger(req.params.songId)
  const [rows] = await query(`
    SELECT id, song_id AS songId, difficulty, bpm, offset_ms AS offsetMs,
           JSON_LENGTH(notes_json) AS noteCount, created_at AS createdAt
    FROM beatmaps
    WHERE song_id = ?
    ORDER BY FIELD(difficulty, 'easy', 'normal', 'hard')
  `, [songId])
  res.json({ data: rows })
}))

app.get('/api/beatmaps/:id', requireDatabase, asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id)
  const [rows] = await query(`
    SELECT id, song_id AS songId, difficulty, bpm, offset_ms AS offsetMs,
           notes_json AS notes, created_at AS createdAt
    FROM beatmaps WHERE id = ?
  `, [id])

  if (!rows[0]) return res.status(404).json({ message: 'Không tìm thấy beatmap' })
  const beatmap = rows[0]
  if (typeof beatmap.notes === 'string') beatmap.notes = JSON.parse(beatmap.notes)
  return res.json({ data: beatmap })
}))

app.post('/api/beatmaps', requireDatabase, asyncRoute(async (req, res) => {
  const { songId, difficulty, bpm, offsetMs = 0, notes } = req.body
  const allowedDifficulties = new Set(['easy', 'normal', 'hard'])

  if (
    !positiveInteger(songId)
    || !allowedDifficulties.has(difficulty)
    || !Array.isArray(notes)
    || notes.length === 0
    || notes.length > 20000
  ) {
    return res.status(400).json({ message: 'songId, difficulty và notes không hợp lệ' })
  }

  const numericBpm = positiveInteger(bpm)
  if (numericBpm < 30 || numericBpm > 300) {
    return res.status(400).json({ message: 'BPM phải nằm trong khoảng 30–300' })
  }

  const normalizedNotes = notes.map((note) => ({
    time: Number(note.time),
    lane: Number(note.lane),
    type: note.type || 'tap',
  }))
  const hasInvalidNote = normalizedNotes.some((note, index) => (
    !Number.isInteger(note.time)
    || note.time < 0
    || !Number.isInteger(note.lane)
    || note.lane < 0
    || note.lane > 3
    || note.type !== 'tap'
    || (index > 0 && note.time <= normalizedNotes[index - 1].time)
  ))

  if (hasInvalidNote) {
    return res.status(400).json({
      message: 'Mỗi note cần có time tăng dần, lane 0–3 và type tap',
    })
  }

  const [result] = await query(`
    INSERT INTO beatmaps (song_id, difficulty, bpm, offset_ms, notes_json)
    VALUES (?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      id = LAST_INSERT_ID(id),
      bpm = VALUES(bpm),
      offset_ms = VALUES(offset_ms),
      notes_json = VALUES(notes_json)
  `, [songId, difficulty, numericBpm, Number(offsetMs) || 0, JSON.stringify(normalizedNotes)])

  return res.status(201).json({
    data: {
      id: result.insertId,
      songId,
      difficulty,
      bpm: numericBpm,
      offsetMs: Number(offsetMs) || 0,
      notes: normalizedNotes,
    },
  })
}))

app.post('/api/scores', requireDatabase, asyncRoute(async (req, res) => {
  const {
    beatmapId,
    playerName = 'Guest',
    score = 0,
    maxCombo = 0,
    accuracy = 0,
    grade = 'F',
  } = req.body

  const numericAccuracy = Number(accuracy)
  if (!positiveInteger(beatmapId) || numericAccuracy < 0 || numericAccuracy > 100) {
    return res.status(400).json({ message: 'Dữ liệu điểm không hợp lệ' })
  }

  const [result] = await query(`
    INSERT INTO scores (beatmap_id, player_name, score, max_combo, accuracy, grade)
    VALUES (?, ?, ?, ?, ?, ?)
  `, [
    beatmapId,
    String(playerName).trim().slice(0, 80) || 'Guest',
    positiveInteger(score),
    positiveInteger(maxCombo),
    numericAccuracy,
    String(grade).trim().slice(0, 4) || 'F',
  ])

  return res.status(201).json({ data: { id: result.insertId } })
}))

app.get('/api/leaderboard', requireDatabase, asyncRoute(async (req, res) => {
  const limit = Math.min(Math.max(positiveInteger(req.query.limit, 10), 1), 50)
  const beatmapId = positiveInteger(req.query.beatmapId)
  const values = []
  let where = ''

  if (beatmapId) {
    where = 'WHERE scores.beatmap_id = ?'
    values.push(beatmapId)
  }

  values.push(limit)
  const [rows] = await query(`
    SELECT scores.id, scores.beatmap_id AS beatmapId,
           scores.player_name AS playerName, scores.score,
           scores.max_combo AS maxCombo, scores.accuracy, scores.grade,
           scores.created_at AS createdAt, beatmaps.difficulty,
           songs.id AS songId, songs.title AS songTitle
    FROM scores
    INNER JOIN beatmaps ON beatmaps.id = scores.beatmap_id
    INNER JOIN songs ON songs.id = beatmaps.song_id
    ${where}
    ORDER BY scores.score DESC, scores.accuracy DESC, scores.created_at ASC
    LIMIT ?
  `, values)

  res.json({ data: rows })
}))

app.use((error, _req, res, _next) => {
  console.error(error)
  if (error instanceof multer.MulterError || error.message === 'Chỉ chấp nhận file MP3 hoặc WAV') {
    return res.status(400).json({
      message: error.code === 'LIMIT_FILE_SIZE'
        ? 'File âm thanh không được vượt quá 30 MB'
        : error.message,
    })
  }
  const status = Number(error.status || error.statusCode || 500)
  res.status(status).json({
    message: status === 404 ? 'Không tìm thấy tài nguyên' : 'Lỗi máy chủ',
    detail: error.message,
  })
})

async function start() {
  try {
    await initializeDatabase()
    console.log(`MySQL đã kết nối: ${getDatabaseState().database}`)
  } catch (error) {
    console.warn(`MySQL chưa sẵn sàng (${error.code || error.message}). API đang dùng dữ liệu demo.`)
  }

  const server = app.listen(port, '127.0.0.1', () => {
    console.log(`API đang chạy tại http://127.0.0.1:${port}`)
  })

  async function shutdown() {
    server.close(async () => {
      await closeDatabase()
      process.exit(0)
    })
  }

  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

start()
