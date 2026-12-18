import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
export const root = fileURLToPath(new URL('.', import.meta.url))
export const http = express()
http.disable('x-powered-by')
http.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'" +
      (process.env.RAZORPAY_KEY_ID
        ? "; script-src 'self' https://checkout.razorpay.com; frame-src https://*.razorpay.com; connect-src 'self' https://*.razorpay.com; img-src 'self' data: https://*.razorpay.com"
        : ''),
  )
  res.set('Referrer-Policy', 'no-referrer')
  if (req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store')
    if (
      !['GET', 'HEAD'].includes(req.method) &&
      (!req.is('application/json') || req.get('sec-fetch-site') === 'cross-site')
    )
      return res.status(403).json({ error: 'Use the application to submit changes.' })
  }
  next()
})
http.use(express.json({ limit: '12kb' }))
http.get('/api/health', (_, res) => res.json({ ready: true }))
http.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(root, 'dist', 'online.html')))
http.use(express.static(path.join(root, 'dist'), { index: false }))
export function fail(code, message) {
  throw Object.assign(new Error(message), { status: code })
}
export function finish() {
  http.use((err, req, res, next) => {
    const code = err.status || 500
    res.status(code).json({
      error:
        code >= 500
          ? 'Unable to save. Retry shortly.'
          : code === 400
            ? 'Check all field values.'
            : err.message,
    })
  })
}
export function start(port) {
  const host = process.env.HOST || '127.0.0.1'
  http.listen(Number(process.env.PORT || port), host, () =>
    console.log('Open http://' + host + ':' + (process.env.PORT || port)),
  )
}
