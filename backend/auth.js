const express = require('express')
const bcrypt = require('bcryptjs')
const cookieParser = require('cookie-parser')
const jwt = require('jsonwebtoken')
const { createHash, randomBytes, randomUUID } = require('node:crypto')
const { rateLimit } = require('express-rate-limit')
const { query } = require('./db')

const ACCESS_TOKEN_TTL = '15m'
const REFRESH_TOKEN_DAYS = 7
const REFRESH_COOKIE = 'rs_refresh'
const JWT_ISSUER = 'rhythm-studio'
const JWT_AUDIENCE = 'rhythm-studio-web'
const configuredSecret = process.env.JWT_SECRET?.trim()
const jwtSecret = configuredSecret || randomBytes(32).toString('hex')
const dummyPasswordHash = bcrypt.hashSync('invalid-password-for-timing-only', 12)

if (!configuredSecret) {
  console.warn('JWT_SECRET chưa được cấu hình; phiên đăng nhập sẽ hết hiệu lực khi backend khởi động lại.')
}

const allowedOrigins = new Set(
  (process.env.FRONTEND_ORIGINS
    || 'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
)

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Quá nhiều yêu cầu xác thực. Vui lòng thử lại sau.' },
})

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Quá nhiều lần đăng nhập. Vui lòng thử lại sau 15 phút.' },
})

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase()
}

function validateRegistration({ email, displayName, password }) {
  const normalizedEmail = normalizeEmail(email)
  const normalizedName = String(displayName || '').trim()
  const errors = []

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 190) {
    errors.push('Email không hợp lệ')
  }
  if (normalizedName.length < 2 || normalizedName.length > 80) {
    errors.push('Tên hiển thị cần từ 2 đến 80 ký tự')
  }
  if (
    typeof password !== 'string'
    || password.length < 10
    || password.length > 128
    || !/[a-z]/.test(password)
    || !/[A-Z]/.test(password)
    || !/\d/.test(password)
    || !/[^A-Za-z0-9]/.test(password)
  ) {
    errors.push('Mật khẩu cần 10–128 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt')
  }

  return { errors, normalizedEmail, normalizedName }
}

function publicUser(row) {
  return {
    id: Number(row.id),
    email: row.email,
    displayName: row.display_name,
    role: row.role || 'user',
    createdAt: row.created_at,
  }
}

function signAccessToken(userId) {
  return jwt.sign({}, jwtSecret, {
    algorithm: 'HS256',
    audience: JWT_AUDIENCE,
    expiresIn: ACCESS_TOKEN_TTL,
    issuer: JWT_ISSUER,
    jwtid: randomUUID(),
    subject: String(userId),
  })
}

function verifyAccessToken(token) {
  return jwt.verify(token, jwtSecret, {
    algorithms: ['HS256'],
    audience: JWT_AUDIENCE,
    issuer: JWT_ISSUER,
  })
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

function cookieOptions() {
  return {
    httpOnly: true,
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
    path: '/api/auth',
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',
  }
}

function clearRefreshCookie(res) {
  const { maxAge: _maxAge, ...options } = cookieOptions()
  res.clearCookie(REFRESH_COOKIE, options)
}

function requireTrustedOrigin(req, res, next) {
  const origin = req.get('origin')
  if (!origin || allowedOrigins.has(origin)) return next()
  return res.status(403).json({ message: 'Origin không được phép' })
}

async function createRefreshSession(userId, req, res) {
  const rawToken = randomBytes(48).toString('base64url')
  const hash = tokenHash(rawToken)
  await query(
    `INSERT INTO refresh_tokens
      (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY), ?, ?)`,
    [
      userId,
      hash,
      REFRESH_TOKEN_DAYS,
      String(req.get('user-agent') || '').slice(0, 255) || null,
      String(req.ip || '').slice(0, 64) || null,
    ],
  )
  res.cookie(REFRESH_COOKIE, rawToken, cookieOptions())
  return { hash, rawToken }
}

async function authenticateAccessToken(req, res, next) {
  const authorization = req.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return res.status(401).json({ message: 'Vui lòng đăng nhập' })

  try {
    const payload = verifyAccessToken(token)
    const [rows] = await query(
      'SELECT id, email, display_name, role, created_at FROM users WHERE id = ?',
      [Number(payload.sub)],
    )
    if (!rows[0]) return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ' })
    req.user = publicUser(rows[0])
    return next()
  } catch {
    return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ' })
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role === 'admin') return next()
  return res.status(403).json({ message: 'Chức năng này chỉ dành cho quản trị viên' })
}

function createAuthRouter() {
  const router = express.Router()
  router.use(cookieParser())

  router.post('/register', requireTrustedOrigin, authLimiter, async (req, res, next) => {
    try {
      const { errors, normalizedEmail, normalizedName } = validateRegistration(req.body || {})
      if (errors.length) return res.status(400).json({ message: errors[0], errors })

      const passwordHash = await bcrypt.hash(req.body.password, 12)
      const [result] = await query(
        'INSERT INTO users (email, display_name, password_hash) VALUES (?, ?, ?)',
        [normalizedEmail, normalizedName, passwordHash],
      )
      const user = {
        id: Number(result.insertId),
        email: normalizedEmail,
        displayName: normalizedName,
        role: 'user',
      }
      await createRefreshSession(user.id, req, res)
      return res.status(201).json({ data: { user, accessToken: signAccessToken(user.id) } })
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ message: 'Email đã được sử dụng' })
      }
      return next(error)
    }
  })

  router.post('/login', requireTrustedOrigin, loginLimiter, async (req, res, next) => {
    try {
      const email = normalizeEmail(req.body?.email)
      const password = String(req.body?.password || '')
      const [rows] = await query(
        `SELECT id, email, display_name, role, password_hash, failed_login_count,
                locked_until, created_at
         FROM users WHERE email = ?`,
        [email],
      )
      const account = rows[0]

      if (!account) {
        await bcrypt.compare(password, dummyPasswordHash)
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' })
      }

      if (account.locked_until && new Date(account.locked_until) > new Date()) {
        return res.status(423).json({ message: 'Tài khoản đang tạm khóa. Vui lòng thử lại sau.' })
      }

      const validPassword = await bcrypt.compare(password, account.password_hash)
      if (!validPassword) {
        const failedCount = Number(account.failed_login_count || 0) + 1
        await query(
          `UPDATE users
           SET failed_login_count = ?,
               locked_until = IF(? >= 5, DATE_ADD(NOW(), INTERVAL 15 MINUTE), NULL)
           WHERE id = ?`,
          [failedCount, failedCount, account.id],
        )
        return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng' })
      }

      await query(
        `UPDATE users
         SET failed_login_count = 0, locked_until = NULL, last_login_at = NOW()
         WHERE id = ?`,
        [account.id],
      )
      await createRefreshSession(account.id, req, res)
      return res.json({
        data: {
          user: publicUser(account),
          accessToken: signAccessToken(account.id),
        },
      })
    } catch (error) {
      return next(error)
    }
  })

  router.post('/refresh', requireTrustedOrigin, authLimiter, async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE]
      if (!rawToken) return res.status(401).json({ message: 'Không có phiên đăng nhập' })

      const hash = tokenHash(rawToken)
      const [rows] = await query(
        `SELECT refresh_tokens.id, refresh_tokens.user_id, refresh_tokens.expires_at,
                refresh_tokens.revoked_at, users.email, users.display_name,
                users.role, users.created_at
         FROM refresh_tokens
         INNER JOIN users ON users.id = refresh_tokens.user_id
         WHERE refresh_tokens.token_hash = ?`,
        [hash],
      )
      const session = rows[0]
      if (!session) {
        clearRefreshCookie(res)
        return res.status(401).json({ message: 'Phiên đăng nhập không hợp lệ' })
      }

      if (session.revoked_at) {
        await query(
          'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE user_id = ?',
          [session.user_id],
        )
        clearRefreshCookie(res)
        return res.status(401).json({ message: 'Phát hiện phiên đã bị thu hồi' })
      }

      if (new Date(session.expires_at) <= new Date()) {
        await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [session.id])
        clearRefreshCookie(res)
        return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn' })
      }

      const replacement = await createRefreshSession(session.user_id, req, res)
      await query(
        'UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by_hash = ? WHERE id = ?',
        [replacement.hash, session.id],
      )
      return res.json({
        data: {
          user: publicUser({
            id: session.user_id,
            email: session.email,
            display_name: session.display_name,
            role: session.role,
            created_at: session.created_at,
          }),
          accessToken: signAccessToken(session.user_id),
        },
      })
    } catch (error) {
      return next(error)
    }
  })

  router.post('/logout', requireTrustedOrigin, authLimiter, async (req, res, next) => {
    try {
      const rawToken = req.cookies?.[REFRESH_COOKIE]
      if (rawToken) {
        await query(
          'UPDATE refresh_tokens SET revoked_at = COALESCE(revoked_at, NOW()) WHERE token_hash = ?',
          [tokenHash(rawToken)],
        )
      }
      clearRefreshCookie(res)
      return res.status(204).end()
    } catch (error) {
      return next(error)
    }
  })

  router.get('/me', authenticateAccessToken, (req, res) => {
    res.json({ data: { user: req.user } })
  })

  return router
}

module.exports = {
  authenticateAccessToken,
  createAuthRouter,
  requireAdmin,
  verifyAccessToken,
}
