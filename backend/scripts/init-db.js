const { closeDatabase, getDatabaseState, initializeDatabase } = require('../db')

async function run() {
  try {
    await initializeDatabase()
    const state = getDatabaseState()
    console.log(`Đã khởi tạo MySQL database: ${state.database}`)
  } catch (error) {
    console.error('Không thể khởi tạo MySQL:', error.message)
    process.exitCode = 1
  } finally {
    await closeDatabase()
  }
}

run()
