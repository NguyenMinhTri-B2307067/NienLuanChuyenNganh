const express = require('express')
const { createServer } = require('node:http')
const { mkdirSync } = require('node:fs')
const { unlink } = require('node:fs/promises')
const { extname, join } = require('node:path')
const { randomUUID } = require('node:crypto')
const multer = require('multer')
const helmet = require('helmet')
const { Server } = require('socket.io')
const {
  closeDatabase,
  getDatabaseState,
  initializeDatabase,
  query,
} = require('./db')
const {
  authenticateAccessToken,
  createAuthRouter,
  requireAdmin,
  verifyAccessToken,
} = require('./auth')

const app = express()
const httpServer = createServer(app)
const port = Number(process.env.PORT || 5000)
const uploadDirectory = join(__dirname, 'uploads')

mkdirSync(uploadDirectory, { recursive: true })

const realtimeOrigins = (process.env.FRONTEND_ORIGINS
  || 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
const io = new Server(httpServer, {
  cors: {
    origin: realtimeOrigins,
    credentials: true,
  },
})
const onlineUsers = new Map()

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
  { id: 1, title: 'Electric Dreams', artist: 'Nova Pulse', genre: 'Electronic', bpm: 128, duration: 18, sourceType: 'synth', audioUrl: 'synth:128', spotifyUrl: null, color: 'linear-gradient(135deg, #64d7ff, #4355c8 58%, #d449a0)' },
  { id: 2, title: 'After Midnight', artist: 'Lunar Echo', genre: 'Lo-fi', bpm: 92, duration: 18, sourceType: 'synth', audioUrl: 'synth:92', spotifyUrl: null, color: 'linear-gradient(135deg, #f19b44, #39b9a7 55%, #24376f)' },
  { id: 3, title: 'Silent Motion', artist: 'Ari Lane', genre: 'Piano', bpm: 110, duration: 18, sourceType: 'synth', audioUrl: 'synth:110', spotifyUrl: null, color: 'linear-gradient(135deg, #9b1e31, #3b1220 60%, #e55b78)' },
  { id: 4, title: 'Neon Skyline', artist: 'Future Youth', genre: 'Pop', bpm: 120, duration: 18, sourceType: 'synth', audioUrl: 'synth:120', spotifyUrl: null, color: 'linear-gradient(135deg, #7e4ab0, #f08956 58%, #29184e)' },
  { id: 5, title: 'Five Signals', artist: 'White Lines', genre: 'Electronic', bpm: 136, duration: 18, sourceType: 'synth', audioUrl: 'synth:136', spotifyUrl: null, color: 'linear-gradient(135deg, #4454d5, #ee8c9f 52%, #1f265d)' },
]

app.disable('x-powered-by')
app.use(helmet())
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
    sourceType: row.source_type || 'local',
    audioUrl: row.audio_url,
    spotifyUrl: row.spotify_url,
    coverUrl: row.cover_url,
    color: row.color,
    beatmapCount: Number(row.beatmap_count || 0),
    createdAt: row.created_at,
  }
}

const songSourceTypes = new Set(['local', 'synth', 'spotify'])
const songGenres = new Set(['Electronic', 'Pop', 'Piano', 'Lo-fi', 'Other'])
const defaultSongColor = 'linear-gradient(135deg, #1db954, #2368b5 55%, #7928ca)'

function optionalText(value, maximumLength = 500) {
  const text = String(value || '').trim()
  return text ? text.slice(0, maximumLength) : null
}

function normalizeSongPayload(body = {}) {
  const title = String(body.title || '').trim()
  const artist = String(body.artist || '').trim()
  const genre = String(body.genre || 'Other').trim() || 'Other'
  const sourceType = String(body.sourceType || 'local').trim().toLowerCase()
  const bpm = positiveInteger(body.bpm, 120)
  const duration = Number(body.duration || 0)
  let audioUrl = optionalText(body.audioUrl)
  const spotifyUrl = optionalText(body.spotifyUrl)
  const coverUrl = optionalText(body.coverUrl)
  const color = optionalText(body.color, 255) || defaultSongColor

  if (!title || title.length > 160 || !artist || artist.length > 160 || genre.length > 80) {
    return { error: 'Tên bài hát, nghệ sĩ hoặc thể loại không hợp lệ' }
  }
  if (!songGenres.has(genre)) {
    return { error: 'Thể loại bài hát không nằm trong danh mục cho phép' }
  }
  if (!songSourceTypes.has(sourceType)) {
    return { error: 'Nguồn nhạc phải là local, synth hoặc spotify' }
  }
  if (bpm < 30 || bpm > 300 || !Number.isFinite(duration) || duration < 0) {
    return { error: 'BPM phải từ 30–300 và thời lượng không được âm' }
  }
  if (sourceType === 'spotify') {
    if (!spotifyUrl || !/^https:\/\/open\.spotify\.com\/(track|album|playlist)\//i.test(spotifyUrl)) {
      return { error: 'Vui lòng nhập liên kết Spotify hợp lệ' }
    }
    audioUrl = null
  } else if (sourceType === 'synth') {
    audioUrl ||= `synth:${bpm}`
  } else if (!audioUrl) {
    return { error: 'Nguồn local cần có audioUrl' }
  }

  return {
    data: {
      title,
      artist,
      genre,
      bpm,
      duration,
      sourceType,
      audioUrl,
      spotifyUrl: sourceType === 'spotify' ? spotifyUrl : null,
      coverUrl,
      color,
    },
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

function gradeForAccuracy(accuracy) {
  if (accuracy >= 95) return 'S'
  if (accuracy >= 90) return 'A'
  if (accuracy >= 80) return 'B'
  if (accuracy >= 70) return 'C'
  return 'D'
}

function maximumBeatmapScore(noteCount) {
  let maximum = 0
  for (let combo = 1; combo <= noteCount; combo += 1) {
    maximum += 1000 + Math.min(combo, 100) * 10
  }
  return maximum
}

async function removeUploadedFile(file) {
  if (!file?.path) return
  await unlink(file.path).catch(() => {})
}

app.use('/api/auth', requireDatabase, createAuthRouter())

io.use(async (socket, next) => {
  const token = socket.handshake.auth?.token || ''
  if (!token) {
    socket.user = null
    return next()
  }
  try {
    const payload = verifyAccessToken(token)
    const [rows] = await query(
      'SELECT id, email, display_name, role FROM users WHERE id = ?',
      [Number(payload.sub)],
    )
    if (!rows[0]) return next(new Error('unauthorized'))
    socket.user = {
      id: Number(rows[0].id),
      email: rows[0].email,
      displayName: rows[0].display_name,
      role: rows[0].role,
    }
    return next()
  } catch {
    return next(new Error('unauthorized'))
  }
})

io.on('connection', (socket) => {
  if (!socket.user) return
  const userId = socket.user.id
  onlineUsers.set(userId, (onlineUsers.get(userId) || 0) + 1)
  socket.join(`user:${userId}`)
  io.emit('presence:update', { onlineUsers: onlineUsers.size })

  socket.on('disconnect', () => {
    const remaining = (onlineUsers.get(userId) || 1) - 1
    if (remaining <= 0) onlineUsers.delete(userId)
    else onlineUsers.set(userId, remaining)
    io.emit('presence:update', { onlineUsers: onlineUsers.size })
  })
})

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
    SELECT songs.id, songs.title, songs.artist, songs.genre, songs.bpm,
           songs.duration, songs.source_type, songs.audio_url,
           songs.spotify_url, songs.cover_url, songs.color, songs.created_at,
           COUNT(beatmaps.id) AS beatmap_count
    FROM songs
    LEFT JOIN beatmaps ON beatmaps.song_id = songs.id
    GROUP BY songs.id
    ORDER BY songs.created_at DESC, songs.id ASC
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
    SELECT songs.id, songs.title, songs.artist, songs.genre, songs.bpm,
           songs.duration, songs.source_type, songs.audio_url,
           songs.spotify_url, songs.cover_url, songs.color, songs.created_at,
           COUNT(beatmaps.id) AS beatmap_count
    FROM songs
    LEFT JOIN beatmaps ON beatmaps.song_id = songs.id
    WHERE songs.id = ?
    GROUP BY songs.id
  `, [id])

  if (!rows[0]) return res.status(404).json({ message: 'Không tìm thấy bài hát' })
  return res.json({ data: mapSong(rows[0]), source: 'mysql' })
}))

app.post('/api/songs', requireDatabase, authenticateAccessToken, requireAdmin, asyncRoute(async (req, res) => {
  const normalized = normalizeSongPayload(req.body)
  if (normalized.error) return res.status(400).json({ message: normalized.error })
  const song = normalized.data
  const [result] = await query(`
    INSERT INTO songs
      (title, artist, genre, bpm, duration, source_type, audio_url,
       spotify_url, cover_url, color)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    song.title,
    song.artist,
    song.genre,
    song.bpm,
    song.duration,
    song.sourceType,
    song.audioUrl,
    song.spotifyUrl,
    song.coverUrl,
    song.color,
  ])

  const [rows] = await query(`
    SELECT songs.id, songs.title, songs.artist, songs.genre, songs.bpm,
           songs.duration, songs.source_type, songs.audio_url,
           songs.spotify_url, songs.cover_url, songs.color, songs.created_at,
           0 AS beatmap_count
    FROM songs WHERE songs.id = ?
  `, [result.insertId])

  const createdSong = mapSong(rows[0])
  io.emit('songs:updated', { action: 'created', song: createdSong })
  return res.status(201).json({ data: createdSong })
}))

app.put('/api/songs/:id', requireDatabase, authenticateAccessToken, requireAdmin, asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id)
  if (!id) return res.status(400).json({ message: 'ID bài hát không hợp lệ' })

  const [existingRows] = await query('SELECT bpm FROM songs WHERE id = ?', [id])
  if (!existingRows[0]) return res.status(404).json({ message: 'Không tìm thấy bài hát' })

  const normalized = normalizeSongPayload({
    ...req.body,
    bpm: req.body.bpm ?? Number(existingRows[0].bpm),
  })
  if (normalized.error) return res.status(400).json({ message: normalized.error })
  const song = normalized.data

  const [result] = await query(`
    UPDATE songs
    SET title = ?, artist = ?, genre = ?, bpm = ?, duration = ?,
        source_type = ?, audio_url = ?, spotify_url = ?, cover_url = ?, color = ?
    WHERE id = ?
  `, [
    song.title,
    song.artist,
    song.genre,
    song.bpm,
    song.duration,
    song.sourceType,
    song.audioUrl,
    song.spotifyUrl,
    song.coverUrl,
    song.color,
    id,
  ])
  if (!result.affectedRows) return res.status(404).json({ message: 'Không tìm thấy bài hát' })

  const [rows] = await query(`
    SELECT songs.id, songs.title, songs.artist, songs.genre, songs.bpm,
           songs.duration, songs.source_type, songs.audio_url,
           songs.spotify_url, songs.cover_url, songs.color, songs.created_at,
           COUNT(beatmaps.id) AS beatmap_count
    FROM songs
    LEFT JOIN beatmaps ON beatmaps.song_id = songs.id
    WHERE songs.id = ?
    GROUP BY songs.id
  `, [id])
  const updatedSong = mapSong(rows[0])
  io.emit('songs:updated', { action: 'updated', song: updatedSong })
  return res.json({ data: updatedSong })
}))

app.delete('/api/songs/:id', requireDatabase, authenticateAccessToken, requireAdmin, asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id)
  if (!id) return res.status(400).json({ message: 'ID bài hát không hợp lệ' })

  const [result] = await query('DELETE FROM songs WHERE id = ?', [id])
  if (!result.affectedRows) return res.status(404).json({ message: 'Không tìm thấy bài hát' })
  io.emit('songs:updated', { action: 'deleted', songId: id })
  return res.status(204).end()
}))

app.post(
  '/api/songs/upload',
  requireDatabase,
  authenticateAccessToken,
  requireAdmin,
  upload.single('audio'),
  asyncRoute(async (req, res) => {
    const {
      title,
      artist,
      genre = 'Other',
      duration = 0,
    } = req.body

    if (!req.file) {
      return res.status(400).json({ message: 'Vui lòng chọn file MP3 hoặc WAV' })
    }

    const numericBpm = 120
    const numericDuration = Number(duration)

    if (!title?.trim() || !artist?.trim()) {
      await removeUploadedFile(req.file)
      return res.status(400).json({ message: 'Tên bài hát và nghệ sĩ là bắt buộc' })
    }

    if (!songGenres.has(genre.trim()) || !Number.isFinite(numericDuration) || numericDuration <= 0) {
      await removeUploadedFile(req.file)
      return res.status(400).json({ message: 'Thể loại hoặc thời lượng không hợp lệ' })
    }

    const audioUrl = `/uploads/${req.file.filename}`
    const color = 'linear-gradient(135deg, #19d98b, #2368b5 55%, #7928ca)'

    try {
      const [result] = await query(`
        INSERT INTO songs (title, artist, genre, bpm, duration, audio_url, color)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [title.trim(), artist.trim(), genre.trim(), numericBpm, numericDuration, audioUrl, color])

      const [rows] = await query(`
        SELECT id, title, artist, genre, bpm, duration, source_type,
               audio_url, spotify_url, cover_url, color, created_at
        FROM songs WHERE id = ?
      `, [result.insertId])

      const createdSong = mapSong(rows[0])
      io.emit('songs:updated', { action: 'created', song: createdSong })
      return res.status(201).json({ data: createdSong })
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

app.post('/api/beatmaps', requireDatabase, authenticateAccessToken, requireAdmin, asyncRoute(async (req, res) => {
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

  const savedBeatmap = {
      id: result.insertId,
      songId,
      difficulty,
      bpm: numericBpm,
      offsetMs: Number(offsetMs) || 0,
      notes: normalizedNotes,
  }
  io.emit('songs:updated', { action: 'beatmap-updated', songId })
  return res.status(201).json({ data: savedBeatmap })
}))

app.post('/api/scores', requireDatabase, authenticateAccessToken, asyncRoute(async (req, res) => {
  const {
    beatmapId,
    score = 0,
    maxCombo = 0,
    accuracy = 0,
  } = req.body

  const numericScore = Number(score)
  const numericCombo = Number(maxCombo)
  const numericAccuracy = Number(accuracy)
  if (
    !positiveInteger(beatmapId)
    || !Number.isInteger(numericScore)
    || numericScore < 0
    || !Number.isInteger(numericCombo)
    || numericCombo < 0
    || !Number.isFinite(numericAccuracy)
    || numericAccuracy < 0
    || numericAccuracy > 100
  ) {
    return res.status(400).json({ message: 'Dữ liệu điểm không hợp lệ' })
  }

  const [beatmaps] = await query(
    'SELECT JSON_LENGTH(notes_json) AS noteCount FROM beatmaps WHERE id = ?',
    [beatmapId],
  )
  if (!beatmaps[0]) return res.status(404).json({ message: 'Không tìm thấy beatmap' })
  const noteCount = Number(beatmaps[0].noteCount)
  if (numericCombo > noteCount || numericScore > maximumBeatmapScore(noteCount)) {
    return res.status(400).json({ message: 'Điểm hoặc combo vượt giới hạn beatmap' })
  }
  const serverGrade = gradeForAccuracy(numericAccuracy)

  const [result] = await query(`
    INSERT INTO scores (beatmap_id, user_id, player_name, score, max_combo, accuracy, grade)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `, [
    beatmapId,
    req.user.id,
    req.user.displayName,
    numericScore,
    numericCombo,
    numericAccuracy,
    serverGrade,
  ])

  io.emit('leaderboard:updated', {
    scoreId: Number(result.insertId),
    beatmapId,
    playerName: req.user.displayName,
  })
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
    SELECT scores.id, scores.beatmap_id AS beatmapId, scores.user_id AS userId,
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

app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'Không tìm thấy API' })
})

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
  const response = {
    message: status === 404 ? 'Không tìm thấy tài nguyên' : 'Lỗi máy chủ',
  }
  if (process.env.NODE_ENV !== 'production') response.detail = error.message
  res.status(status).json(response)
})

async function start() {
  try {
    await initializeDatabase()
    console.log(`MySQL đã kết nối: ${getDatabaseState().database}`)
  } catch (error) {
    console.warn(`MySQL chưa sẵn sàng (${error.code || error.message}). API đang dùng dữ liệu demo.`)
  }

  httpServer.listen(port, '127.0.0.1', () => {
    console.log(`API đang chạy tại http://127.0.0.1:${port}`)
  })

  async function shutdown() {
    httpServer.close(async () => {
      await closeDatabase()
      process.exit(0)
    })
  }

  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

start()
