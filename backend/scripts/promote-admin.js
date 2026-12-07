const {
  closeDatabase,
  initializeDatabase,
  query,
} = require('../db')

async function run() {
  const email = String(process.argv[2] || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Hãy truyền email hợp lệ. Ví dụ: npm run admin:promote -- admin@example.com')
  }

  await initializeDatabase()
  const [result] = await query(
    `UPDATE users
     SET role = 'admin'
     WHERE email = ?`,
    [email],
  )
  if (!result.affectedRows) throw new Error(`Không tìm thấy tài khoản ${email}`)
  console.log(`Đã cấp quyền admin cho ${email}. Hãy đăng xuất và đăng nhập lại.`)
}

run()
  .catch((error) => {
    console.error(`Không thể cấp quyền admin: ${error.message}`)
    process.exitCode = 1
  })
  .finally(() => closeDatabase())
