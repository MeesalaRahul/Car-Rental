// Serve the portfolio build and the same authenticated rental API on loopback.
import express from 'express'
import path from 'node:path'
import fs from 'node:fs'
if (!process.argv[2]) throw Error('Supply the assembled Portfolio/dist directory.')
const root = path.resolve(process.argv[2])
const files = [
  'index.html',
  'cars/index.html',
  'films/index.html',
  'cohorts/index.html',
  'expenses/index.html',
]
if (files.some((f) => !fs.existsSync(path.join(root, f))))
  throw Error('Build the portfolio with assemble.py first.')
const connected = fs
  .readFileSync(path.join(root, 'cars/index.html'), 'utf8')
  .replace('<html lang=', '<html data-mode="server" lang=')
process.env.HOST = '127.0.0.1'
process.env.TRIP_TEST = '1'
const { http } = await import('./server.mjs')
const app = express()
app.disable('x-powered-by')
app.get('/cars', (req, res, next) => (req.path.endsWith('/') ? next() : res.redirect('/cars/')))
app.get(['/cars/', '/cars/index.html'], (req, res) => res.type('html').send(connected))
app.use('/cars', http)
app.use(express.static(root, { dotfiles: 'deny' }))
app.listen(8094, '127.0.0.1', () => console.log('Portfolio on http://127.0.0.1:8094/'))
http.listen(8091, '127.0.0.1', () => console.log('Tripdesk on http://127.0.0.1:8091/'))
