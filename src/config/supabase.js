import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
dotenv.config()

const supabaseUrl = process.env.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY
export const USER_ID = 'ebd32a9c-4f4d-4e2e-b17c-63b6c8366054'

let supabase = null

export function getSupabase() {
  if (!supabaseUrl || !supabaseKey) {
    return null
  }
  if (!supabase) {
    supabase = createClient(supabaseUrl, supabaseKey)
  }
  return supabase
}

export async function testConnection() {
  const client = getSupabase()
  if (!client) {
    console.warn('[Supabase] URL/Key belum di-set — skip koneksi')
    return false
  }
  try {
    const { data, error } = await client.from('cashflow').select('id').eq('user_id', USER_ID).limit(1)
    if (error) throw error
    console.log('[Supabase] Koneksi berhasil')
    return true
  } catch (err) {
    console.error('[Supabase] Gagal konek:', err.message)
    return false
  }
}
