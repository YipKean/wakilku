import { localPool,migrate } from './database.js'
import { seed } from './seed.js'
const pool = localPool()
try {
  if(process.argv[2] === 'migrate') await migrate(pool)
  else if(process.argv[2] === 'seed') await seed(pool)
  else throw new Error('Use migrate or seed')
  console.log(process.argv[2] + ' complete')
} finally { await pool.end() }
