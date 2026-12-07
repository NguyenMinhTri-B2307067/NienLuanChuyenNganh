const { readFile } = require('node:fs/promises')
const { join } = require('node:path')
const mysql = require('mysql2/promise')
require('dotenv').config()

let pool = null
let databaseState = {
  connected: false,
  database: process.env.DB_NAME || 'emptee_studio',
  error: null,
}

function getConfig() {
  const database = process.env.DB_NAME || 'emptee_studio'

  if (!/^[a-zA-Z0-9_]+$/.test(database)) {
    throw new Error('DB_NAME chỉ được chứa chữ, số và dấu gạch dưới')
  }

  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
  }
}

function splitStatements(sql) {
  return sql
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
}

async function executeSqlFile(connection, filename) {
  const sql = await readFile(join(__dirname, 'database', filename), 'utf8')
  for (const statement of splitStatements(sql)) {
    await connection.query(statement)
  }
}

const difficulties = ['easy', 'normal', 'hard']
const lanePatterns = {
  easy: [0, 1, 2, 3, 1, 2],
  normal: [0, 1, 2, 3, 0, 2, 1, 3],
  hard: [0, 1, 2, 3, 1, 3, 0, 2],
}

function createSeedNotes(song, difficulty) {
  const beatDuration = 60000 / Number(song.bpm)
  const spacing = difficulty === 'easy'
    ? beatDuration * 2
    : difficulty === 'hard'
      ? beatDuration / 2
      : beatDuration
  const endPadding = difficulty === 'hard' ? 250 : 500
  const endTime = Number(song.duration) * 1000 - endPadding
  const pattern = lanePatterns[difficulty]
  const notes = []

  for (let time = 500, index = 0; time <= endTime; time += spacing, index += 1) {
    notes.push({
      time: Math.round(time),
      lane: pattern[index % pattern.length],
      type: 'tap',
    })
  }

  return notes
}

async function seedBeatmaps(connection) {
  const [songs] = await connection.execute(
    `SELECT id, bpm, duration
     FROM songs
     WHERE source_type <> 'spotify'
     ORDER BY id`,
  )

  for (const song of songs) {
    for (const difficulty of difficulties) {
      const notes = createSeedNotes(song, difficulty)
      await connection.execute(
        `INSERT IGNORE INTO beatmaps
          (song_id, difficulty, bpm, offset_ms, notes_json)
         VALUES (?, ?, ?, ?, ?)`,
        [song.id, difficulty, Number(song.bpm), 0, JSON.stringify(notes)],
      )
    }
  }
}

async function migrateExistingSchema(connection, database) {
  const [userColumns] = await connection.execute(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users'`,
    [database],
  )
  const usersSchema = new Set(userColumns.map((column) => column.COLUMN_NAME))
  if (!usersSchema.has('role')) {
    await connection.query(
      `ALTER TABLE users
       ADD COLUMN role ENUM('user', 'admin') NOT NULL DEFAULT 'user'
       AFTER display_name`,
    )
  }

  const [songColumns] = await connection.execute(
    `SELECT COLUMN_NAME, IS_NULLABLE
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'songs'`,
    [database],
  )
  const songsSchema = new Map(
    songColumns.map((column) => [column.COLUMN_NAME, column]),
  )

  if (!songsSchema.has('source_type')) {
    await connection.query(
      `ALTER TABLE songs
       ADD COLUMN source_type ENUM('local', 'synth', 'spotify')
       NOT NULL DEFAULT 'local' AFTER duration`,
    )
  }

  if (songsSchema.get('audio_url')?.IS_NULLABLE === 'NO') {
    await connection.query(
      'ALTER TABLE songs MODIFY COLUMN audio_url VARCHAR(500) NULL',
    )
  }

  if (!songsSchema.has('spotify_url')) {
    await connection.query(
      'ALTER TABLE songs ADD COLUMN spotify_url VARCHAR(500) NULL AFTER audio_url',
    )
  }

  await connection.query(
    `UPDATE songs
     SET source_type = 'synth'
     WHERE audio_url LIKE 'synth:%' AND source_type = 'local'`,
  )

  const [scoreColumns] = await connection.execute(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'scores' AND COLUMN_NAME = 'user_id'`,
    [database],
  )
  if (!scoreColumns.length) {
    await connection.query(
      'ALTER TABLE scores ADD COLUMN user_id INT UNSIGNED NULL AFTER beatmap_id',
    )
    await connection.query('ALTER TABLE scores ADD INDEX idx_scores_user (user_id)')
    await connection.query(
      `ALTER TABLE scores
       ADD CONSTRAINT fk_scores_user
       FOREIGN KEY (user_id) REFERENCES users(id)
       ON UPDATE CASCADE ON DELETE SET NULL`,
    )
  }
}

async function initializeDatabase() {
  const config = getConfig()
  let bootstrapConnection

  try {
    bootstrapConnection = await mysql.createConnection({
      host: config.host,
      port: config.port,
      user: config.user,
      password: config.password,
    })

    await bootstrapConnection.query(
      `CREATE DATABASE IF NOT EXISTS \`${config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    )
    await bootstrapConnection.end()
    bootstrapConnection = null

    pool = mysql.createPool({
      ...config,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      decimalNumbers: true,
      charset: 'utf8mb4',
    })

    await executeSqlFile(pool, 'schema.sql')
    await migrateExistingSchema(pool, config.database)
    await executeSqlFile(pool, 'seed.sql')
    await seedBeatmaps(pool)
    await pool.query('SELECT 1')

    databaseState = {
      connected: true,
      database: config.database,
      error: null,
    }
    return databaseState
  } catch (error) {
    if (bootstrapConnection) await bootstrapConnection.end().catch(() => {})
    if (pool) await pool.end().catch(() => {})
    pool = null
    databaseState = {
      connected: false,
      database: config.database,
      error: error.message,
    }
    throw error
  }
}

async function query(sql, values = []) {
  if (!pool) throw new Error('MySQL chưa được kết nối')
  return pool.execute(sql, values)
}

function getDatabaseState() {
  return { ...databaseState }
}

async function closeDatabase() {
  if (!pool) return
  await pool.end()
  pool = null
  databaseState.connected = false
}

module.exports = {
  closeDatabase,
  getDatabaseState,
  initializeDatabase,
  query,
}
