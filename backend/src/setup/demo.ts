import 'dotenv/config'
import * as env from '../config/env.config'
import * as databaseHelper from '../utils/databaseHelper'
import { seedDemoData } from './demoData'

try {
  if (!env.DEMO_MODE || process.env.NODE_ENV === 'production') {
    throw new Error('Set BC_DEMO_MODE=true only for a local test database.')
  }
  const connected = await databaseHelper.connect(
    env.DB_URI,
    env.DB_SSL,
    env.DB_DEBUG,
  )

  if (!connected) {
    console.error('Failed to connect to MongoDB')
    throw new Error('Could not connect to the demo database')
  }

  await seedDemoData()

  console.log('Demo data setup completed successfully.')
} catch (err) {
  console.error('Demo setup failed:', err)
  process.exitCode = 1
} finally {
  await databaseHelper.close()
}
