import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getFinancialRatios() {
  const supabase = getSupabase()
  if (!supabase) return null

  const now = new Date()
  const startMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .gte('transaction_date', startMonth)

  const revenue = (transactions ?? [])
    .filter(t => t.type === 'income')
    .reduce((s, t) => s + Number(t.amount), 0)

  const totalExpense = (transactions ?? [])
    .filter(t => t.type === 'expense')
    .reduce((s, t) => s + Number(t.amount), 0)

  const { data: sales } = await supabase
    .from('sales')
    .select('*, variants(stock_own, hpp_per_unit)')
    .eq('user_id', USER_ID)

  const { data: variants } = await supabase
    .from('variants')
    .select('*')
    .eq('user_id', USER_ID)

  const totalStock = (variants ?? []).reduce((s, v) => s + Number(v.stock_own ?? 0), 0)
  const avgHpp = (variants ?? []).reduce((s, v) => s + Number(v.hpp_per_unit ?? 0), 0) / (variants?.length ?? 1)
  const avgPrice = (variants ?? []).reduce((s, v) => s + Number(v.selling_price ?? 0), 0) / (variants?.length ?? 1)

  const totalSalesQty = (sales ?? []).reduce((s, sl) => s + Number(sl.quantity ?? 0), 0)
  const inventoryTurnover = totalStock > 0 ? totalSalesQty / totalStock : 0

  const { data: resellerPayments } = await supabase
    .from('reseller_payments')
    .select('*')
    .eq('user_id', USER_ID)

  const dso = revenue > 0 && (resellerPayments ?? []).length > 0
    ? ((resellerPayments ?? []).reduce((s, p) => s + Number(p.amount ?? 0), 0) / revenue) * 30
    : 0

  const { data: modalSetting } = await supabase
    .from('settings')
    .select('value')
    .eq('user_id', USER_ID)
    .eq('key', 'modal_bisnis')
    .limit(1)

  const totalModal = Number(modalSetting?.[0]?.value ?? 0)
  const roi = totalModal > 0 ? ((revenue - totalExpense) / totalModal) * 100 : 0

  return {
    grossMargin: revenue > 0 ? ((revenue - totalExpense) / revenue) * 100 : 0,
    netProfitMargin: revenue > 0 ? ((revenue - totalExpense) / revenue) * 100 : 0,
    inventoryTurnover: Number(inventoryTurnover.toFixed(2)),
    dso: Number(dso.toFixed(1)),
    roi: Number(roi.toFixed(1)),
    avgMargin: avgPrice > 0 ? ((avgPrice - avgHpp) / avgPrice) * 100 : 0,
    avgHpp: Number(avgHpp.toFixed(0)),
    avgPrice: Number(avgPrice.toFixed(0)),
  }
}
