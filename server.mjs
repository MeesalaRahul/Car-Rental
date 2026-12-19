import { DatabaseSync } from 'node:sqlite'
import {
  randomUUID,
  randomBytes,
  randomInt,
  scrypt,
  createHash,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import { http, fail, finish, start } from './api.mjs'
import { credentials, registration, quote, day, paymentMethods } from './fleet.mjs'
import { emailMode, gateway, sendCode, order, verifyPayment } from './services.mjs'
const db = new DatabaseSync(process.env.DB_PATH || 'tripdesk.sqlite')
db.exec(`
PRAGMA busy_timeout=4000;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,phone TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,digest BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user TEXT REFERENCES accounts(id),expires INTEGER);
CREATE TABLE IF NOT EXISTS rentals(id TEXT PRIMARY KEY,user TEXT REFERENCES accounts(id),car TEXT,depot TEXT,pickup TEXT,dropoff TEXT,status TEXT,total INTEGER,info TEXT,method TEXT,created INTEGER,expires INTEGER,order_id TEXT UNIQUE,payment TEXT UNIQUE);
CREATE INDEX IF NOT EXISTS rental_availability ON rentals(car,pickup,dropoff);
CREATE INDEX IF NOT EXISTS rental_ownership ON rentals(user,pickup,dropoff);
`)
const digest = (s) => createHash('sha256').update(s).digest('hex')
const derive = promisify(scrypt)
const challenges = new Map(),
  rates = new Map()
const token = (req) =>
  digest((req.get('cookie') || '').match(/(?:^|; *)td_session=([0-9a-f]{64})/)?.[1] || '')
const session = (req) =>
  db
    .prepare(
      'SELECT id,name,email,phone FROM sessions JOIN accounts ON accounts.id=sessions.user WHERE token=? AND expires>?',
    )
    .get(token(req), Date.now())
const requireUser = (req) => session(req) || fail(401, 'Sign in and verify your email first.')
function rate(key, limit) {
  const now = Date.now()
  for (const [k, v] of rates) if (v.until <= now) rates.delete(k)
  const count = rates.get(key) || { n: 0, until: now + 60000 }
  if (++count.n > limit) fail(429, 'Too many attempts. Wait one minute.')
  rates.set(key, count)
}
function cleanup() {
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
  db.prepare("UPDATE rentals SET status='expired' WHERE status='pending' AND expires<=?").run(
    Date.now(),
  )
  for (const [key, item] of challenges) if (item.expires <= Date.now()) challenges.delete(key)
}
http.use('/api', (req, res, next) => {
  cleanup()
  next()
})
async function issue(user, register) {
  rate('email:' + user.email, 5)
  const id = randomUUID(),
    code = String(randomInt(100000, 1000000))
  const result = await sendCode(user.email, code)
  for (const [k, item] of challenges) if (item.user.email === user.email) challenges.delete(k)
  challenges.set(id, {
    user,
    register,
    hash: digest(id + code),
    expires: Date.now() + 300000,
    tries: 0,
  })
  return { id, ...result, email: user.email.slice(0, 2) + '…@' + user.email.split('@')[1] }
}
http.post('/api/auth', async (req, res) => {
  rate(req.ip, 18)
  const data = req.body || {},
    login = credentials(data)
  if (data.mode === 'register') {
    const user = registration(data)
    if (db.prepare('SELECT id FROM accounts WHERE email=? OR phone=?').get(user.email, user.phone))
      fail(409, 'Email or phone already in use. Sign in instead.')
    const salt = randomBytes(16).toString('hex'),
      hash = await derive(data.password, salt, 64, { N: 32768, maxmem: 67108864 })
    return res.json(await issue({ ...user, id: randomUUID(), salt, digest: hash }, true))
  }
  if (data.mode !== 'login' || !login) fail(422, 'Choose sign in or registration.')
  const row = db.prepare('SELECT * FROM accounts WHERE email=? OR phone=?').get(login, login)
  const hash = await derive(data.password, row?.salt || randomBytes(16).toString('hex'), 64, {
    N: 32768,
    maxmem: 67108864,
  })
  if (!row || !timingSafeEqual(row.digest, hash)) fail(401, 'Incorrect sign-in details.')
  res.json(await issue({ id: row.id, email: row.email }, false))
})
http.post('/api/resend', async (req, res) => {
  rate(req.ip, 10)
  const item = challenges.get(req.body?.id)
  if (!item) fail(410, 'Code expired. Start again.')
  challenges.delete(req.body.id)
  res.json(await issue(item.user, item.register))
})
http.post('/api/verify', (req, res) => {
  rate('verify:' + req.ip, 30)
  const { id, code } = req.body || {},
    item = challenges.get(id)
  if (!item) fail(410, 'Code expired. Start again.')
  if (typeof code !== 'string' || item.hash !== digest(id + code)) {
    if (++item.tries >= 5) challenges.delete(id)
    fail(
      422,
      item.tries >= 5 ? 'Too many incorrect codes. Start again.' : 'Incorrect code. Try again.',
    )
  }
  challenges.delete(id)
  const u = item.user
  if (
    item.register &&
    !db
      .prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?,?,?,?)')
      .run(u.id, u.name, u.email, u.phone, u.salt, u.digest).changes
  )
    fail(409, 'Account already exists. Sign in instead.')
  const key = randomBytes(32).toString('hex'),
    maxAge = 86400000 * 7
  db.prepare('DELETE FROM sessions WHERE token=?').run(token(req))
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(key), u.id, Date.now() + maxAge)
  res
    .cookie('td_session', key, {
      httpOnly: true,
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      maxAge,
      path: '/',
    })
    .json({ ok: true })
})
http.post('/api/logout', (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token=?').run(token(req))
  res.clearCookie('td_session').json({ ok: true })
})
const receipt = (r) => ({
  ...JSON.parse(r.info),
  id: r.id,
  method: r.method,
  status: r.status,
  created: r.created,
  payment: r.payment,
})
http.get('/api/state', (req, res) => {
  const user = session(req) || null
  const rows = db
    .prepare(
      "SELECT * FROM rentals WHERE user=? OR (status IN ('confirmed','pending') AND dropoff>?) ORDER BY created DESC",
    )
    .all(user?.id || '', day())
  const trips = rows.filter((r) => r.user === user?.id && r.status !== 'expired').map(receipt)
  const occupied = rows
    .filter((r) => ['confirmed', 'pending'].includes(r.status))
    .map((r) => ({ vehicle: r.car, depot: r.depot, from: r.pickup, to: r.dropoff }))
  res.json({ user, trips, occupied, emailMode, gateway })
})
http.post('/api/bookings', async (req, res) => {
  const user = requireUser(req)
  const r = quote(req.body || {}),
    method = req.body.method
  const useGateway = gateway && method === 'Razorpay test'
  if (
    !useGateway &&
    (!paymentMethods.includes(method) || (gateway && method !== paymentMethods[0]))
  )
    fail(422, 'Choose a payment method.')
  const id = randomUUID(),
    now = Date.now()
  // A single write checks the inventory AND the driver's calendar, including unpaid holds.
  const inserted = db
    .prepare(
      `INSERT INTO rentals(id,user,car,depot,pickup,dropoff,status,total,info,method,created,expires,payment)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS
 (SELECT 1 FROM rentals WHERE (user=? OR car=?) AND status IN ('confirmed','pending') AND pickup<? AND dropoff>?)`,
    )
    .run(
      id,
      user.id,
      r.vehicle,
      r.depot,
      r.from,
      r.to,
      useGateway ? 'pending' : 'confirmed',
      r.total,
      JSON.stringify(r),
      method,
      now,
      now + 600000,
      !useGateway && method !== paymentMethods[0] ? 'SIM-' + id.slice(0, 8).toUpperCase() : null,
      user.id,
      r.vehicle,
      r.to,
      r.from,
    )
  if (!inserted.changes)
    fail(409, 'This vehicle or your account already has a trip during those dates.')
  if (useGateway) {
    try {
      const params = await order(id, r.total)
      db.prepare('UPDATE rentals SET order_id=? WHERE id=?').run(params.order, id)
      return res.status(201).json({ id, checkout: params })
    } catch (e) {
      db.prepare("UPDATE rentals SET status='expired' WHERE id=?").run(id)
      throw e
    }
  }
  res.status(201).json(receipt(db.prepare('SELECT * FROM rentals WHERE id=?').get(id)))
})
http.post('/api/bookings/:id/verify', async (req, res) => {
  const user = requireUser(req)
  const row = db
    .prepare("SELECT * FROM rentals WHERE user=? AND id=? AND status='pending'")
    .get(user.id, req.params.id)
  if (!row) fail(404, 'No pending booking.')
  const pid = await verifyPayment(row, req.body || {})
  if (
    !db
      .prepare(
        "UPDATE rentals SET status='confirmed',payment=? WHERE id=? AND status='pending' AND expires>?",
      )
      .run(pid, row.id, Date.now()).changes
  )
    fail(409, 'Your hold expired. Choose dates again.')
  res.json({ ok: true })
})
http.delete('/api/bookings/:id', (req, res) => {
  const user = requireUser(req)
  if (
    !db
      .prepare(
        "UPDATE rentals SET status='cancelled' WHERE id=? AND user=? AND status IN ('confirmed','pending') AND pickup>=?",
      )
      .run(req.params.id, user.id, day()).changes
  )
    fail(404, 'No upcoming reservation to cancel.')
  res.json({ ok: true })
})
finish()
export { http, db, challenges }
if (!process.env.TRIP_TEST) start(8091)
