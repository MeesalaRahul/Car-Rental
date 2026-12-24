// Tripdesk's hosted demo uses the same fleet, quote rules and payment options as the Node app.
import { credentials, registration, day, quote, paymentMethods } from './fleet.mjs'

export async function tripdesk(ctx) {
  const { action, body, user, query, fail, json, login, hash, limit } = ctx
  async function challenge(profile) {
    await limit('otp:' + profile.email, 5)
    const id = crypto.randomUUID()
    const random = crypto.getRandomValues(new Uint32Array(1))[0]
    const code = String(100000 + (random % 900000))
    await query(
      'INSERT OR REPLACE INTO challenges(id,address,profile,code_hash,tries,expires) VALUES(?,?,?,?,0,?)',
      id,
      profile.email,
      JSON.stringify(profile),
      await hash(id + code),
      Date.now() + 300000,
    ).run()
    // Public practice reservation, no delivery provider and no claim of verified identity.
    return json({ id, preview: code })
  }
  if (action === 'POST auth') {
    const identifier = credentials(body)
    const registrationData = body.mode === 'register' ? registration(body) : null
    if (!registrationData && (body.mode !== 'login' || !identifier))
      fail(422, 'Enter your email or mobile number.')
    const profile = await ctx.authenticate(registrationData?.email ?? identifier, registrationData)
    return challenge(profile)
  }
  if (action === 'POST resend' || action === 'POST verify') {
    if (typeof body.id !== 'string') fail(410, 'Start a new sign-in.')
    await limit('code:' + body.id, 9)
    const now = Date.now()
    if (action === 'POST resend') {
      const previous = await query(
        'DELETE FROM challenges WHERE id=? AND expires>? AND tries<5 RETURNING profile',
        body.id,
        now,
      ).first()
      if (!previous) fail(410, 'Code expired. Start again.')
      return challenge(JSON.parse(previous.profile))
    }
    const code = typeof body.code === 'string' ? body.code : ''
    const claimed = await query(
      'DELETE FROM challenges WHERE id=? AND code_hash=? AND expires>? AND tries<5 RETURNING profile',
      body.id,
      await hash(body.id + code),
      now,
    ).first()
    if (!claimed) {
      const result = await query(
        'UPDATE challenges SET tries=tries+1 WHERE id=? AND expires>? AND tries<5 RETURNING tries',
        body.id,
        now,
      ).first()
      if (!result || result.tries >= 5) fail(410, 'Code expired or used. Start again.')
      fail(422, 'Incorrect code. Try again.')
    }
    const profile = JSON.parse(claimed.profile)
    if (profile.digest) await ctx.create(profile)
    return login(profile)
  }
  if (action === 'GET state') {
    const occupied = (
      await query(
        "SELECT car AS vehicle,depot,pickup AS 'from',dropoff AS 'to' FROM rentals WHERE status='confirmed' AND dropoff>?",
        day(),
      ).all()
    ).results
    const trips = user
      ? (
          await query(
            'SELECT id,status,info,created FROM rentals WHERE owner=? ORDER BY created DESC',
            user.id,
          ).all()
        ).results.map(({ info, ...booking }) => ({ ...JSON.parse(info), ...booking }))
      : []
    return json({ user, trips, occupied, emailMode: false, gateway: false })
  }
  if (!user) fail(401, 'Sign in to book a car.')
  if (action === 'POST bookings') {
    const trip = quote(body)
    const { method } = body
    if (!paymentMethods.includes(method)) fail(422, 'Choose a payment method.')
    const id = crypto.randomUUID()
    const created = Date.now()
    const info = {
      ...trip,
      method,
      payment: method === paymentMethods[0] ? null : 'SIM-' + id.slice(0, 8).toUpperCase(),
    }
    // Check both the vehicle and driver in the same write, including competing requests.
    const result = await query(
      'INSERT INTO rentals(id,owner,car,depot,pickup,dropoff,status,created,info) ' +
        "SELECT ?,?,?,?,?,?,'confirmed',?,? WHERE NOT EXISTS (SELECT 1 FROM rentals " +
        "WHERE (car=? OR owner=?) AND status='confirmed' AND pickup<? AND dropoff>?)",
      id,
      user.id,
      trip.vehicle,
      trip.depot,
      trip.from,
      trip.to,
      created,
      JSON.stringify(info),
      trip.vehicle,
      user.id,
      trip.to,
      trip.from,
    ).run()
    if (!result.meta.changes)
      fail(409, 'This vehicle or your account already has a trip during those dates.')
    return json({ id, created, ...info, status: 'confirmed' }, 201)
  }
  const removal = /^DELETE bookings\/([a-f0-9-]{36})$/.exec(action)
  if (removal) {
    const result = await query(
      "UPDATE rentals SET status='cancelled' WHERE id=? AND owner=? AND status='confirmed' AND pickup>=?",
      removal[1],
      user.id,
      day(),
    ).run()
    if (!result.meta.changes) fail(404, 'No upcoming reservation to cancel.')
    return json({ ok: true })
  }
  fail(404, 'Unknown request.')
}
