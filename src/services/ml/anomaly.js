import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function detectAnomalies() {
  const supabase = getSupabase()
  if (!supabase) return []

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .order('transaction_date', { ascending: false })
    .limit(200)

  if (!transactions || transactions.length < 5) return []

  // FILTER: skip data dummy / aneh
  const validTransactions = transactions.filter(t => {
    const date = t.transaction_date?.split('T')[0] || ''
    const amount = Number(t.amount)
    const desc = (t.description || '').toLowerCase()

    if (date.startsWith('1970')) return false
    if (amount <= 0) return false

    return true
  })

  if (validTransactions.length < 5) return []

  const amounts = validTransactions.map(t => Number(t.amount))
  const mean = amounts.reduce((s, v) => s + v, 0) / amounts.length
  const stdDev = Math.sqrt(
    amounts.reduce((s, v) => s + (v - mean) ** 2, 0) / amounts.length
  )

  const anomalies = []

  for (const t of validTransactions) {
    const amount = Number(t.amount)
    const zScore = stdDev > 0 ? (amount - mean) / stdDev : 0

    if (Math.abs(zScore) > 2.5) {
      anomalies.push({
        id: t.id,
        type: t.type,
        category: t.category,
        amount,
        date: t.transaction_date?.split('T')[0] || t.transaction_date,
        description: t.description || '-',
        zScore: Number(zScore.toFixed(2)),
        severity: Math.abs(zScore) > 3.5 ? 'high' : 'medium',
        reason: Math.abs(zScore) > 3.5
          ? `Transaksi ${Math.abs(zScore).toFixed(1)}x standar deviasi dari rata-rata (Rp ${Math.round(mean).toLocaleString('id-ID')})`
          : `Transaksi di luar pola normal (z-score: ${zScore.toFixed(2)})`,
      })
    }
  }

  return anomalies
}
