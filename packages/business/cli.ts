import { localPool,migrate } from './database.js'
import { seed,seedOnboarding } from './seed.js'
const pool = localPool()
try {
  if(process.argv[2] === 'migrate') await migrate(pool)
  else if(process.argv[2] === 'seed') await seed(pool)
  else if(process.argv[2] === 'seed-onboarding') await seedOnboarding(pool)
  else throw new Error('Use migrate, seed or seed-onboarding')
  console.log(process.argv[2] + ' complete')
} finally { await pool.end() }
