import { getSupabase, USER_ID } from '../../config/supabase.js'
import { getProfitAnalysis } from './profit.js'
import { getFinancialRatios } from './ratios.js'

export async function getStrategicInsights() {
  const supabase = getSupabase()
  if (!supabase) return []

  const insights = []
  const now = new Date()

  const profit = await getProfitAnalysis(now.getMonth() + 1, now.getFullYear())
  const ratios = await getFinancialRatios()

  if (profit && profit.grossMargin < 30) {
    insights.push({
      type: 'warning',
      category: 'margin',
      title: 'Margin kritis',
      message: `Gross margin cuma ${profit.grossMargin.toFixed(1)}%. Pertimbangkan naikkan harga atau tekan HPP.`,
    })
  }

  const { data: pendingPayments } = await supabase
    .from('reseller_payments')
    .select('*, distributions!inner(*)')
    .eq('user_id', USER_ID)

  const oldPayments = (pendingPayments ?? []).filter(p => {
    const daysSince = (now - new Date(p.paid_at ?? p.created_at)) / (1000 * 86400)
    return daysSince > 14
  })

  for (const p of oldPayments) {
    insights.push({
      type: 'alert',
      category: 'piutang',
      title: 'Piutang reseller',
      message: `Reseller ID ${p.distribution_id} belum bayar Rp ${Number(p.amount ?? 0).toLocaleString()} — sudah lewat 2 minggu.`,
    })
  }

  const { data: variants } = await supabase
    .from('variants')
    .select('*')
    .eq('user_id', USER_ID)

  for (const v of variants ?? []) {
    if (Number(v.stock_own ?? 0) <= 2) {
      insights.push({
        type: 'warning',
        category: 'stok',
        title: `Stok ${v.name} menipis`,
        message: `Sisa ${v.stock_own} unit. Produksi segera.`,
      })
    }
  }

  if (ratios && ratios.roi < 5) {
    insights.push({
      type: 'info',
      category: 'roi',
      title: 'ROI rendah',
      message: `ROI saat ini ${ratios.roi}%. Evaluasi efisiensi biaya.`,
    })
  }

  return insights
}
