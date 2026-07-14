import express from 'express'
import { getProfitAnalysis } from '../services/cfo/profit.js'
import { getCashflowAnalysis, getCashflowTrend } from '../services/cfo/cashflow.js'
import { getHPP, getAllHPP } from '../services/cfo/hpp.js'
import { getFinancialRatios } from '../services/cfo/ratios.js'
import { getStrategicInsights } from '../services/cfo/insights.js'
import { simpleForecast, advancedForecast } from '../services/ml/forecasting.js'
import { detectAnomalies } from '../services/ml/anomaly.js'
import { detectAnomaliesML } from '../services/ml/anomaly-ml.js'
import { getInventoryStatus } from '../services/gudang/inventory.js'
import { getReorderRecommendations } from '../services/gudang/reorder.js'
import { detectWaste } from '../services/gudang/waste.js'
import { generateReport } from '../services/report.js'
import { runRAGPipeline } from '../rag/pipeline.js'
import { addCashflow, addSale, addProduction, updateMaterial, updateVariantPrice, updateVariantHPP, updateVariantStock, addOrUpdateModal } from '../services/input.js'

const router = express.Router()

router.post('/chat', async (req, res) => {
  const { query, sessionId, autoInput } = req.body
  if (!query) return res.status(400).json({ error: 'query wajib diisi' })

  // Mode input data langsung (tanpa RAG)
  if (autoInput) {
    const result = await handleAutoInput(query)
    return res.json(result)
  }

  const answer = await runRAGPipeline(query, sessionId ?? 'default')
  res.json({ answer })
})

// Direct update endpoints for web integration
router.post('/update/price', async (req, res) => {
  const { variant_id, selling_price } = req.body
  const result = await updateVariantPrice({ variant_id, selling_price })
  res.json(result)
})

router.post('/update/hpp', async (req, res) => {
  const { variant_id, hpp_per_unit } = req.body
  const result = await updateVariantHPP({ variant_id, hpp_per_unit })
  res.json(result)
})

router.post('/update/stock', async (req, res) => {
  const { variant_id, stock_own, stock, stock_reseller } = req.body
  const result = await updateVariantStock({ variant_id, stock_own: stock_own ?? stock, stock_reseller })
  res.json(result)
})

router.post('/update/modal', async (req, res) => {
  const { amount, date, description } = req.body
  const result = await addOrUpdateModal({ amount, date, description })
  res.json(result)
})

// Fungsi untuk deteksi intent input dari teks
async function handleAutoInput(text) {
  const lower = text.toLowerCase()

  // Deteksi input cashflow
  const cashflowMatch = lower.match(/(?:catat|tambah|input)\s*(pemasukan|income|pendapatan|pengeluaran|expense|biaya)\s*(?:rp\s*)?([\d.,]+)\s*(.*)/i)
  if (cashflowMatch) {
    const type = /pemasukan|income|pendapatan/i.test(cashflowMatch[1]) ? 'income' : 'expense'
    const amount = parseFloat(cashflowMatch[2].replace(/\./g, ''))
    const description = cashflowMatch[3]?.trim() || ''
    return await addCashflow({ type, amount, description })
  }

  // Deteksi input penjualan
  const saleMatch = lower.match(/(?:catat|jual|terjual)\s*(\d+)\s*(?:botol|unit|pcs)?\s*(.*)/i)
  if (saleMatch) {
    const qty = parseInt(saleMatch[1])
    const variantName = saleMatch[2]?.trim()

    const { getSupabase: getSup, USER_ID: UID } = await import('../config/supabase.js')
    const supabase = getSup()
    const { data: variants } = await supabase
      .from('variants')
      .select('id, name, selling_price')
      .eq('user_id', UID)
      .ilike('name', `%${variantName}%`)

    if (!variants?.length) return { error: `Varian "${variantName}" tidak ditemukan` }
    return await addSale({
      variant_id: variants[0].id,
      quantity: qty,
      unit_price: variants[0].selling_price,
      notes: `Penjualan via chat`,
    })
  }

  return { error: 'Perintah tidak dikenali. Contoh: "catat pemasukan Rp 500.000 jualan reseller" atau "jual 2 botol Scandalous New"' }
}

router.get('/analysis/profit', async (req, res) => {
  const month = parseInt(req.query.month) || undefined
  const year = parseInt(req.query.year) || undefined
  const data = await getProfitAnalysis(month, year)
  res.json(data ?? { error: 'Gagal ambil data' })
})

router.get('/analysis/cashflow', async (req, res) => {
  const data = await getCashflowAnalysis()
  res.json(data ?? { error: 'Gagal ambil data' })
})

router.get('/analysis/cashflow/trend', async (req, res) => {
  const days = parseInt(req.query.days) || 30
  const data = await getCashflowTrend(days)
  res.json(data ?? { error: 'Gagal ambil data' })
})

router.get('/analysis/hpp/:id', async (req, res) => {
  const data = await getHPP(req.params.id)
  res.json(data ?? { error: 'Varian tidak ditemukan' })
})

router.get('/analysis/hpp', async (req, res) => {
  const data = await getAllHPP()
  res.json(data)
})

router.get('/analysis/ratios', async (req, res) => {
  const data = await getFinancialRatios()
  res.json(data ?? { error: 'Gagal ambil data' })
})

router.get('/insights', async (req, res) => {
  const data = await getStrategicInsights()
  res.json(data)
})

router.get('/forecast/revenue', async (req, res) => {
  const data = await simpleForecast()
  res.json(data ?? { error: 'Data belum cukup untuk forecast' })
})

router.get('/forecast/advanced', async (req, res) => {
  const data = await advancedForecast()
  res.json(data ?? { error: 'Data belum cukup untuk forecast' })
})

router.get('/anomaly', async (req, res) => {
  const data = await detectAnomalies()
  res.json(data)
})

router.get('/anomaly/ml', async (req, res) => {
  const data = await detectAnomaliesML()
  res.json(data)
})

router.get('/inventory', async (req, res) => {
  const data = await getInventoryStatus()
  res.json(data ?? { error: 'Gagal ambil data' })
})

router.get('/reorder', async (req, res) => {
  const data = await getReorderRecommendations()
  res.json(data)
})

router.get('/waste', async (req, res) => {
  const data = await detectWaste()
  res.json(data)
})

router.get('/warnings', async (req, res) => {
  const [anomalies, insights, waste] = await Promise.all([
    detectAnomalies(),
    getStrategicInsights(),
    detectWaste(),
  ])
  res.json({ anomalies, insights, waste })
})

router.get('/report/:type', async (req, res) => {
  const { type } = req.params
  const { format = 'xlsx', startDate, endDate } = req.query
  
  const result = await generateReport({ type, format, startDate, endDate })
  
  if (result.error) {
    return res.status(400).json({ error: result.error })
  }
  
  res.setHeader('Content-Type', result.contentType)
  res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`)
  res.send(result.buffer)
})

export default router
