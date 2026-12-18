export const locations = {
  Hyderabad: [
    'HITEC City · Metro exit A',
    ['Maruti Suzuki Swift', 1490, 'Manual', 'Petrol'],
    ['Hyundai Creta', 2590, 'Automatic', 'Diesel'],
    ['Toyota Innova Crysta', 3650, 'Manual', 'Diesel'],
    ['Tata Nexon EV', 2970, 'Automatic', 'Electric'],
  ],
  Visakhapatnam: [
    'Dwaraka Nagar · Bus station',
    ['Hyundai i20', 1580, 'Manual', 'Petrol'],
    ['Kia Sonet', 2340, 'Automatic', 'Petrol'],
    ['Maruti Ertiga', 2890, 'Manual', 'CNG'],
  ],
  Bengaluru: [
    'Indiranagar · Metro gate B',
    ['Tata Tiago EV', 1750, 'Automatic', 'Electric'],
    ['Honda Elevate', 2750, 'Automatic', 'Petrol'],
    ['Kia Carens', 3270, 'Manual', 'Diesel'],
    ['Mahindra XUV700', 3950, 'Automatic', 'Diesel'],
  ],
  Chennai: [
    'Guindy · Railway station',
    ['Maruti Baleno', 1420, 'Manual', 'Petrol'],
    ['Toyota Hyryder', 2830, 'Automatic', 'Hybrid'],
    ['Renault Triber', 2690, 'Manual', 'Petrol'],
  ],
  Mumbai: [
    'Andheri East · Metro pickup',
    ['Hyundai Grand i10 Nios', 1680, 'Automatic', 'Petrol'],
    ['Skoda Kushaq', 2880, 'Manual', 'Petrol'],
    ['Toyota Innova Hycross', 4200, 'Automatic', 'Hybrid'],
  ],
  'New Delhi': [
    'Aerocity · Metro plaza',
    ['Maruti Wagon R', 1350, 'Manual', 'CNG'],
    ['Mahindra Thar', 3360, 'Automatic', 'Diesel'],
    ['Maruti XL6', 3100, 'Automatic', 'Petrol'],
  ],
  Vijayawada: [
    'Benz Circle · Service road',
    ['Maruti Celerio', 1290, 'Manual', 'Petrol'],
    ['Tata Punch', 1890, 'Automatic', 'Petrol'],
    ['Mahindra Scorpio N', 3620, 'Manual', 'Diesel'],
  ],
}
export const depots = Object.keys(locations)
export const fleet = depots.flatMap((depot) =>
  locations[depot].slice(1).map(([name, rate, drive, fuel], i) => ({
    depot,
    name,
    rate,
    drive,
    fuel,
    id: name.toLowerCase().replaceAll(' ', '-'),
    seats:
      name === 'Mahindra Thar'
        ? 4
        : name === 'Maruti XL6'
          ? 6
          : i === 2 || name === 'Mahindra XUV700'
            ? 7
            : 5,
    image: ['mini', 'midi', 'maxi', 'midi'][i] + '.png',
  })),
)
export const paymentMethods = ['Pay at pickup', 'UPI', 'Card', 'Net banking']
export const day = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
export const shift = (s, n) => new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10)
function valid(ok, msg) {
  if (!ok) throw Object.assign(new Error(msg), { status: 422 })
}
const iso = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  shift(s, 0) === s
export function quote({ depot, vehicle, from, to, extras = false }, today = day()) {
  const car = fleet.find((c) => c.id === vehicle && c.depot === depot)
  valid(car && typeof extras === 'boolean', 'Choose a vehicle available at this pickup point.')
  valid(
    iso(from) && iso(to) && from >= today && from <= shift(today, 365),
    'Pick a start date within the next year.',
  )
  const days = (Date.parse(to) - Date.parse(from)) / 86400000
  valid(days >= 1 && days <= 30, 'Return must be 1 to 30 days after pickup.')
  const base = days * car.rate,
    cover = extras ? 250 * days : 0,
    discount = days >= 7 ? Math.round(base * 0.1) : 0
  return {
    vehicle,
    depot,
    from,
    to,
    extras,
    days,
    base,
    discount,
    cover,
    total: base + cover - discount,
  }
}
export function overlaps(r, s) {
  return r.from < s.to && r.to > s.from
}
export function conflict(r, s) {
  return r.depot === s.depot && r.vehicle === s.vehicle && overlaps(r, s)
}
export const cleanPhone = (s) =>
  String(s || '')
    .replace(/[\s()\-]/g, '')
    .replace(/^(\+91|91)(?=\d{10}$)/, '')
export function registration(input) {
  const name = String(input.name || '').trim(),
    email = String(input.email || '')
      .trim()
      .toLowerCase(),
    phone = cleanPhone(input.phone)
  valid(
    name.length >= 2 &&
      name.length <= 60 &&
      /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) &&
      email.length <= 200 &&
      /^[6-9]\d{9}$/.test(phone),
    'Enter your name, email and a 10-digit Indian mobile number.',
  )
  return { name, email, phone }
}
export function credentials(d) {
  valid(
    typeof d.password === 'string' && d.password.length >= 10 && d.password.length <= 128,
    'Use 10 to 128 characters for your password.',
  )
  const login = String(d.login || '')
    .trim()
    .toLowerCase()
  return login.includes('@') ? login : cleanPhone(login)
}
