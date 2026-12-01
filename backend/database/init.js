const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

async function initDatabase() {
  const dbName = process.env.DB_NAME || 'nienluan_music';

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  try {
    // 1. Tự động tạo Database nếu chưa tồn tại
    await connection.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    await connection.query(`USE \`${dbName}\`;`);
    console.log(`✅ Đã kiểm tra/khởi tạo database: ${dbName}`);

    // 2. Chạy toàn bộ bảng trong schema.sql
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await connection.query(schemaSql);
    console.log('✅ Đã khởi tạo 4 bảng (users, songs, beatmaps, scores).');

    // 3. Tạo sẵn 1 tài khoản mẫu để test đăng nhập & upload nhạc
    const salt = await bcrypt.genSalt(10);
    const defaultHash = await bcrypt.hash('123456', salt);
    await connection.query(
      `INSERT IGNORE INTO users (username, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      ['admin', 'admin@ctu.edu.vn', defaultHash, 'admin']
    );
    console.log('✅ Tài khoản mẫu sẵn sàng: admin@ctu.edu.vn / 123456');
  } catch (err) {
    console.error('❌ Lỗi khởi tạo database:', err.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

initDatabase();