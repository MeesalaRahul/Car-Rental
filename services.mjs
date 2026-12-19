import { createHmac, timingSafeEqual } from 'node:crypto'
import { fail } from './api.mjs'
const { RESEND_API_KEY, OTP_FROM, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = process.env
export const emailMode = Boolean(RESEND_API_KEY && OTP_FROM)
export const gateway = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET)
if (Boolean(RESEND_API_KEY) !== Boolean(OTP_FROM)) throw Error('Set both email settings together.')
if (
  Boolean(RAZORPAY_KEY_ID) !== Boolean(RAZORPAY_KEY_SECRET) ||
  (gateway && !RAZORPAY_KEY_ID.startsWith('rzp_test_'))
)
  throw Error('Only paired Razorpay test credentials are allowed.')
if (
  !emailMode &&
  (process.env.NODE_ENV === 'production' ||
    !['localhost', '127.0.0.1', '::1'].includes(process.env.HOST || '127.0.0.1'))
)
  throw Error('Local OTP preview requires a development loopback host.')
export async function sendCode(email, code) {
  if (!emailMode) return { preview: code }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + RESEND_API_KEY },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      from: OTP_FROM,
      to: [email],
      subject: 'Your Tripdesk verification code',
      text: 'Use ' + code + ' within five minutes to access Tripdesk. Never share your code.',
    }),
  })
  if (!response.ok) fail(502, 'Email delivery failed.')
  return {}
}
async function razor(path, data) {
  const r = await fetch('https://api.razorpay.com/v1/' + path, {
    method: data ? 'POST' : 'GET',
    headers: {
      Authorization:
        'Basic ' + Buffer.from(RAZORPAY_KEY_ID + ':' + RAZORPAY_KEY_SECRET).toString('base64'),
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(9000),
    body: data ? JSON.stringify(data) : undefined,
  })
  if (!r.ok) fail(502, 'Test gateway unavailable.')
  return r.json()
}
export async function order(id, total) {
  const data = await razor('orders', { amount: total * 100, currency: 'INR', receipt: id })
  if (!/^order_\w+$/.test(data.id) || data.amount !== total * 100 || data.currency !== 'INR')
    fail(502, 'Unexpected test order.')
  return { key: RAZORPAY_KEY_ID, order: data.id, amount: data.amount }
}
export async function verifyPayment(record, input) {
  const pid = input.razorpay_payment_id,
    sig = input.razorpay_signature
  if (
    !gateway ||
    !record.order_id ||
    input.razorpay_order_id !== record.order_id ||
    typeof pid !== 'string' ||
    !/^pay_\w+$/.test(pid) ||
    typeof sig !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sig)
  )
    fail(422, 'Missing test payment details.')
  const expected = createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(record.order_id + '|' + pid)
    .digest()
  if (!timingSafeEqual(expected, Buffer.from(sig, 'hex'))) fail(422, 'Invalid test signature.')
  const payment = await razor('payments/' + pid)
  if (
    payment.id !== pid ||
    payment.order_id !== record.order_id ||
    payment.amount !== record.total * 100 ||
    payment.currency !== 'INR' ||
    payment.status !== 'captured' ||
    !payment.captured
  )
    fail(409, 'Test payment has not been captured.')
  return pid
}
