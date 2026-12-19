export const online = document.documentElement.dataset.mode === 'server'
export async function request(url, method = 'GET', data) {
  const r = await fetch('./api/' + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  const body = await r.json()
  if (!r.ok) throw Error(body.error || 'Could not save the change')
  return body
}
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
export const money = (n) =>
  '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n)
export function dateString(days = 0) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
