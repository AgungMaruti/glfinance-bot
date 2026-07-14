import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getCashflowAnalysis() {
  const supabase = getSupabase()
  if (!supabase) return null

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .order('transaction_date', { ascending: false })
    .limit(100)

  if (!transactions) return null

  const totalIncome = transactions
    .filter(t => t.type === 'income')
    .reduce((s, t) => s + Number(t.amount), 0)

  const totalExpense = transactions
    .filter(t => t.type === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0)

  const byCategory = {}
  for (const t of transactions) {
    const cat = t.category ?? 'uncategorized'
    if (!byCategory[cat]) byCategory[cat] = { income: 0, expense: 0, count: 0 }
    if (t.type === 'income') byCategory[cat].income += Number(t.amount)
    else byCategory[cat].expense += Number(t.amount)
    byCategory[cat].count++
  }

  const cashPosition = totalIncome - totalExpense

  return {
    cashPosition,
    totalIncome,
    totalExpense,
    netCashflow: totalIncome - totalExpense,
    byCategory,
    transactionCount: transactions.length,
  }
}

export async function getCashflowTrend(days = 30) {
  const supabase = getSupabase()
  if (!supabase) return null

  const startDate = new Date()
  startDate.setDate(startDate.getDate() - days)

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .gte('transaction_date', startDate.toISOString().split('T')[0])
    .order('transaction_date', { ascending: true })

  if (!transactions) return null

  const daily = {}
  for (const t of transactions) {
    const date = t.transaction_date.split('T')[0]
    if (!daily[date]) daily[date] = { income: 0, expense: 0 }
    if (t.type === 'income') daily[date].income += Number(t.amount)
    else daily[date].expense += Number(t.amount)
  }

  return Object.entries(daily).map(([date, val]) => ({
    date,
    ...val,
    net: val.income - val.expense,
  }))
}
