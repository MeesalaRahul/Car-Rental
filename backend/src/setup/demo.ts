import 'dotenv/config'
import * as env from '../config/env.config'
import * as databaseHelper from '../utils/databaseHelper'
import { seedDemoData } from './demoData'

try {
  const connected = await databaseHelper.connect(
    env.DB_URI,
    env.DB_SSL,
    env.DB_DEBUG,
  )

  if (!connected) {
    console.error('Failed to connect to MongoDB')
    process.exit(1)
  }

  await seedDemoData()

  await databaseHelper.close()

  console.log('Demo data setup completed successfully.')

  process.exit(0)
} catch (err) {
  console.error('Demo setup failed:', err)
  process.exit(1)
}