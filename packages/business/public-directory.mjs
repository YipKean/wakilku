import {validate} from './dist/model.js'
export async function readPublicDirectory(pool) {
  const businesses=(await pool.query('SELECT business FROM published_businesses ORDER BY business->>\'name\',id')).rows.map(row=>row.business)
  for(const business of businesses)validate('business',business)
  return {businesses}
}
