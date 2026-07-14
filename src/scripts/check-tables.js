import { getSupabase, USER_ID } from '../config/supabase.js'

const TABLES = [
  'raw_materials',
  'products',
  'variants',
  'recipes',
  'resellers',
  'productions',
  'sales',
  'distributions',
  'reseller_payments',
  'cashflow',
  'stock_movements',
  'settings',
  'rad',
  'rad_items',
  'conversation_memory',
  'document_embeddings',
]

async function checkAllTables() {
  const supabase = getSupabase()
  if (!supabase) {
    console.log('❌ Supabase belum dikonfigurasi')
    return
  }

  console.log('╔══════════════════════════════════════════════╗')
  console.log('║      Verifikasi Tabel Supabase Glam v2      ║')
  console.log('╚══════════════════════════════════════════════╝\n')

  for (const table of TABLES) {
    try {
      const { data, error, count } = await supabase
        .from(table)
        .select('*', { count: 'estimated', head: true })
        .eq('user_id', USER_ID)

      if (error) {
        console.log(`  ❌ ${table} — ERROR: ${error.message}`)
        continue
      }

      const { data: sample } = await supabase
        .from(table)
        .select('*')
        .eq('user_id', USER_ID)
        .limit(1)

      const columns = sample && sample.length > 0
        ? Object.keys(sample[0]).join(', ')
        : '(tidak ada data)'

      console.log(`  ✅ ${table} (${count ?? '?'} baris)`)
      console.log(`     Kolom: ${columns}\n`)
    } catch (err) {
      console.log(`  ❌ ${table} — ${err.message}\n`)
    }
  }

  console.log('═══ Selesai ═══')
}

checkAllTables()
