import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  CarFront,
  Users,
  MapPin,
  CalendarDays,
  ShieldCheck,
  UserRound,
  ArrowRight,
  Fuel,
  Settings2,
  TicketCheck,
  Mail,
  LockKeyhole,
} from 'lucide-react'
import {
  fleet,
  locations,
  depots,
  day,
  shift,
  conflict,
  overlaps,
  quote,
  paymentMethods,
} from './fleet.mjs'
import { Modal } from './modal.jsx'
import { online, request, money } from './request.mjs'
import { offline } from './offline.mjs'
import './base.css'
import './app.css'
const api = online ? request : offline
const vehicle = (id) => fleet.find((c) => c.id === id)
const date = (s) =>
  new Date(s + 'T12:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
const start = { depot: depots[0], from: shift(day(), 1), to: shift(day(), 4), extras: false }
function checkout(params) {
  return new Promise((resolve, reject) => {
    const launch = () =>
      new window.Razorpay({
        key: params.key,
        order_id: params.order,
        amount: params.amount,
        currency: 'INR',
        name: 'Tripdesk • Test',
        handler: resolve,
        modal: {
          ondismiss: () =>
            reject(Error('Checkout closed. Cancel the hold in My trips or wait ten minutes.')),
        },
      }).open()
    if (window.Razorpay) return launch()
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.onload = launch
    s.onerror = () => reject(Error('Cannot open checkout. Your hold expires in ten minutes.'))
    document.head.append(s)
  })
}
function Auth({ state, onDone, back }) {
  const [mode, setMode] = useState('login'),
    [challenge, setChallenge] = useState(null),
    [busy, lock] = useState(false),
    [error, warn] = useState('')
  const reg = mode === 'register'
  function change(m) {
    setMode(m)
    warn('')
    setChallenge(null)
  }
  async function go(path, d) {
    lock(true)
    warn('')
    try {
      const r = await api(path, 'POST', d)
      if (path === 'verify') await onDone()
      else setChallenge(r)
    } catch (e) {
      warn(e.message)
    } finally {
      lock(false)
    }
  }
  function submit(e) {
    e.preventDefault()
    const d = Object.fromEntries(new FormData(e.currentTarget))
    if (challenge) return go('verify', { id: challenge.id, code: d.code.trim() })
    go('auth', { ...d, mode })
  }
  return (
    <section className="wrap signin">
      <aside>
        <div className="tag">TRIPDESK / SELF-DRIVE</div>
        <h1>Your drive starts here.</h1>
        <p>Save trips, check availability and keep your booking receipts together.</p>
      </aside>
      <form className="panel form" onSubmit={submit} key={challenge?.id || mode}>
        <div className="row">
          <h2>
            {challenge
              ? challenge.preview
                ? 'Enter your demo code'
                : 'Verify your email'
              : reg
                ? 'Create account'
                : 'Welcome back'}
          </h2>
          {challenge ? <Mail /> : <LockKeyhole />}
        </div>
        {challenge ? (
          <>
            <p>
              {challenge.preview
                ? 'Practice booking · No email sent'
                : 'A code was sent to ' + challenge.email}
              . Valid for five minutes.
            </p>
            {challenge.preview && (
              <div className="otp">
                Demo OTP <b>{challenge.preview}</b>
              </div>
            )}
            <label>
              Six-digit OTP
              <input
                required
                autoFocus
                inputMode="numeric"
                name="code"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
              />
            </label>
            <button disabled={busy} className="primary">
              Verify and continue
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() => go('resend', { id: challenge.id })}
            >
              Resend OTP
            </button>
            <button type="button" className="ghost" onClick={() => change(mode)}>
              Start again
            </button>
          </>
        ) : (
          <>
            {!state.emailMode && (
              <small>
                Practice account · Use fictional details and a new test password. Your OTP will
                appear here.
              </small>
            )}
            {reg ? (
              <>
                <label>
                  Full name
                  <input name="name" minLength={2} maxLength={60} required autoComplete="name" />
                </label>
                <label>
                  Email address
                  <input type="email" required name="email" autoComplete="email" />
                </label>
                <label>
                  Mobile number (+91)
                  <input
                    name="phone"
                    type="tel"
                    placeholder="10-digit Indian number"
                    required
                    autoComplete="tel"
                  />
                </label>
              </>
            ) : (
              <label>
                Email or mobile number
                <input name="login" autoComplete="username" required />
              </label>
            )}
            <label>
              Password
              <input
                name="password"
                type="password"
                autoComplete={reg ? 'new-password' : 'current-password'}
                placeholder="At least 10 characters"
                minLength={10}
                maxLength={128}
                required
              />
            </label>
            <button disabled={busy} className="primary">
              {busy ? 'Please wait…' : reg ? 'Create account & get OTP' : 'Sign in with OTP'}{' '}
              <ArrowRight size={17} />
            </button>
            <button
              className="ghost"
              type="button"
              disabled={busy}
              onClick={() => change(reg ? 'login' : 'register')}
            >
              {reg ? 'Already registered? Sign in' : 'New here? Create account'}
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="button" onClick={back} className="ghost">
          Back to cars
        </button>
      </form>
    </section>
  )
}
function App() {
  const [data, store] = useState({ user: null, occupied: [], trips: [] }),
    [view, page] = useState('cars'),
    [trip, set] = useState(start),
    [drive, filter] = useState('All'),
    [error, warn] = useState(''),
    [busy, lock] = useState(true),
    [selected, show] = useState(null),
    [method, pay] = useState(paymentMethods[0]),
    [message, notify] = useState('')
  const { user, trips, occupied } = data
  const load = async () => store(await api('state'))
  useEffect(() => {
    const refresh = () =>
      load()
        .catch((e) => warn(e.message))
        .finally(() => lock(false))
    refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  function move(v) {
    warn('')
    notify('')
    page(v)
    show(null)
    window.scrollTo(0, 0)
  }
  function update(k, v) {
    set({ ...trip, [k]: v })
    warn('')
  }
  const cars = fleet.filter((c) => c.depot === trip.depot && (drive === 'All' || c.drive === drive))
  let invalid = ''
  try {
    quote({ ...trip, vehicle: cars[0]?.id })
  } catch (e) {
    invalid = e.message
  }
  const active = trips.filter((r) => r.status !== 'cancelled' && r.to > day())
  const overlap = active.some((t) => overlaps(t, trip))
  const r = selected?.id
    ? selected
    : selected && !invalid
      ? quote({ ...trip, vehicle: selected.vehicle })
      : null
  const receipt = r?.id && selected.detail
  const alert = error && (
    <p className="error" role="alert">
      {error}
    </p>
  )
  const methods = data.gateway ? [paymentMethods[0], 'Razorpay test'] : paymentMethods
  async function act(action) {
    lock(true)
    warn('')
    try {
      await action()
      await load()
    } catch (e) {
      warn(e.message)
      await load().catch(() => {})
    } finally {
      lock(false)
    }
  }
  async function confirm() {
    await act(async () => {
      if (r.id) {
        await api('bookings/' + r.id, 'DELETE', {})
        move('mine')
        notify('Reservation cancelled. The dates are available again.')
        return
      }
      const result = await api('bookings', 'POST', { ...r, method })
      if (result.checkout) {
        move('mine')
        await load()
        const proof = await checkout(result.checkout)
        await api('bookings/' + result.id + '/verify', 'POST', proof)
      }
      move('mine')
      notify(
        'Reservation confirmed · ' +
          result.id.slice(0, 8).toUpperCase() +
          ' · ' +
          (method === paymentMethods[0]
            ? 'Payment due at pickup.'
            : 'Test payment successful. No money moved.'),
      )
    })
  }
  function review(c) {
    set({ ...trip, extras: false })
    pay(paymentMethods[0])
    show({ vehicle: c.id })
    warn('')
    if (!user) {
      page('login')
      window.scrollTo(0, 0)
    }
  }
  function close() {
    if (!busy) {
      show(null)
      warn('')
    }
  }
  return (
    <>
      <header>
        <div className="wrap">
          <div className="brand">
            <CarFront size={30} />
            Tripdesk
          </div>
          <nav className="actions">
            <button className="ghost" onClick={() => move('cars')}>
              Find a car
            </button>
            {user ? (
              <>
                <button className="ghost" onClick={() => move('mine')}>
                  My trips ({active.length})
                </button>
                <button className="primary" onClick={() => move('profile')}>
                  <UserRound size={17} />
                  {user.name.split(' ')[0]}
                </button>
              </>
            ) : (
              <button className="primary" onClick={() => move('login')}>
                Sign in / Register
              </button>
            )}
          </nav>
        </div>
      </header>
      <main>
        {view === 'login' ? (
          <Auth
            state={data}
            back={() => move('cars')}
            onDone={async () => {
              await load()
              page('cars')
              warn('')
            }}
          />
        ) : view === 'profile' && user ? (
          <section className="wrap">
            <div className="title">
              <h1>My account</h1>
            </div>
            <div className="panel form account">
              <h2>{user.name}</h2>
              <span>
                {user.email} · {data.emailMode ? 'Email verified' : 'Demo verification'}
              </span>
              <span>+91 {user.phone} · Mobile unverified</span>
              <button onClick={() => move('mine')}>View booking history</button>
              <button
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await api('logout', 'POST', {})
                    store({ user: null, trips: [], occupied: [] })
                    move('cars')
                  })
                }
              >
                Sign out
              </button>
            </div>
          </section>
        ) : view === 'mine' && user ? (
          <section className="wrap">
            <div className="title">
              <h1>My trips</h1>
              <button onClick={() => move('cars')}>Browse cars</button>
            </div>
            {message && (
              <div role="status" className="notice">
                <TicketCheck size={18} /> {message}
              </div>
            )}
            {!trips.length && (
              <div className="panel empty">No trips yet. Choose a car to get started.</div>
            )}
            {trips.map((t) => (
              <article key={t.id} className="panel row trip">
                <img src={vehicle(t.vehicle).image} alt="" />
                <div>
                  <small>
                    {t.id.slice(0, 8).toUpperCase()} ·{' '}
                    {t.status === 'confirmed' && t.to <= day() ? 'completed' : t.status}
                  </small>
                  <h2>{vehicle(t.vehicle).name}</h2>
                  <p>
                    <MapPin size={16} /> {t.depot} · {locations[t.depot][0]}
                  </p>
                  <p>
                    <CalendarDays size={16} /> {date(t.from)} – {date(t.to)}
                  </p>
                </div>
                <div>
                  <b>{money(t.total)}</b>
                  <small>{t.method}</small>
                </div>
                <div className="actions">
                  <button onClick={() => show({ ...t, detail: true })}>View details</button>
                  {t.status !== 'cancelled' && t.from >= day() && (
                    <button onClick={() => show(t)}>Cancel trip</button>
                  )}
                </div>
              </article>
            ))}
          </section>
        ) : (
          <>
            <section className="hero">
              <div className="wrap">
                <div className="tag">SELF-DRIVE / 7 CITIES</div>
                <h1>Plan your next drive.</h1>
                <p>Return to your pickup point. Save 10% on rentals of seven days or more.</p>
              </div>
            </section>
            <section className="wrap">
              <div className="panel inputs">
                <label>
                  Pickup city
                  <select value={trip.depot} onChange={(e) => update('depot', e.target.value)}>
                    {depots.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Pickup date
                  <input
                    type="date"
                    value={trip.from}
                    min={day()}
                    max={shift(day(), 365)}
                    onChange={(e) => update('from', e.target.value)}
                  />
                </label>
                <label>
                  Return date
                  <input
                    type="date"
                    value={trip.to}
                    min={trip.from ? shift(trip.from, 1) : day()}
                    onChange={(e) => update('to', e.target.value)}
                  />
                </label>
                <label>
                  Transmission
                  <select value={drive} onChange={(e) => filter(e.target.value)}>
                    <option>All</option>
                    <option>Manual</option>
                    <option>Automatic</option>
                  </select>
                </label>
              </div>
              <div className="row space">
                <div>
                  <h2>Cars in {trip.depot}</h2>
                  <small>
                    <MapPin size={16} /> {locations[trip.depot][0]}
                  </small>
                </div>
                <small>Test fleet · Illustrative images · INR</small>
              </div>
              {invalid ? (
                <p className="error">{invalid}</p>
              ) : (
                <>
                  {overlap && (
                    <p className="notice">
                      You already have a trip during these dates. Change your dates or cancel it in
                      My trips.
                    </p>
                  )}
                  <div className="grid">
                    {cars.map((c) => {
                      const price = quote({ ...trip, vehicle: c.id, extras: false }),
                        taken = occupied.some((o) => conflict(price, o))
                      return (
                        <article className="panel" key={c.id}>
                          <img src={c.image} alt="" />
                          <h2>{c.name}</h2>
                          <div className="spec">
                            <span>
                              <Users />
                              {c.seats} seats
                            </span>
                            <span>
                              <Settings2 />
                              {c.drive}
                            </span>
                            <span>
                              <Fuel />
                              {c.fuel}
                            </span>
                          </div>
                          <div className="row">
                            <span>
                              <b>{money(c.rate)}</b> / day
                            </span>
                            <small>
                              {price.days} {price.days === 1 ? 'day' : 'days'}
                            </small>
                          </div>
                          <button
                            disabled={busy || taken || overlap}
                            className="primary"
                            onClick={() => review(c)}
                          >
                            {taken
                              ? 'Already reserved'
                              : overlap
                                ? 'Dates overlap'
                                : (user ? 'Review trip' : 'Sign in to book') +
                                  ' · ' +
                                  money(price.total)}
                          </button>
                        </article>
                      )
                    })}
                  </div>
                </>
              )}
            </section>
          </>
        )}
        {!r && <div className="wrap">{alert}</div>}
      </main>
      <footer className="wrap">
        <ShieldCheck size={17} />{' '}
        {online
          ? 'Practice reservations saved to your account · No real charges'
          : 'Offline practice · Use fictional details only. Data stays in this browser.'}{' '}
        · No real charges or vehicles. <a href="BOOKCARS-LICENSE.txt">BookCars credits</a>
      </footer>
      {r && view !== 'login' && user && (
        <Modal
          title={receipt ? 'Booking details' : r.id ? 'Cancel this trip?' : 'Review & pay'}
          close={close}
        >
          <div className="form">
            <div>
              <h3>
                {vehicle(r.vehicle).name} · {r.depot}
              </h3>
              <small>{locations[r.depot][0]}</small>
              <p>
                {date(r.from)} – {date(r.to)}
              </p>
            </div>
            <div className="row">
              <span>Rental × {r.days}</span>
              <b>{money(r.base)}</b>
            </div>
            {!!r.discount && (
              <div className="row">
                <span>Weekly saving</span>
                <b>− {money(r.discount)}</b>
              </div>
            )}
            {!r.id && (
              <label className="actions">
                <input
                  type="checkbox"
                  checked={trip.extras}
                  onChange={(e) => update('extras', e.target.checked)}
                />
                Add cover for ₹250 per day
              </label>
            )}
            {!!r.cover && (
              <div className="row">
                <span>Cover</span>
                <b>{money(r.cover)}</b>
              </div>
            )}
            <div className="row total">
              <b>Total</b>
              <b>{money(r.total)}</b>
            </div>
            {r.id ? (
              <div className="summary">
                {r.status} · {r.method}
                <br />
                {r.payment
                  ? 'Test receipt ' + r.payment
                  : r.status === 'pending'
                    ? 'Awaiting test payment · 10 minute hold'
                    : r.status === 'cancelled'
                      ? 'Cancelled'
                      : 'Due at pickup'}
              </div>
            ) : (
              <fieldset>
                <legend>Payment method</legend>
                {methods.map((m) => (
                  <label className="choice" key={m}>
                    <input
                      type="radio"
                      name="method"
                      checked={method === m}
                      onChange={() => pay(m)}
                    />
                    {m}
                    {m !== paymentMethods[0] && !data.gateway ? ' · simulation' : ''}
                  </label>
                ))}
              </fieldset>
            )}
            <small>
              Practice only. No money will be charged. Never enter real payment details.
            </small>
            {alert}
            <div className="actions">
              <button onClick={close}>{receipt ? 'Done' : 'Back'}</button>
              {!receipt && (
                <button disabled={busy} className="primary" onClick={confirm}>
                  {busy
                    ? 'Please wait…'
                    : r.id
                      ? 'Confirm cancellation'
                      : method === paymentMethods[0]
                        ? 'Confirm booking'
                        : data.gateway
                          ? 'Open test checkout'
                          : 'Simulate ' + method + ' payment'}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
