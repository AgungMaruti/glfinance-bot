import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getProfitAnalysis(month, year) {
  const supabase = getSupabase()
  if (!supabase) return null

  const now = new Date()
  const m = month ?? now.getMonth() + 1
  const y = year ?? now.getFullYear()

  const startDate = `${y}-${String(m).padStart(2, '0')}-01`
  const endDate = new Date(y, m, 0).toISOString().split('T')[0]

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .gte('transaction_date', startDate)
    .lte('transaction_date', endDate)

  if (!transactions) return null

  const revenue = transactions
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const expenses = transactions
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const { data: sales } = await supabase
    .from('sales')
    .select('*, variants(name, selling_price, hpp_per_unit)')
    .eq('user_id', USER_ID)
    .gte('sold_at', startDate)
    .lte('sold_at', endDate)

  let grossProfit = 0
  let totalHpp = 0
  const perVariant = {}

  for (const sale of sales ?? []) {
    const hpp = Number(sale.variants?.hpp_per_unit ?? 0)
    const price = Number(sale.unit_price ?? sale.variants?.selling_price ?? 0)
    const qty = Number(sale.quantity)
    const cost = hpp * qty
    const income = price * qty

    grossProfit += income - cost
    totalHpp += cost

    const vName = sale.variants?.name ?? 'unknown'
    if (!perVariant[vName]) perVariant[vName] = { revenue: 0, cost: 0, profit: 0, qty: 0 }
    perVariant[vName].revenue += income
    perVariant[vName].cost += cost
    perVariant[vName].profit += income - cost
    perVariant[vName].qty += qty
  }

  return {
    period: { month: m, year: y },
    revenue,
    expenses,
    grossProfit,
    netProfit: revenue - expenses,
    grossMargin: revenue > 0 ? (grossProfit / revenue) * 100 : 0,
    netMargin: revenue > 0 ? ((revenue - expenses) / revenue) * 100 : 0,
    totalHpp,
    perVariant,
    transactionCount: transactions.length,
  }
}
