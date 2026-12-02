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
    await executeSqlFile(pool, 'seed.sql')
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
