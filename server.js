'use strict'
const express   = require('express')
const helmet    = require('helmet')
const rateLimit = require('express-rate-limit')
const crypto    = require('crypto')
const path      = require('path')
const { generateHouseLayout, scoreLayout, scoreLayoutFull, optimizeLayout } = require('./index')

const app = express()
app.use(helmet({ contentSecurityPolicy: false }))
app.use(express.json({ limit: '100kb' }))
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})
const globalLimiter = rateLimit({ windowMs: 60000, max: 120 })
const layoutLimiter = rateLimit({ windowMs: 60000, max: 30,
  message: { error: 'Too many layout requests, please wait a minute.' } })
app.use(globalLimiter)

const JWT_SECRET = process.env.JWT_SECRET || 'layout-engine-dev-secret-CHANGE-IN-PROD'
const TOKEN_TTL  = 7 * 24 * 60 * 60 * 1000
const CACHE_TTL  = 60 * 60 * 1000

// ── FILE-BASED PERSISTENT STORAGE ───────────────────────────────────
const fs      = require('fs')
const DB_FILE = path.join(__dirname, 'db.json')

function loadDB() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw  = fs.readFileSync(DB_FILE, 'utf8')
      const json = JSON.parse(raw)
      return {
        users:       new Map(Object.entries(json.users   || {})),
        designs:     new Map(Object.entries(json.designs || {})),
        layoutCache: new Map()   // cache is always in-memory only
      }
    }
  } catch (e) {
    console.warn('⚠️  Could not load db.json, starting fresh:', e.message)
  }
  return { users: new Map(), designs: new Map(), layoutCache: new Map() }
}

function saveDB() {
  try {
    const json = {
      users:   Object.fromEntries(db.users),
      designs: Object.fromEntries(db.designs)
      // layoutCache intentionally excluded — it's ephemeral
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(json, null, 2), 'utf8')
  } catch (e) {
    console.error('❌  Failed to save db.json:', e.message)
  }
}

const db = loadDB()
console.log(`💾  DB loaded — ${db.users.size} users, ${db.designs.size} designs`)

// Auto-save every 60 seconds as a safety net
setInterval(saveDB, 60 * 1000)

// Sweep expired cache entries every 30 minutes so memory doesn't grow forever
setInterval(() => {
  const now = Date.now()
  for (const [key, hit] of db.layoutCache.entries()) {
    if (now - hit.ts > CACHE_TTL) db.layoutCache.delete(key)
  }
}, 30 * 60 * 1000)

const uid    = () => crypto.randomBytes(10).toString('hex')
const hashPw = (pw) => crypto.createHmac('sha256', JWT_SECRET).update(pw).digest('hex')
const makeToken = (userId) => {
  const payload = Buffer.from(`${userId}|${Date.now()}`).toString('base64url')
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex').slice(0, 20)
  return `${payload}.${sig}`
}
const verifyToken = (token) => {
  if (!token) return null
  const dot = token.lastIndexOf('.')
  if (dot < 0) return null
  const payload = token.slice(0, dot), sig = token.slice(dot + 1)
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex').slice(0, 20)
  if (sig !== expected) return null
  try {
    const [userId, ts] = Buffer.from(payload, 'base64url').toString().split('|')
    if (Date.now() - parseInt(ts) > TOKEN_TTL) return null
    return userId
  } catch { return null }
}
const cacheKey = (obj) => {
  // Sort keys so {front:true,back:false} and {back:false,front:true} produce the same key
  const stable = JSON.stringify(obj, Object.keys(obj).sort())
  return crypto.createHash('md5').update(stable).digest('hex')
}
const getCached = (key) => {
  const hit = db.layoutCache.get(key)
  if (!hit) return null
  if (Date.now() - hit.ts > CACHE_TTL) { db.layoutCache.delete(key); return null }
  return hit.result
}
const ok   = (res, data, code = 200) => res.status(code).json(data)
const fail = (res, code, msg)        => res.status(code).json({ error: msg })

const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || ''
  const token  = header.startsWith('Bearer ') ? header.slice(7) : null
  const userId = verifyToken(token)
  if (!userId || !db.users.has(userId)) return fail(res, 401, 'Unauthorized')
  req.userId = userId
  req.user   = db.users.get(userId)
  next()
}

// Seed demo account only if not already in db.json
;(() => {
  const id = 'demo-arjun-001'
  if (db.users.has(id)) return
  db.users.set(id, { id, name: 'Arjun Sharma', email: 'demo@layout.ai',
    passwordHash: hashPw('password'), plan: 'pro', createdAt: new Date().toISOString() })
  const samples = [
    { name: '30x40 Corner Plot',  tag: 'Duplex',  plot: { w: 30, h: 40 }, floors: 2, score: 112 },
    { name: '25x50 North-facing', tag: '3-floor', plot: { w: 25, h: 50 }, floors: 3, score: 118 },
    { name: '40x60 Bungalow',     tag: 'Single',  plot: { w: 40, h: 60 }, floors: 1, score: 105 },
    { name: '20x30 Studio',       tag: 'Compact', plot: { w: 20, h: 30 }, floors: 2, score:  92 },
    { name: '35x45 East-facing',  tag: 'Duplex',  plot: { w: 35, h: 45 }, floors: 2, score: 109 },
  ]
  samples.forEach(s => { const did = uid(); db.designs.set(did, { id: did, userId: id, layout: null, createdAt: new Date().toISOString(), ...s }) })
  saveDB()
  console.log('Seeded demo account')
})()

// AUTH
app.post('/api/auth/register', (req, res) => {
  const { name, email, password } = req.body || {}
  if (!name || !email || !password) return fail(res, 400, 'name, email and password are required')
  if (password.length < 6) return fail(res, 400, 'Password must be at least 6 characters')
  const normalEmail = email.trim().toLowerCase()
  if ([...db.users.values()].some(u => u.email === normalEmail))
    return fail(res, 409, 'Email already registered')
  const id = uid()
  const user = { id, name: name.trim(), email: normalEmail, passwordHash: hashPw(password), plan: 'free', createdAt: new Date().toISOString() }
  db.users.set(id, user)
  saveDB()
  return ok(res, { token: makeToken(id), user: { id, name: user.name, email: user.email, plan: user.plan } }, 201)
})

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {}
  if (!email || !password) return fail(res, 400, 'email and password are required')
  const user = [...db.users.values()].find(u => u.email === email.trim().toLowerCase())
  if (!user || user.passwordHash !== hashPw(password)) return fail(res, 401, 'Invalid email or password')
  return ok(res, { token: makeToken(user.id), user: { id: user.id, name: user.name, email: user.email, plan: user.plan } })
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  const { id, name, email, plan, createdAt } = req.user
  const myDesigns = [...db.designs.values()].filter(d => d.userId === id)
  return ok(res, {
    user: { id, name, email, plan, createdAt },
    stats: {
      savedDesigns:   myDesigns.length,
      bestScore:      myDesigns.reduce((m, d) => Math.max(m, d.score || 0), 0),
      avgScore:       myDesigns.length ? Math.round(myDesigns.reduce((s, d) => s + (d.score || 0), 0) / myDesigns.length) : 0,
    }
  })
})

// LAYOUT
function validateInput(body) {
  const { plotWidth, plotHeight, floors } = body || {}
  if (plotWidth === undefined || plotHeight === undefined) return 'plotWidth and plotHeight are required'
  if (typeof plotWidth  !== 'number') return 'plotWidth must be a number'
  if (typeof plotHeight !== 'number') return 'plotHeight must be a number'
  if (plotWidth  < 30 || plotWidth  > 100) return 'plotWidth must be 30–100 ft'
  if (plotHeight < 30 || plotHeight > 100) return 'plotHeight must be 30–100 ft'
  if (!Array.isArray(floors) || floors.length === 0) return 'floors must be a non-empty array'
  if (floors.length > 4) return 'Maximum 4 floors supported'
  for (const f of floors) {
    if (!f.name) return 'Each floor must have a name'
    if (!f.rooms || typeof f.rooms !== 'object') return `Floor "${f.name}" must have a rooms object`
  }
  return null
}

app.post('/api/layouts/generate', requireAuth, layoutLimiter, (req, res) => {
  const err = validateInput(req.body)
  if (err) return fail(res, 400, err)
  const { plotWidth, plotHeight, stairPosition, openSides, floors } = req.body
  const key = cacheKey({ plotWidth, plotHeight, stairPosition, openSides, floors })
  const cached = getCached(key)
  if (cached) return ok(res, { ...cached, cached: true })
  try {
    const layout = generateHouseLayout({ plotWidth, plotHeight, stairPosition, openSides, floors })
    const scoreResult = scoreLayoutFull(layout)
    const result = { layout, score: scoreResult.score, efficiency: scoreResult.efficiency }
    db.layoutCache.set(key, { result, ts: Date.now() })
    return ok(res, result)
  } catch (e) { return fail(res, 422, e.message) }
})

app.post('/api/layouts/optimise', requireAuth, layoutLimiter, (req, res) => {
  const err = validateInput(req.body)
  if (err) return fail(res, 400, err)
  const { plotWidth, plotHeight, stairPosition, openSides, floors } = req.body
  const key = cacheKey({ _op: 1, plotWidth, plotHeight, stairPosition, openSides, floors })
  const cached = getCached(key)
  if (cached) return ok(res, { ...cached, cached: true })
  try {
    const variants = optimizeLayout({ plotWidth, plotHeight, stairPosition, openSides, floors })
    const result   = { variants }
    db.layoutCache.set(key, { result, ts: Date.now() })
    return ok(res, result)
  } catch (e) { return fail(res, 422, e.message) }
})

// DESIGNS
app.get('/api/designs', requireAuth, (req, res) => {
  const { tag, q } = req.query
  let designs = [...db.designs.values()].filter(d => d.userId === req.userId)
  if (tag) designs = designs.filter(d => d.tag === tag)
  if (q) { const t = q.toLowerCase(); designs = designs.filter(d => d.name.toLowerCase().includes(t) || (d.tag || '').toLowerCase().includes(t)) }
  designs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  return ok(res, { designs, stats: { total: designs.length,
    bestScore: designs.length ? Math.max(...designs.map(d => d.score || 0)) : 0,
    avgScore: designs.length ? Math.round(designs.reduce((s, d) => s + (d.score || 0), 0) / designs.length) : 0 } })
})

app.post('/api/designs', requireAuth, (req, res) => {
  const { name, tag, plot, floors, score, layout } = req.body || {}
  if (!name) return fail(res, 400, 'name is required')
  const id = uid()
  const design = { id, userId: req.userId, name: name.trim(), tag: tag || 'Custom',
    plot: plot || {}, floors: typeof floors === 'number' ? floors : Array.isArray(floors) ? floors.length : 1,
    score: score || 0, layout: layout || null, createdAt: new Date().toISOString() }
  db.designs.set(id, design)
  saveDB()
  return ok(res, { design }, 201)
})

app.patch('/api/designs/:id', requireAuth, (req, res) => {
  const design = db.designs.get(req.params.id)
  if (!design) return fail(res, 404, 'Design not found')
  if (design.userId !== req.userId) return fail(res, 403, 'Forbidden')
  for (const f of ['name', 'tag', 'score', 'layout', 'plot', 'floors']) {
    if (req.body[f] !== undefined) design[f] = req.body[f]
  }
  design.updatedAt = new Date().toISOString()
  db.designs.set(design.id, design)
  saveDB()
  return ok(res, { design })
})

app.delete('/api/designs/:id', requireAuth, (req, res) => {
  const design = db.designs.get(req.params.id)
  if (!design) return fail(res, 404, 'Design not found')
  if (design.userId !== req.userId) return fail(res, 403, 'Forbidden')
  db.designs.delete(req.params.id)
  saveDB()
  return ok(res, { deleted: req.params.id })
})

app.get('/api/health', (_req, res) => ok(res, { status: 'ok', users: db.users.size, designs: db.designs.size, cached: db.layoutCache.size, uptime: Math.round(process.uptime()) + 's' }))

app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')))
app.use(express.static(path.join(__dirname, 'public')))
app.get('/{*path}', (_req, res) => {
  const idx = path.join(__dirname, 'public', 'index.html')
  res.sendFile(idx, err => { if (err) res.status(404).json({ error: 'Not found' }) })
})

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`\n🏗  Layout Engine API  →  http://localhost:${PORT}`)
  console.log(`   Demo: demo@layout.ai / password`)
  console.log(`   POST /api/auth/login|register  GET /api/auth/me`)
  console.log(`   POST /api/layouts/generate|optimise`)
  console.log(`   GET|POST|PATCH|DELETE /api/designs\n`)
})
module.exports = app