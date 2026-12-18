import test from 'node:test'
import assert from 'node:assert/strict'
import { fleet, depots, quote, conflict, day, shift } from './fleet.mjs'
import { createHmac } from 'node:crypto'
const from = shift(day(), 1),
  to = shift(from, 7)
const trip = {
  from,
  to,
  vehicle: fleet[0].id,
  depot: 'Hyderabad',
  extras: true,
  method: 'UPI',
  total: 1,
}
test('unique per-city cars, pricing, invalid dates, locations and adjacent days', () => {
  assert.equal(new Set(fleet.map((f) => f.id)).size, fleet.length)
  assert.equal(depots.length, 7)
  assert.equal(quote(trip).total, 1490 * 7 * 0.9 + 7 * 250)
  for (const values of [
    { depot: 'Bengaluru' },
    { from: '2028-02-30' },
    { to: from },
    { to: shift(from, 31) },
  ])
    assert.throws(() => quote({ ...trip, ...values }))
  assert(!conflict(trip, { ...trip, from: to, to: shift(to, 1) }))
})
process.env.DB_PATH = ':memory:'
process.env.TRIP_TEST = '1'
process.env.HOST = '127.0.0.1'
process.env.NODE_ENV = 'test'
for (const key of ['OTP_FROM', 'RESEND_API_KEY', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'])
  delete process.env[key]
const { http, db, challenges } = await import('./server.mjs')
const server = http.listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
const base = 'http://127.0.0.1:' + server.address().port + '/'
test.after(() => {
  server.close()
  db.close()
})
async function api(route, data, cookie = '', method = data ? 'POST' : 'GET') {
  const r = await fetch(base + 'api/' + route, {
    method,
    headers: { 'content-type': 'application/json', cookie },
    body: data ? JSON.stringify(data) : undefined,
  })
  return {
    status: r.status,
    value: await r.json(),
    cookie: r.headers.get('set-cookie')?.split(';')[0],
  }
}
const person = (i) => ({
  mode: 'register',
  name: 'Tester ' + i,
  email: 'user' + i + '@example.test',
  phone: '900000000' + i,
  password: 'test-booking-' + i,
})
async function verify(data) {
  const { value } = await api('auth', data)
  assert(value.preview)
  const answer = await api('verify', { id: value.id, code: value.preview })
  assert.equal(answer.status, 200)
  return answer.cookie
}
let a, b
test('registration, invalid and replayed OTP, resend, expiration, duplicate phone and email', async () => {
  const home = await fetch(base)
  assert.match(await home.text(), /data-mode="server"/)
  assert.equal((await api('bookings', trip)).status, 401)
  assert.equal((await api('auth', { ...person(1), phone: '1234' })).status, 422)
  const old = (await api('auth', person(1))).value
  assert.equal((await api('verify', { id: old.id, code: '000000' })).status, 422)
  const fresh = (await api('resend', { id: old.id })).value
  assert.equal((await api('verify', { id: old.id, code: old.preview })).status, 410)
  const proof = { id: fresh.id, code: fresh.preview }
  a = (await api('verify', proof)).cookie
  assert(a)
  assert.equal((await api('verify', proof)).status, 410)
  for (const key of ['phone', 'email'])
    assert.equal((await api('auth', { ...person(2), [key]: person(1)[key] })).status, 409)
  const expired = (await api('auth', person(2))).value
  challenges.get(expired.id).expires = Date.now() - 1
  assert.equal((await api('verify', { id: expired.id, code: expired.preview })).status, 410)
  b = await verify(person(2))
})
test('double submissions, double reservations, privacy, ownership and cancellation history', async () => {
  assert.equal((await api('bookings', { ...trip, method: 'Invalid' }, a)).status, 422)
  const result = await Promise.all([api('bookings', trip, a), api('bookings', trip, a)])
  assert.deepEqual(result.map((x) => x.status).sort(), [201, 409])
  const row = result.find((x) => x.status === 201).value
  assert.equal(row.total, quote(trip).total)
  assert.match(row.payment, /^SIM-/)
  assert.equal((await api('bookings', trip, b)).status, 409)
  assert.equal(
    (await api('bookings', { ...trip, depot: fleet[4].depot, vehicle: fleet[4].id }, a)).status,
    409,
  )
  assert.equal((await api('state', null, b)).value.trips.length, 0)
  assert.equal((await api('state', null, b)).value.occupied[0].id, undefined)
  const path = 'bookings/' + row.id
  assert.equal((await api(path, {}, b, 'DELETE')).status, 404)
  assert.equal((await api(path, {}, a, 'DELETE')).status, 200)
  assert.equal((await api('state', null, a)).value.trips[0].status, 'cancelled')
  assert.equal((await api('bookings', { ...trip, method: 'Pay at pickup' }, b)).status, 201)
  assert.equal(
    (await api('bookings', { ...trip, from: to, to: shift(to, 2), method: 'Card' }, b)).status,
    201,
  )
})
test('logout, email and phone sign-in preserve saved trips', async () => {
  await api('logout', {}, b)
  assert.equal((await api('state', null, b)).value.user, null)
  assert.equal(
    (
      await api('auth', {
        mode: 'login',
        login: person(2).phone,
        password: 'not-the-right-password',
      })
    ).status,
    401,
  )
  for (const login of [person(2).email, '+91' + person(2).phone]) {
    const cookie = await verify({ mode: 'login', login, password: person(2).password })
    const { user, trips } = (await api('state', null, cookie)).value
    assert.equal(trips.length, 2)
    assert.equal(user.digest, undefined)
  }
})
test('test processor checks signatures, amount and capture using a local stub', async () => {
  process.env.RAZORPAY_KEY_ID = 'rzp_test_example'
  process.env.RAZORPAY_KEY_SECRET = 'local-fixture'
  const svc = await import('./services.mjs?test')
  const original = global.fetch
  try {
    const payment = {
      id: 'pay_1',
      order_id: 'order_1',
      amount: 10000,
      status: 'captured',
      captured: true,
      currency: 'INR',
    }
    const proof = {
      razorpay_order_id: 'order_1',
      razorpay_payment_id: 'pay_1',
      razorpay_signature: createHmac('sha256', 'local-fixture')
        .update('order_1|pay_1')
        .digest('hex'),
    }
    const record = { order_id: 'order_1', total: 100 }
    global.fetch = async () => ({ ok: true, json: async () => payment })
    assert.equal(await svc.verifyPayment(record, proof), 'pay_1')
    await assert.rejects(
      svc.verifyPayment(record, { ...proof, razorpay_signature: '0'.repeat(64) }),
    )
    payment.amount = 1
    await assert.rejects(svc.verifyPayment(record, proof))
    payment.amount = 10000
    payment.captured = false
    await assert.rejects(svc.verifyPayment(record, proof))
  } finally {
    global.fetch = original
  }
})
