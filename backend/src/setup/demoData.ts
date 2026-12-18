import fs from 'node:fs/promises'
import path from 'node:path'
import bcrypt from 'bcrypt'
import * as bookcarsTypes from ':bookcars-types'
import * as env from '../config/env.config'
import LocationValue from '../models/LocationValue'
import Country from '../models/Country'
import Location from '../models/Location'
import User from '../models/User'
import Car from '../models/Car'

const createSvgImage = (
  filePath: string,
  title: string,
  subtitle: string,
  color: string,
) => {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="550" viewBox="0 0 900 550">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${color}"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
  </defs>

  <rect width="900" height="550" fill="url(#bg)"/>

  <circle cx="760" cy="100" r="80" fill="rgba(255,255,255,0.12)"/>
  <circle cx="120" cy="450" r="110" fill="rgba(255,255,255,0.08)"/>

  <g transform="translate(120,180)">
    <rect x="60" y="100" width="560" height="120" rx="35" fill="#f5f5f5"/>
    <path d="M150 100 L220 20 L470 20 L550 100 Z" fill="#e5e7eb"/>
    <rect x="250" y="40" width="100" height="55" rx="8" fill="#334155"/>
    <rect x="365" y="40" width="100" height="55" rx="8" fill="#334155"/>

    <circle cx="190" cy="230" r="45" fill="#111827"/>
    <circle cx="190" cy="230" r="20" fill="#d1d5db"/>

    <circle cx="500" cy="230" r="45" fill="#111827"/>
    <circle cx="500" cy="230" r="20" fill="#d1d5db"/>

    <rect x="100" y="125" width="70" height="30" rx="8" fill="#fbbf24"/>
    <rect x="510" y="125" width="70" height="30" rx="8" fill="#ef4444"/>
  </g>

  <text
    x="450"
    y="465"
    text-anchor="middle"
    font-family="Arial"
    font-size="38"
    font-weight="bold"
    fill="white"
  >
    ${title}
  </text>

  <text
    x="450"
    y="510"
    text-anchor="middle"
    font-family="Arial"
    font-size="22"
    fill="#e5e7eb"
  >
    ${subtitle}
  </text>
</svg>
`

  return fs.writeFile(filePath, svg, 'utf8')
}

export const seedDemoData = async () => {
  if (!env.DEMO_MODE || process.env.NODE_ENV === 'production') {
    throw new Error('Demo seeding requires BC_DEMO_MODE=true in a development database.')
  }
  //
  // Create directories
  //
  await fs.mkdir(env.CDN_CARS, { recursive: true })
  await fs.mkdir(env.CDN_USERS, { recursive: true })
  await fs.mkdir(env.CDN_LOCATIONS, { recursive: true })

  //
  // Demo supplier
  //
  let supplier = await User.findOne({
    email: 'demo@bookcars.local',
  })

  if (!supplier) {
    const password = process.env.BC_DEMO_SUPPLIER_PASSWORD
    if (!password || password.length < 14) {
      throw new Error('Set BC_DEMO_SUPPLIER_PASSWORD to a local test password of 14 or more characters.')
    }
    const passwordHash = await bcrypt.hash(password, 12)

    supplier = new User({
      fullName: 'BookCars Demo Rentals',
      email: 'demo@bookcars.local',
      password: passwordHash,
      language: 'en',
      type: bookcarsTypes.UserType.Supplier,
      active: true,
      verified: true,
      blacklisted: false,
      payLater: true,
      minimumRentalDays: 1,
      supplierCarLimit: 20,
      priceChangeRate: 0,
      notifyAdminOnNewCar: false,
    })

    await supplier.save()
  }

  //
  // Supplier avatar
  //
  const avatarFile = 'demo-supplier.svg'

  await createSvgImage(
    path.join(env.CDN_USERS, avatarFile),
    'BOOKCARS',
    'Demo Supplier',
    '#2563eb',
  )

  supplier.avatar = avatarFile
  await supplier.save()

  //
  // Location value
  //
  let locationValue = await LocationValue.findOne({
    language: 'en',
    value: 'Hyderabad',
  })

  if (!locationValue) {
    locationValue = new LocationValue({
      language: 'en',
      value: 'Hyderabad',
    })

    await locationValue.save()
  }

  //
  // Country
  //
  const countryName = await LocationValue.findOneAndUpdate(
    { language: 'en', value: 'India' },
    { $setOnInsert: { language: 'en', value: 'India' } },
    { new: true, upsert: true, runValidators: true },
  )
  // Older demo seeds reused the city as the country. Keep the supplier's
  // country ID so existing locations and car reservations continue to resolve.
  let country = await Country.findOne({
    supplier: supplier._id,
    values: { $in: [countryName._id, locationValue._id] },
  })
  if (!country) {
    country = new Country({ values: [countryName._id], supplier: supplier._id })
    await country.save()
  } else if (country.values.length === 1 && String(country.values[0]) === String(locationValue._id)) {
    country.set('values', [countryName._id])
    await country.save()
  }

  //
  // Location
  //
  let location = await Location.findOne({
    supplier: supplier._id,
    country: country._id,
    values: locationValue._id,
  })

  if (!location) {
    location = new Location({
      country: country._id,
      values: [locationValue._id],
      supplier: supplier._id,
      latitude: 17.3850,
      longitude: 78.4867,
    })

    await location.save()
  }

  //
  // Demo cars
  //
  const cars = [
    {
      name: 'Toyota Camry',
      dailyPrice: 2500,
      deposit: 5000,
      type: bookcarsTypes.CarType.Gasoline,
      gearbox: bookcarsTypes.GearboxType.Automatic,
      seats: 5,
      doors: 4,
      color: '#2563eb',
    },
    {
      name: 'BMW 3 Series',
      dailyPrice: 4500,
      deposit: 10000,
      type: bookcarsTypes.CarType.Gasoline,
      gearbox: bookcarsTypes.GearboxType.Automatic,
      seats: 5,
      doors: 4,
      color: '#111827',
    },
    {
      name: 'Mercedes-Benz C-Class',
      dailyPrice: 5000,
      deposit: 12000,
      type: bookcarsTypes.CarType.Gasoline,
      gearbox: bookcarsTypes.GearboxType.Automatic,
      seats: 5,
      doors: 4,
      color: '#7c3aed',
    },
    {
      name: 'Hyundai Creta',
      dailyPrice: 2200,
      deposit: 4000,
      type: bookcarsTypes.CarType.Diesel,
      gearbox: bookcarsTypes.GearboxType.Manual,
      seats: 5,
      doors: 5,
      color: '#059669',
    },
    {
      name: 'Kia Seltos',
      dailyPrice: 2400,
      deposit: 4500,
      type: bookcarsTypes.CarType.Gasoline,
      gearbox: bookcarsTypes.GearboxType.Automatic,
      seats: 5,
      doors: 5,
      color: '#dc2626',
    },
    {
      name: 'Tesla Model 3',
      dailyPrice: 5500,
      deposit: 10000,
      type: bookcarsTypes.CarType.Electric,
      gearbox: bookcarsTypes.GearboxType.Automatic,
      seats: 5,
      doors: 4,
      color: '#0891b2',
    },
  ]

  for (const [index, carData] of cars.entries()) {
    const existingCar = await Car.findOne({
      name: carData.name,
      supplier: supplier._id,
    })

    if (existingCar) {
      continue
    }

    const imageFile = `demo-car-${index + 1}.svg`

    await createSvgImage(
      path.join(env.CDN_CARS, imageFile),
      carData.name,
      `BookCars • ₹${carData.dailyPrice}/day`,
      carData.color,
    )

    const car = new Car({
      name: carData.name,
      licensePlate: `DEMO-${1000 + index}`,
      supplier: supplier._id,
      minimumAge: 21,
      locations: [location._id],

      dailyPrice: carData.dailyPrice,
      discountedDailyPrice: carData.dailyPrice,

      hourlyPrice: Math.round(carData.dailyPrice / 10),
      discountedHourlyPrice: Math.round(carData.dailyPrice / 10),

      weeklyPrice: carData.dailyPrice * 6,
      discountedWeeklyPrice: carData.dailyPrice * 6,

      biWeeklyPrice: carData.dailyPrice * 11,
      discountedBiWeeklyPrice: carData.dailyPrice * 11,

      monthlyPrice: carData.dailyPrice * 25,
      discountedMonthlyPrice: carData.dailyPrice * 25,

      deposit: carData.deposit,

      available: true,
      fullyBooked: false,
      comingSoon: false,

      type: carData.type,
      gearbox: carData.gearbox,

      aircon: true,

      image: imageFile,

      seats: carData.seats,
      doors: carData.doors,

      fuelPolicy: bookcarsTypes.FuelPolicy.FullToFull,

      mileage: -1,

      cancellation: 0,
      amendments: 0,
      theftProtection: 0,
      collisionDamageWaiver: 0,
      fullInsurance: 0,
      additionalDriver: 0,

      range: bookcarsTypes.CarRange.Midi,

      multimedia: [
        bookcarsTypes.CarMultimedia.Bluetooth,
        bookcarsTypes.CarMultimedia.Touchscreen,
      ],

      rating: 4.5 + (index % 5) * 0.1,

      trips: 0,

      co2: carData.type === bookcarsTypes.CarType.Electric ? 0 : 120,

      blockOnPay: false,

      isDateBasedPrice: false,
      dateBasedPrices: [],
    })

    await car.save()
  }

  console.log('Demo supplier, location and cars created successfully.')
}
