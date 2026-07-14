import { getSupabase } from '../config/supabase.js'

export async function saveMemory(key, value) {
  const supabase = getSupabase()
  if (!supabase) return

  // Prevent duplicates: if same key exists, update
  const { error } = await supabase
    .from('conversation_memory')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })

  if (error) console.error('[LongTermMemory] Gagal simpan:', error.message)
}

export async function getMemory(key) {
  const supabase = getSupabase()
  if (!supabase) return null

  const { data, error } = await supabase
    .from('conversation_memory')
    .select('value')
    .eq('key', key)
    .single()

  if (error) return null
  return data?.value ?? null
}

export async function getAllMemory(limit = 10) {
  const supabase = getSupabase()
  if (!supabase) return []

  const { data, error } = await supabase
    .from('conversation_memory')
    .select('key, value, updated_at')
    .order('updated_at', { ascending: false })
    .limit(limit)

  if (error) return []
  return data ?? []
}
