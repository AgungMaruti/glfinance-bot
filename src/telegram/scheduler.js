import cron from 'node-cron'
import { sendMessage } from './bot.js'
import { getProfitAnalysis } from '../services/cfo/profit.js'
import { getCashflowAnalysis } from '../services/cfo/cashflow.js'
import { detectAnomalies } from '../services/ml/anomaly.js'
import { getStrategicInsights } from '../services/cfo/insights.js'

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function initScheduler() {
  const now = new Date()
  const month = now.getMonth() + 1
  const year = now.getFullYear()

  // Pagi briefing setiap jam 07:00
  cron.schedule('0 7 * * *', async () => {
    console.log('[Scheduler] Morning briefing dimulai...')

    const profit = await getProfitAnalysis(month, year)
    const cashflow = await getCashflowAnalysis()
    const anomalies = await detectAnomalies()
    const insights = await getStrategicInsights()

    let message = `☀️ Good Morning, Glam Suite!\n`
    message += `Briefing ${now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}\n\n`

    if (profit) {
      message += `💰 Keuangan Bulan Ini\n`
      message += `Revenue: Rp ${profit.revenue.toLocaleString()}\n`
      message += `Expenses: Rp ${profit.expenses.toLocaleString()}\n`
      message += `Net Profit: Rp ${profit.netProfit.toLocaleString()}\n`
      message += `Margin: ${profit.netMargin.toFixed(1)}%\n\n`
    }

    if (cashflow) {
      message += `💵 Posisi Kas\n`
      message += `Saldo: Rp ${cashflow.cashPosition.toLocaleString()}\n`
      message += `Net Cashflow: Rp ${cashflow.netCashflow.toLocaleString()}\n\n`
    }

    if (anomalies.length > 0) {
      message += `⚠️ Anomali Terdeteksi: ${anomalies.length} transaksi mencurigakan\n\n`
    }

    if (insights.length > 0) {
      message += `📌 Yang Perlu Diperhatikan:\n`
      for (const ins of insights.slice(0, 3)) {
        message += `• ${ins.title}: ${ins.message}\n`
      }
      message += `\n`
    }

    message += `Ada yang ingin ditanyakan? Aku siap 24 jam 🚀`

    await sendMessage(message)
  })

  // Cek anomali setiap jam (siang hari)
  cron.schedule('0 12,18 * * *', async () => {
    const anomalies = await detectAnomalies()
    if (anomalies.length > 0) {
      let msg = '🚨 Anomali Transaksi Terdeteksi\n\n'
      for (const a of anomalies) {
        const cleanDate = formatDate(a.date)
        msg += `• Rp ${a.amount.toLocaleString()} — ${a.category} (${cleanDate})\n`
        msg += `  ${a.reason}\n\n`
      }
      await sendMessage(msg)
    }
  })

  console.log('[Scheduler] Notifikasi otomatis siap')
}
