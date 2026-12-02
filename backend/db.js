const { mkdirSync } = require('node:fs')
const { join } = require('node:path')
const { DatabaseSync } = require('node:sqlite')

const dataDirectory = join(__dirname, 'data')
mkdirSync(dataDirectory, { recursive: true })

const db = new DatabaseSync(join(dataDirectory, 'emptee.sqlite'))

db.exec(`
  CREATE TABLE IF NOT EXISTS songs (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    audio_url TEXT NOT NULL
  )
`)

module.exports = db