/**
 * Data Summarizer Engine — Glam Suite CFO Bot
 *
 * Transforms raw Supabase data into concise, insightful summaries.
 * Each function returns a formatted string — NOT raw JSON.
 * All functions handle empty / null / undefined data gracefully.
 *
 * @module dataSummarizer
 */

// ─── Helpers ──────────────────────────────────────────────

/** Format number as Rupiah */
const fmt = (n) => {
  const num = Number(n)
  if (!num || isNaN(num)) return 'Rp 0'
  return 'Rp ' + Math.round(num).toLocaleString('id-ID')
}

/** Percentage (null when total is zero) */
const pct = (part, total) => {
  if (!total || total === 0) return null
  return Math.round((part / total) * 100)
}

/** Extract YYYY-MM-DD from ISO string */
const ymd = (dateStr) => {
  if (!dateStr) return '-'
  return dateStr.split('T')[0]
}

/** Extract YYYY-MM key for monthly grouping */
const monthKey = (dateStr) => {
  const d = ymd(dateStr)
  return d === '-' ? null : d.substring(0, 7)
}

/** Human-readable month label from YYYY-MM */
const monthLabel = (key) => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
                   'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
  const [year, m] = key.split('-')
  return `${months[parseInt(m) - 1]} ${year}`
}

/** Filter out rows with invalid/missing dates (1970 epoch) */
const validRows = (rows, dateField = 'transaction_date') =>
  (rows ?? []).filter(r => {
    const d = ymd(r[dateField])
    return d !== '-' && !d.startsWith('1970')
  })

// ─── 1. summarizeCashflow ─────────────────────────────────

/**
 * Summarize cashflow data into financial insights: net position,
 * monthly trends, top income/expense categories, burn rate, runway.
 *
 * @param {Array<{type:string, amount:number, category:string,
 *   transaction_date:string, description?:string}>} cashflow
 *   - Raw cashflow rows from Supabase.
 * @returns {string} Formatted cashflow insight text.
 */
export function summarizeCashflow(cashflow) {
  const rows = validRows(cashflow)
  if (!rows.length) return '📊 Belum ada data cashflow tercatat.'

  const income   = rows.filter(t => t.type === 'income')
  const expense  = rows.filter(t => t.type === 'expense')
  const totalIn  = income.reduce((s, t) => s + Number(t.amount), 0)
  const totalOut = expense.reduce((s, t) => s + Number(t.amount), 0)
  const net      = totalIn - totalOut

  // ── Monthly aggregation ──
  const byMonth = {}
  for (const t of rows) {
    const mk = monthKey(t.transaction_date)
    if (!mk) continue
    if (!byMonth[mk]) byMonth[mk] = { in: 0, out: 0, count: 0 }
    if (t.type === 'income') byMonth[mk].in += Number(t.amount)
    else byMonth[mk].out += Number(t.amount)
    byMonth[mk].count++
  }
  const sortedMonths = Object.keys(byMonth).sort()
  const latest = sortedMonths[sortedMonths.length - 1]
  const prev   = sortedMonths[sortedMonths.length - 2]

  // ── Category breakdown ──
  const byCat = {}
  for (const t of rows) {
    const cat = t.category ?? 'uncategorized'
    if (!byCat[cat]) byCat[cat] = { in: 0, out: 0 }
    if (t.type === 'income') byCat[cat].in += Number(t.amount)
    else byCat[cat].out += Number(t.amount)
  }

  const topInCats = Object.entries(byCat)
    .filter(([, v]) => v.in > 0)
    .sort((a, b) => b[1].in - a[1].in)
    .slice(0, 3)

  const topOutCats = Object.entries(byCat)
    .filter(([, v]) => v.out > 0)
    .sort((a, b) => b[1].out - a[1].out)
    .slice(0, 3)

  // ── Burn rate & runway ──
  const monthCount   = sortedMonths.length || 1
  const avgMonthlyOut = totalOut / monthCount
  const runwayMonths  = avgMonthlyOut > 0 ? Math.floor(net / avgMonthlyOut) : null

  // ── Trend line ──
  let trend = ''
  if (latest && prev) {
    const prevIn  = byMonth[prev].in
    const prevOut = byMonth[prev].out
    const currIn  = byMonth[latest].in
    const currOut = byMonth[latest].out
    const inChg   = prevIn  > 0 ? pct(currIn  - prevIn,  prevIn)  : null
    const outChg  = prevOut > 0 ? pct(currOut - prevOut, prevOut) : null
    if (inChg !== null && outChg !== null) {
      trend = `\n📈 Tren ${monthLabel(latest)} vs ${monthLabel(prev)}: Pemasukan ${inChg >= 0 ? '+' : ''}${inChg}%, Pengeluaran ${outChg >= 0 ? '+' : ''}${outChg}%`
    }
  }

  // ── Build output ──
  const lines = []
  lines.push('📊 Ringkasan Cashflow:')
  lines.push(`• Total Pemasukan: ${fmt(totalIn)} (${income.length} transaksi)`)
  lines.push(`• Total Pengeluaran: ${fmt(totalOut)} (${expense.length} transaksi)`)
  lines.push(`• Net: ${net < 0 ? '-' : ''}${fmt(Math.abs(net))} ${net >= 0 ? '✅' : '⚠️'}`)
  if (avgMonthlyOut > 0) lines.push(`• Burn Rate: ~${fmt(avgMonthlyOut)}/bulan`)
  if (runwayMonths !== null && runwayMonths >= 0)
    lines.push(`• Runway: ${runwayMonths} bulan dengan saldo saat ini`)
  if (trend) lines.push(trend)
  if (topInCats.length)
    lines.push(`• Pemasukan terbesar: ${topInCats.map(([c, v]) => `${c} ${fmt(v.in)}`).join(', ')}`)
  if (topOutCats.length)
    lines.push(`• Pengeluaran terbesar: ${topOutCats.map(([c, v]) => `${c} ${fmt(v.out)}`).join(', ')}`)

  // ── Warnings ──
  if (net < 0) lines.push('⚠️ Net negatif — pengeluaran melebihi pemasukan.')
  if (runwayMonths !== null && runwayMonths >= 0 && runwayMonths < 3)
    lines.push('⚠️ Runway < 3 bulan — risiko kas menipis.')

  return lines.join('\n')
}

// ─── 2. summarizeSales ────────────────────────────────────

/**
 * Summarize sales data: total revenue, top products, monthly
 * trend, average transaction value, profit visibility.
 *
 * @param {Array<{variant_id:number, quantity:number, unit_price:number,
 *   sold_at:string, variants?:{name:string, selling_price:number,
 *   hpp_per_unit:number}}>} sales - Sales rows from Supabase.
 * @param {Array<{name:string, selling_price:number, hpp_per_unit:number,
 *   stock_own:number, stock_reseller:number}>} [variants=[]]
 *   - Variant master data for name/HPP lookup.
 * @returns {string} Formatted sales insight text.
 */
export function summarizeSales(sales, variants = []) {
  const rows = validRows(sales, 'sold_at')
  if (!rows.length) return '📦 Belum ada data penjualan tercatat.'

  const variantMap = {}
  for (const v of (variants ?? [])) variantMap[v.name ?? `id_${v.id}`] = v

  // ── Aggregates ──
  let totalRevenue = 0
  let totalQty     = 0
  let profitTotal  = 0
  let profitCount  = 0  // transactions with known HPP
  const byVariant  = {} // name → { qty, revenue, profit }

  const byMonth = {}

  for (const s of rows) {
    const qty   = Number(s.quantity ?? 0)
    const price = Number(s.unit_price ?? s.variants?.selling_price ?? 0)
    const rev   = qty * price
    const name  = s.variants?.name ?? '-'

    totalRevenue += rev
    totalQty     += qty

    // Profit when HPP known
    const hpp = Number(s.variants?.hpp_per_unit ?? 0)
    if (hpp > 0) {
      profitTotal += (price - hpp) * qty
      profitCount++
    }

    // Per variant
    if (!byVariant[name]) byVariant[name] = { qty: 0, revenue: 0, profit: 0 }
    byVariant[name].qty     += qty
    byVariant[name].revenue += rev
    if (hpp > 0) byVariant[name].profit += (price - hpp) * qty

    // Per month
    const mk = monthKey(s.sold_at)
    if (mk) {
      if (!byMonth[mk]) byMonth[mk] = { revenue: 0, qty: 0, count: 0 }
      byMonth[mk].revenue += rev
      byMonth[mk].qty     += qty
      byMonth[mk].count++
    }
  }

  const sortedMonths = Object.keys(byMonth).sort()
  const latestM = sortedMonths[sortedMonths.length - 1]
  const prevM   = sortedMonths[sortedMonths.length - 2]

  const avgPerTx = rows.length > 0 ? totalRevenue / rows.length : 0
  const avgProfitMargin = profitCount > 0
    ? pct(profitTotal, rows.filter(s => {
        const hpp = Number(s.variants?.hpp_per_unit ?? 0)
        return hpp > 0
      }).reduce((sum, s) => {
        const qty = Number(s.quantity ?? 0)
        const price = Number(s.unit_price ?? s.variants?.selling_price ?? 0)
        return sum + (qty * price)
      }, 0))
    : null

  // ── Top products ──
  const topProducts = Object.entries(byVariant)
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, 3)

  // ── Trend ──
  let trend = ''
  if (latestM && prevM) {
    const revChg = byMonth[prevM].revenue > 0
      ? pct(byMonth[latestM].revenue - byMonth[prevM].revenue, byMonth[prevM].revenue)
      : null
    if (revChg !== null) {
      trend = `\n📈 Tren: ${monthLabel(latestM)} ${revChg >= 0 ? '+' : ''}${revChg}% vs ${monthLabel(prevM)}`
    }
  }

  const lines = []
  lines.push(`📦 Ringkasan Penjualan:`)
  lines.push(`• Total: ${fmt(totalRevenue)} (${totalQty} botol, ${rows.length} transaksi)`)
  lines.push(`• Rata-rata/transaksi: ${fmt(avgPerTx)}`)
  if (avgProfitMargin !== null)
    lines.push(`• Margin profit rata-rata: ~${avgProfitMargin}% (${profitCount}/${rows.length} transaksi punya HPP)`)
  if (trend) lines.push(trend)
  if (topProducts.length) {
    lines.push(`• Produk terlaris: ${topProducts.map(([n, v]) =>
      `${n} (${v.qty} botol, ${fmt(v.revenue)}${v.profit > 0 ? `, profit ${fmt(v.profit)}` : ''})`
    ).join(', ')}`)
  }
  if (latestM) {
    lines.push(`• ${monthLabel(latestM)}: ${fmt(byMonth[latestM].revenue)} dari ${byMonth[latestM].count} transaksi`)
  }

  return lines.join('\n')
}

// ─── 3. summarizeInventory ────────────────────────────────

/**
 * Summarize inventory health: variant stock, stock value,
 * low-stock warnings, raw material status, min-stock alerts.
 *
 * @param {Array<{name:string, selling_price:number, hpp_per_unit:number,
 *   stock_own:number, stock_reseller:number}>} [variants=[]]
 *   - Perfume variant master rows.
 * @param {Array<{name:string, stock:number, unit:string,
 *   cost_per_unit:number, min_stock:number}>} [materials=[]]
 *   - Raw material rows.
 * @returns {string} Formatted inventory insight text.
 */
export function summarizeInventory(variants = [], materials = []) {
  const vars = variants ?? []
  const mats = materials ?? []

  if (!vars.length && !mats.length) return '📋 Belum ada data inventaris (varian & bahan baku).'

  const lines = []
  lines.push('📋 Status Inventaris:')

  // ── Variant stock ──
  if (vars.length) {
    let totalStockOwn     = 0
    let totalStockReseller = 0
    let totalStockValue   = 0
    let hppKnown          = 0
    const lowStock = []
    const stocked  = []   // variants with stock > 0

    for (const v of vars) {
      const own = Number(v.stock_own ?? 0)
      const res = Number(v.stock_reseller ?? 0)
      totalStockOwn      += own
      totalStockReseller += res
      const hpp = Number(v.hpp_per_unit ?? 0)
      if (hpp > 0) {
        totalStockValue += own * hpp
        hppKnown++
      }
      if (own === 0 && res === 0) lowStock.push(v.name)
      else if (own > 0) stocked.push({ name: v.name, own, res, hpp })
    }

    lines.push(`  Varian Parfum (${vars.length}):`)
    lines.push(`  • Stok gudang: ${totalStockOwn} botol, stok reseller: ${totalStockReseller} botol`)
    if (hppKnown > 0)
      lines.push(`  • Nilai stok gudang (HPP): ${fmt(totalStockValue)} (${hppKnown} varian)`)

    // Low stock
    if (lowStock.length && lowStock.length === vars.length) {
      lines.push(`  • ⚠️ Semua varian stok kosong.`)
    } else if (lowStock.length) {
      lines.push(`  • ⚠️ Stok habis: ${lowStock.join(', ')}`)
    }

    // Stock distribution
    if (stocked.length) {
      const top = stocked.sort((a, b) => b.own - a.own).slice(0, 3)
      lines.push(`  • Stok terbanyak: ${top.map(s => `${s.name} (${s.own} gudang + ${s.res} reseller)`).join(', ')}`)
    }
  }

  // ── Raw materials ──
  if (mats.length) {
    let belowMin = []
    let totalMatValue = 0

    for (const m of mats) {
      const stock = Number(m.stock ?? 0)
      const cost  = Number(m.cost_per_unit ?? 0)
      const min   = Number(m.min_stock ?? 0)
      totalMatValue += stock * cost
      if (min > 0 && stock < min) belowMin.push(`${m.name} (stok ${stock} < min ${min} ${m.unit ?? ''})`)
    }

    lines.push(`  Bahan Baku (${mats.length}):`)
    lines.push(`  • Total nilai bahan: ${fmt(totalMatValue)}`)
    if (belowMin.length) {
      lines.push(`  • ⚠️ Di bawah min stok: ${belowMin.join(', ')}`)
    } else {
      lines.push(`  • ✅ Semua bahan di atas batas minimum.`)
    }
  }

  return lines.join('\n')
}

// ─── 4. summarizeBusinessHealth ───────────────────────────

/**
 * Holistic business health assessment combining cashflow, sales,
 * inventory, and modal data. Evaluates profitability, cash adequacy,
 * stock health, and data completeness — returns a risk-weighted score.
 *
 * @param {object} args
 * @param {Array} args.cashflow  - Cashflow rows.
 * @param {Array} args.sales     - Sales rows.
 * @param {Array} args.variants  - Variant master rows.
 * @param {Array} args.materials  - Raw material rows.
 * @param {Array} args.modalRows  - Settings rows for modal_bisnis.
 * @returns {string} Formatted health assessment text.
 */
export function summarizeBusinessHealth({
  cashflow  = [],
  sales     = [],
  variants  = [],
  materials = [],
  modalRows = []
} = {}) {
  const lines = []
  lines.push('🏥 Cek Kesehatan Bisnis:')

  // ── 1. Modal ──
  const modal = Number((modalRows ?? [])[0]?.value ?? 0)
  if (modal === 0) {
    lines.push('• ⚠️ Modal bisnis belum diisi — tidak bisa hitung ROI.')
  } else {
    lines.push(`• Modal awal: ${fmt(modal)}`)
  }

  // ── 2. Cashflow health ──
  const cfRows     = validRows(cashflow)
  const totalIn    = cfRows.filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0)
  const totalOut   = cfRows.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0)
  const netCf      = totalIn - totalOut

  if (cfRows.length) {
    const cfRatio = totalIn > 0 ? pct(totalOut, totalIn) : null
    lines.push(`• Cashflow: ${netCf >= 0 ? '✅ surplus' : '⚠️ defisit'} (in/out ratio: ${cfRatio ?? '?'}%)`)
  } else {
    lines.push('• ⚠️ Belum ada data cashflow.')
  }

  // ── 3. Profitability ──
  const sRows = validRows(sales, 'sold_at')
  let profitSum = 0
  let profitTx  = 0
  for (const s of sRows) {
    const hpp = Number(s.variants?.hpp_per_unit ?? 0)
    if (hpp > 0) {
      const qty   = Number(s.quantity ?? 0)
      const price = Number(s.unit_price ?? s.variants?.selling_price ?? 0)
      profitSum += (price - hpp) * qty
      profitTx++
    }
  }
  if (profitTx > 0) {
    lines.push(`• Profit tercatat: ${fmt(profitSum)} (dari ${profitTx}/${sRows.length} transaksi yang punya HPP)`)
  } else if (sRows.length > 0) {
    lines.push('• ⚠️ HPP belum diisi — profit tidak bisa dihitung.')
  } else {
    lines.push('• ⚠️ Belum ada data penjualan.')
  }

  // ── 4. Stock health ──
  const vars = variants ?? []
  const outOfStock = vars.filter(v => (Number(v.stock_own ?? 0) + Number(v.stock_reseller ?? 0)) === 0)
  if (vars.length > 0 && outOfStock.length === 0) {
    lines.push('• Stok: ✅ Semua varian tersedia.')
  } else if (outOfStock.length === vars.length && vars.length > 0) {
    lines.push('• Stok: 🔴 Semua varian HABIS — tidak bisa jualan.')
  } else if (outOfStock.length > 0) {
    lines.push(`• Stok: ⚠️ ${outOfStock.length} varian habis (${outOfStock.map(v => v.name).join(', ')})`)
  }

  // ── 5. Data completeness ──
  const missing = []
  if (!cfRows.length)                    missing.push('cashflow')
  if (!sRows.length)                      missing.push('penjualan')
  if (!vars.length)                       missing.push('varian')
  if (!(materials ?? []).length)          missing.push('bahan baku')
  if (modal === 0)                        missing.push('modal')
  const hppKnown = vars.filter(v => Number(v.hpp_per_unit) > 0).length
  if (vars.length > 0 && hppKnown === 0)  missing.push('HPP varian')

  if (missing.length === 0) {
    lines.push('• Data: ✅ Lengkap — semua data tersedia untuk analisis penuh.')
  } else {
    lines.push(`• Data: ⚠️ Belum lengkap (${missing.join(', ')})`)
  }

  // ── 6. Overall verdict ──
  const issues = []
  if (netCf < 0)            issues.push('cashflow negatif')
  if (outOfStock.length > 0) issues.push('stok kosong')
  if (modal === 0)          issues.push('modal belum diisi')
  if (missing.length >= 3)  issues.push('data sangat tidak lengkap')

  if (issues.length === 0) {
    lines.push('• Verdict: ✅ Bisnis dalam kondisi sehat berdasarkan data yang ada.')
  } else if (issues.length <= 2) {
    lines.push(`• Verdict: ⚠️ Perlu perhatian — ${issues.join(', ')}.`)
  } else {
    lines.push(`• Verdict: 🔴 Risiko tinggi — ${issues.join(', ')}. Segera benahi.`)
  }

  return lines.join('\n')
}

// ─── 5. buildSmartDataReport ──────────────────────────────

/**
 * Build a comprehensive smart data report by combining all
 * individual summaries into a single, high-density report
 * suitable as AI context injection.
 *
 * @param {object} args
 * @param {Array} args.cashflow     - Cashflow rows.
 * @param {Array} args.variants     - Variant master rows.
 * @param {Array} args.sales        - Sales rows.
 * @param {Array} [args.modalRows]  - Settings modal_bisnis row.
 * @param {Array} [args.recipeRows] - Recipe rows.
 * @param {Array} [args.materialRows] - Raw material rows.
 * @param {Array} [args.radRows]    - RAD HPP batch rows.
 * @param {Array} [args.resellerRows] - Reseller master rows.
 * @returns {string} Full formatted smart report.
 */
export function buildSmartDataReport({
  cashflow     = [],
  variants     = [],
  sales        = [],
  modalRows    = [],
  recipeRows   = [],
  materialRows = [],
  radRows      = [],
  resellerRows = []
} = {}) {
  const lines = []
  const now = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
  })

  lines.push(`=== SMART DATA REPORT — ${now} ===\n`)

  // ── Cashflow ──
  lines.push(summarizeCashflow(cashflow))
  lines.push('')

  // ── Sales ──
  lines.push(summarizeSales(sales, variants))
  lines.push('')

  // ── Inventory ──
  lines.push(summarizeInventory(variants, materialRows))
  lines.push('')

  // ── Business health ──
  lines.push(summarizeBusinessHealth({ cashflow, sales, variants, materials: materialRows, modalRows }))
  lines.push('')

  // ── Quick stats ──
  lines.push('─── Data snapshot ───')
  lines.push(`• ${(variants ?? []).length} varian parfum terdaftar`)
  lines.push(`• ${(recipeRows ?? []).length} resep tercatat`)
  lines.push(`• ${(materialRows ?? []).length} bahan baku`)
  lines.push(`• ${(resellerRows ?? []).length} reseller`)
  lines.push(`• ${(radRows ?? []).length} kalkulasi HPP batch (RAD)`)

  // ── Missing data callouts ──
  const missing = []
  if (!(modalRows ?? []).length || Number(modalRows?.[0]?.value ?? 0) === 0)
    missing.push('Modal bisnis belum diisi')
  if (!(recipeRows ?? []).length)
    missing.push('Resep bahan baku kosong')
  if (!(materialRows ?? []).length)
    missing.push('Daftar bahan baku kosong')
  const varsWithHpp = (variants ?? []).filter(v => Number(v.hpp_per_unit) > 0)
  const radWithHpp  = (radRows ?? []).filter(r => Number(r.hpp_full_cost) > 0 || Number(r.hpp_bahan) > 0)
  if (varsWithHpp.length === 0 && radWithHpp.length === 0)
    missing.push('HPP kosong (variants & RAD)')
  if (!(radRows ?? []).length)
    missing.push('Kalkulator HPP batch (RAD) kosong')
  if (!(resellerRows ?? []).length)
    missing.push('Daftar reseller kosong')

  if (missing.length) {
    lines.push('')
    lines.push('⚠️ Data belum lengkap:')
    for (const m of missing) lines.push(`  - ${m}`)
  }

  lines.push('')
  lines.push('=== AKHIR SMART REPORT ===')

  return lines.join('\n')
}
