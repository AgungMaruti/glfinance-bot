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
  console.log('=== VERIFIKASI SUPABASE ===\n')
  
  const USER_ID = 'ebd32a9c-4f4d-4e2e-b17c-63b6c8366054'
  console.log('USER_ID hardcoded:', USER_ID)
  
  // Check cashflow by user_id
  console.log('\n1. Mengecek cashflow by user_id...')
  const { data: allCf, error: allCfError } = await supabase
    .from('cashflow')
    .select('user_id')
    .limit(100)
  
  if (allCfError) {
    console.log('   Error:', allCfError.message)
  } else {
    const userCounts = {}
    allCf.forEach(row => {
      if (row.user_id) {
        userCounts[row.user_id] = (userCounts[row.user_id] || 0) + 1
      }
    })
    console.log('   User ID counts:', userCounts)
    console.log('   Total rows:', allCf.length)
  }
  
  // Latest cashflow
  console.log('\n2. 5 data cashflow terbaru...')
  const { data: latestCf } = await supabase
    .from('cashflow')
    .select('id, user_id, type, amount, date, created_at')
    .order('created_at', { ascending: false })
    .limit(5)
  console.log('   Latest:', JSON.stringify(latestCf, null, 2))
  
  // Latest sales
  console.log('\n3. 5 data sales terbaru...')
  const { data: latestSales } = await supabase
    .from('sales')
    .select('id, user_id, variant_id, quantity, created_at')
    .order('created_at', { ascending: false })
    .limit(5)
  console.log('   Latest:', JSON.stringify(latestSales, null, 2))
  
  // Latest variants
  console.log('\n4. 5 data variants terbaru...')
  const { data: latestVar } = await supabase
    .from('variants')
    .select('id, user_id, name, selling_price, hpp_per_unit, stock_own, updated_at')
    .order('updated_at', { ascending: false })
    .limit(5)
  console.log('   Latest:', JSON.stringify(latestVar, null, 2))
  
  // Settings
  console.log('\n5. Data settings...')
  const { data: settings } = await supabase
    .from('settings')
    .select('user_id, key, value, updated_at')
    .order('updated_at', { ascending: false })
    .limit(5)
  console.log('   Settings:', JSON.stringify(settings, null, 2))
  
  console.log('\n=== SELESAI ===')
}

check().catch(console.error)
