import { getSupabase, USER_ID } from '../config/supabase.js'

export async function reconcile(fileTransactions) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data: dbTransactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .order('transaction_date', { ascending: false })
    .limit(500)

  if (!dbTransactions) return { error: 'Gagal baca database' }

  const matched = []
  const notInDb = []
  const notInFile = []

  // Cari transaksi file yang cocok dengan database
  for (const ft of fileTransactions) {
    const found = dbTransactions.find(dt => {
      const sameAmount = Math.abs(Number(dt.amount) - Number(ft.amount)) < 100
      const sameDate = dt.transaction_date?.split('T')[0] === (ft.date || '').split('T')[0]
      const sameType = dt.type === ft.type
      return sameAmount && sameDate && sameType
    })

    if (found) {
      matched.push({ file: ft, db: found })
    } else {
      notInDb.push(ft)
    }
  }

  // Cari transaksi database yang tidak ada di file
  for (const dt of dbTransactions) {
    const found = fileTransactions.find(ft => {
      const sameAmount = Math.abs(Number(dt.amount) - Number(ft.amount)) < 100
      const sameDate = dt.transaction_date?.split('T')[0] === (ft.date || '').split('T')[0]
      const sameType = dt.type === ft.type
      return sameAmount && sameDate && sameType
    })

    if (!found) {
      notInFile.push(dt)
    }
  }

  return {
    total_file: fileTransactions.length,
    total_db: dbTransactions.length,
    matched: matched.length,
    not_in_database: notInDb,
    not_in_records: notInFile,
    status: notInDb.length === 0 && notInFile.length === 0
      ? '✅ Cocok semua!'
      : '⚠️ Ada selisih!',
  }
}
