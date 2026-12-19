// Isolated preview for extracted static files. Never use this as an access-control boundary.
import {
  quote,
  registration,
  credentials,
  overlaps,
  conflict,
  paymentMethods,
  day,
} from './fleet.mjs'
const key = 'tripdesk:practice:3'
let challenge = null
const reject = (msg) => {
  throw Error(msg)
}
async function hash(password, salt) {
  const bytes = (s) => new TextEncoder().encode(s)
  const k = await crypto.subtle.importKey('raw', bytes(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: bytes(salt), iterations: 600000, hash: 'SHA-256' },
    k,
    256,
  )
  return Array.from(new Uint8Array(bits)).join('.')
}
function issue(profile, register) {
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000))
  challenge = {
    profile,
    register,
    code,
    id: crypto.randomUUID(),
    expires: Date.now() + 300000,
    tries: 0,
  }
  return { id: challenge.id, preview: code, email: 'preview inbox' }
}
async function operate(path, method, d) {
  const state = JSON.parse(localStorage.getItem(key) || '{"users":[],"trips":[]}')
  const save = () => localStorage.setItem(key, JSON.stringify(state))
  const me = state.users.find((u) => u.id === sessionStorage.getItem(key))
  const exists = (u) => state.users.some((v) => u.email === v.email || u.phone === v.phone)
  if (path === 'state')
    return {
      user: me ? { name: me.name, email: me.email, phone: me.phone } : null,
      occupied: state.trips.filter((t) => t.status === 'confirmed'),
      trips: state.trips.filter((t) => t.owner === me?.id),
    }
  if (path === 'logout') {
    sessionStorage.removeItem(key)
    return
  }
  if (path === 'auth') {
    const login = credentials(d)
    if (d.mode === 'register') {
      const user = registration(d)
      if (exists(user)) reject('Email or phone already registered. Sign in instead.')
      const id = crypto.randomUUID()
      return issue({ ...user, id, hash: await hash(d.password, id) }, true)
    }
    const u = state.users.find((x) => x.email === login || x.phone === login)
    if (!u || u.hash !== (await hash(d.password, u.id))) reject('Incorrect sign-in details.')
    return issue(u, false)
  }
  if (path === 'resend' || path === 'verify') {
    if (!challenge || d.id !== challenge.id || challenge.expires <= Date.now())
      reject('Code expired. Start again.')
    if (path === 'resend') return issue(challenge.profile, challenge.register)
    if (d.code !== challenge.code) {
      if (++challenge.tries >= 5) challenge = null
      reject('Incorrect verification code.')
    }
    const { register, profile } = challenge
    challenge = null
    if (register) {
      if (exists(profile)) reject('Already registered.')
      state.users.push(profile)
      save()
    }
    sessionStorage.setItem(key, profile.id)
    return
  }
  if (!me) reject('Sign in first.')
  if (method === 'DELETE') {
    const r = state.trips.find(
      (t) => t.owner === me.id && t.id === path.split('/')[1] && t.from >= day(),
    )
    if (!r) reject('Trip not found.')
    r.status = 'cancelled'
    save()
    return
  }
  const trip = quote(d)
  if (!paymentMethods.includes(d.method)) reject('Pick a payment method.')
  if (
    state.trips.some(
      (t) =>
        t.status === 'confirmed' && (conflict(t, trip) || (t.owner === me.id && overlaps(t, trip))),
    )
  )
    reject('You or this car already have a trip during those dates.')
  const id = crypto.randomUUID()
  const row = {
    ...trip,
    id,
    owner: me.id,
    status: 'confirmed',
    created: Date.now(),
    method: d.method,
    payment: d.method === paymentMethods[0] ? null : 'SIM-' + id.slice(0, 8),
  }
  state.trips.unshift(row)
  save()
  return row
}
export function offline(path, method, d) {
  const call = () => operate(path, method, d)
  return navigator.locks ? navigator.locks.request(key, call) : call()
}
