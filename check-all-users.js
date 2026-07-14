import { createClient } from '@supabase/supabase-js'
import { readFileSync } from 'fs'

const envContent = readFileSync('.env', 'utf8')
const env = {}
envContent.split('\n').forEach(line => {
  const [key, ...value] = line.split('=')
  if (key && !key.startsWith('#')) {
    env[key.trim()] = value.join('=').trim()
  }
})

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)

async function check() {
  const tables = ['cashflow', 'sales', 'variants', 'productions', 'raw_materials', 'reseller_payments', 'distributions', 'rad']
  const hardcodedId = 'ebd32a9c-4f4d-4e2e-b17c-63b6c8366054'
  
  for (const table of tables) {
    console.log(`\n=== TABEL: ${table} ===`)
    
    const { data: userData, error: userError } = await supabase
      .from(table)
      .select('user_id')
      .limit(100)
    
    if (userError) {
      console.log(`Error: ${userError.message}`)
      continue
    }
    
    const userCounts = {}
    userData.forEach(row => {
      if (row.user_id) {
        userCounts[row.user_id] = (userCounts[row.user_id] || 0) + 1
      }
    })
    
    console.log(`Rows: ${userData.length}, Users:`, userCounts)
    
    const otherUsers = Object.keys(userCounts).filter(id => id !== hardcodedId)
    if (otherUsers.length > 0) {
      console.log(`⚠️  ADA USER_ID BERBEDA: ${otherUsers.join(', ')}`)
    }
    
    const { count } = await supabase.from(table).select('*', { count: 'exact', head: true })
    console.log(`Total: ${count}`)
  }
  
  console.log('\n=== SELESAI ===')
}

check().catch(console.error)
