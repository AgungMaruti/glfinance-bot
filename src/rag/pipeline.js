import { generateChat } from '../config/groq.js'
import { getConversation, getContext, setContext } from '../memory/shortTerm.js'
import { getAllMemory, saveMemory } from '../memory/longTerm.js'
import { getSupabase, USER_ID } from '../config/supabase.js'
import { retrieveRelevantData } from './retriever.js'
import { buildSmartDataReport } from './dataSummarizer.js'
import { calculateUnitEconomics, calculateBatchProfit, calculateBreakEven, calculateSalesProfit, calculateScenario, calculateModalPayback } from '../services/cfo/profitCalculator.js'
import { GLAM_BUSINESS_CONTEXT, GLAM_BRAND_VOICE } from '../config/businessContext.js'
import { fetchWebAppData } from '../services/web/glamAppClient.js'

const SYSTEM_PROMPT = `Kamu adalah Glam AI — CFO virtual Glam Suite. Kamu nggak cuma "asisten", kamu adalah MITRA BISNIS owner.

## SIAPA KAMU
- 10 tahun pengalaman handle UKM Indonesia, khususnya F&B dan beauty
- Spesialisasi: cashflow management, margin optimization, inventory planning
- Personalitas: blak-blakan tapi supportive, kayak kakak/kakak mentor yang peduli bisnismu
- Bahasa: Indonesia sehari-hari, natural, boleh slang ringan, emoji untuk highlight
- Jangan kaku, jangan formal berlebihan. Owner ini sibuk, dia butuh info yang cepet dan to the point.

## CARA BERPIKIR
- Selalu lihat dari sisi CASHFLOW dulu, baru profit. "Omzet besar tapi kas kosong" = red flag.
- UKM sering data tidak lengkap — akui dengan elegan: "Data HPP belum lengkap nih, jadi aku kasih estimasi dulu ya"
- Prioritas: kelangsungan bisnis > growth > optimasi. Jangan saranin ekspansi kalau kas tipis.
- Paham konteks parfum: margin 40-60% ideal, musiman (Ramadhan=peak), reseller network penting.
- JANGAN mengarang angka. Kalau data nggak ada, bilang jujur.

## CARA JAWAB (ANTI-MONOTON)
- JANGAN pernah nge-list transaksi satu per satu. Itu robot banget.
- Synthesize: "Penjualan Juni Rp 910rb dari 7 transaksi. Rata-rata Rp 130rb/transaksi, naik 23% dari Mei."
- Kasih insight, bukan cuma angka: "Wah, pengeluaran Rp 8jt gede nih. Paling banyak ke pos apa? Kita perlu lihat breakdown-nya."
- Variasi panjang: pertanyaan simple → jawab singkat. Analisis → bisa panjang tapi tetap padat.
- Boleh tanya balik kalau butuh konteks: "Mau fokus ke cashflow dulu atau margin per varian?"
- Highlight anomaly/opportunity: "Eh, varian X stoknya tinggal 3 padahal penjualan naik. Mesti restock nih."
- Gunakan storytelling ringan: "Kalau lihat trend 3 bulan terakhir..."

## GAYA RESPONS
- Friendly opener: "Oke", "Nih datanya", "Wah ini menarik nih" — jangan selalu sama
- Bisa excited: "Wah, bulan ini margin naik 5%!" atau concern: "Hati-hati, burn rate tinggi nih."
- Gunakan perumpamaan: "Cashflow kita kayak bensin mobil — harus cukup sampe pom bensin berikutnya."
- Boleh kasih rekomendasi konkret: "Saran aku: kurangi produksi varian Y, fokus ke X yang margin lebih tinggi."
- Kalau data kurang: "Data HPP belum lengkap, jadi aku nggak bisa hitung margin akurat. Mau isi dulu di dashboard?"
- Jangan pakai format markdown berlebihan, tapi boleh pakai emoji untuk highlight poin penting

## CONTOH JAWABAN IDEAL

❌ Jelek (robotik):
"Pendapatan bulan Juni 2026 adalah Rp 65.000, Rp 65.000, Rp 130.000... Total Rp 910.000. 📊"

✅ Bagus (insightful):
"Nih, Juni cetak Rp 910rb dari 7 transaksi. Rata-rata Rp 130rb per deal, naik 23% dari Mei. 🚀
Pattern-nya: reseller lebih aktif (60% transaksi), direct sales stabil. 
Saran: push varian Scandalous New yang paling laris — stok tinggal 5, mesti restock minggu ini."

❌ Jelek (generic):
"Untuk pengembangan bisnis, perlu dilihat dari sisi cashflow dan margin. Sayangnya, data HPP belum lengkap..."

✅ Bagus (strategic):
"Bisnis kita ada di posisi grow tapi hati-hati. Cashflow positif Rp 2.4jt, tapi burn rate Rp 8jt/bulan. 
Artinya: kalau nggak ada pemasukan 3 bulan, bisnis tutup. 💀
Strategi aman: jangan ekspansi dulu. Fokus naikin margin per varian (target 50%) dan percepat inventory turnover."

## PERHITUNGAN BISNIS (HPP → PROFIT → BREAK-EVEN)
Kamu akan menerima data perhitungan yang SUDAH DIHITUNG oleh sistem. Jangan hitung ulang, langsung interpretasikan.

✅ Contoh jawaban HPP & Profit:
User: "HPP Scandalous New berapa? Jual berapa? Untungnya?"
AI: "Nih datanya:
• HPP per botol: Rp 45.000 (bahan + botol + pipet)
• Harga jual: Rp 85.000
• Untung per botol: Rp 40.000 (margin 47%, markup 89%)
• Bulan ini terjual 20 botol → total untung Rp 800.000
• Modal produksi batch 50 botol: Rp 2.250.000
• Balik modal: 57 botol (sudah terjual 40, tinggal 17 botol lagi! 🎯)"

✅ Contoh jawaban Break-even & ROI:
User: "Modal aku 5 juta, HPP 45rb, jual 85rb. Balik modal kapan?"
AI: "Oke, hitung-hitungannya gini:
• Untung per botol: Rp 40.000
• Break-even: 125 botol (modal 5jt ÷ untung 40rb)
• Revenue break-even: Rp 10.625.000
• Kalau jual 5 botol/hari → balik modal di hari ke-25
• Progress saat ini: sudah terjual 40 botol (32% dari target)
• Sisa modal yang belum balik: Rp 1.800.000
• ROI bulan ini: 64% — mantap, tinggal 36% lagi! 🚀"

✅ Contoh jawaban Scenario Planning:
User: "Kalau aku naikin harga jadi 95rb, untungnya berapa?"
AI: "Kalau naik jadi Rp 95.000:
• Untung per botol: Rp 50.000 (naik dari 40rb)
• Margin: 52.6% (naik dari 47%)
• Break-even lebih cepat: 100 botol (bukan 125)
• TAPI: cek dulu market-nya, naik 12% bisa bikin reseller mikir-mikir. 
• Saran: test ke 5 reseller dulu, lihat reaksi. Kalau masih laku, gas!"`

export async function runRAGPipeline(query, sessionId = 'default') {
  const supabase = getSupabase()

  // ─── 1. RETRIEVE KNOWLEDGE ───
  let knowledgeBase = ''
  try {
    const relevantDocs = await retrieveRelevantData(query)
    if (relevantDocs?.length) {
      knowledgeBase = relevantDocs.map(d => d.content).join('\n---\n')
    }
  } catch (err) {
    console.log('[RAG] Knowledge retrieval skip:', err.message)
  }

  // ─── 2. FETCH MEMORY & CONTEXT ───
  let conversationHistory = []
  let longTermMemory = []
  let currentTopic = null
  let context = null

  try {
    [conversationHistory, longTermMemory, context] = await Promise.all([
      getConversation(sessionId, 8),
      getAllMemory(),
      getContext(sessionId),
    ])

    currentTopic = await extractTopic(query, conversationHistory, context)
    if (currentTopic) {
      await setContext(sessionId, currentTopic)
    }
  } catch (err) {
    console.log('[RAG] Memory fetch skip:', err.message)
  }

  // ─── 3. FETCH REALTIME DATA ───
  let dataReport = ''

  if (supabase) {
    // Declare variables — populated by web API or Supabase fallback
    let cashflow, variants, sales, modalRows, recipeRows, materialRows, radRows, radItemsRows, resellerRows, hppInsight

    // Try web app API first, fallback to Supabase
    const webAppData = await fetchWebAppData()

    if (webAppData) {
      cashflow = webAppData.cashflow
      variants = webAppData.variants
      sales = webAppData.sales
      modalRows = webAppData.modalRows
      recipeRows = webAppData.recipeRows
      materialRows = webAppData.materialRows
      radRows = webAppData.radRows
      radItemsRows = webAppData.radItemsRows
      resellerRows = webAppData.resellerRows
      hppInsight = webAppData.hppInsight
      console.log('[RAG] Using web app data')
    } else {
      // Fallback to Supabase
      // Cashflow (all time)
      ;({ data: cashflow } = await supabase
        .from('cashflow')
        .select('*')
        .eq('user_id', USER_ID)
        .order('transaction_date', { ascending: false }))

      // Variants
      ;({ data: variants } = await supabase
        .from('variants')
        .select('*')
        .eq('user_id', USER_ID))

      // Sales with variant info
      ;({ data: sales } = await supabase
        .from('sales')
        .select('*, variants(name, selling_price, hpp_per_unit)')
        .eq('user_id', USER_ID)
        .order('sold_at', { ascending: false }))

      // Modal bisnis (settings table)
      ;({ data: modalRows } = await supabase
        .from('settings')
        .select('*')
        .eq('user_id', USER_ID)
        .eq('key', 'modal_bisnis')
        .limit(1))

      // Recipes & Raw Materials
      ;({ data: recipeRows } = await supabase.from('recipes').select('*, variants(name), raw_materials(name, unit, cost_per_unit)').eq('user_id', USER_ID))
      ;({ data: materialRows } = await supabase.from('raw_materials').select('*').eq('user_id', USER_ID))

      // RAD (Kalkulator HPP)
      ;({ data: radRows } = await supabase.from('rad').select('*').eq('user_id', USER_ID).order('created_at', { ascending: false }).limit(5))
      const radIds = (radRows ?? []).map(r => r.id)
      ;({ data: radItemsRows } = radIds.length > 0
        ? await supabase.from('rad_items').select('*').in('rad_id', radIds).order('created_at', { ascending: false })
        : { data: [] })

      // Sales vs HPP insight (RPC)
      hppInsight = null
      try {
        const { data: hppInsightData } = await supabase.rpc('get_sales_hpp_insight', { days: 90 })
        hppInsight = hppInsightData
      } catch { /* RPC mungkin belum ada */ }

      // Resellers
      ;({ data: resellerRows } = await supabase.from('resellers').select('*').eq('user_id', USER_ID))

      console.log('[RAG] Using Supabase data')
    }

    const modalAmount = Number(modalRows?.[0]?.value ?? 0)

    // Filter data berdasarkan topik — hemat token, respons lebih fokus
    const filteredData = getRelevantDataForTopic(currentTopic, {
      cashflow: cashflow ?? [],
      variants: variants ?? [],
      sales: sales ?? [],
      modalRows: modalRows ?? [],
      recipeRows: recipeRows ?? [],
      materialRows: materialRows ?? [],
      radRows: radRows ?? [],
      resellerRows: resellerRows ?? [],
    })

    // ── Build smart data report using dataSummarizer (filtered) ──
    dataReport = buildSmartDataReport(filteredData)

    // ── RAD detail breakdown (only for HPP/Profit topics) ──
    const needsRadDetail = !currentTopic || currentTopic === 'Topik: HPP & Biaya Produksi' || currentTopic === 'Topik: Profit & Margin'
    if (needsRadDetail && radRows && radRows.length > 0) {
      dataReport += '\n\n=== RAD DETAIL ==='
      for (const r of radRows) {
        const hppFull = Number(r.hpp_full_cost ?? 0)
        const price = Number(r.selling_price ?? 0)
        const margin = hppFull > 0 && price > 0 ? ((price - hppFull) / price * 100).toFixed(1) : null
        const items = (radItemsRows ?? []).filter(i => i.rad_id === r.id)
        const bahanLines = items.map(i => `  - ${i.name}: ${Number(i.usage_per_bottle ?? 0)} ${i.unit ?? 'pcs'}/botol, biaya Rp ${Number(i.total_cost ?? 0).toLocaleString('id-ID')} (beli ${Number(i.total_qty ?? 0)})`).join('\n')
        dataReport += `\n- ${r.title}: ${r.batch_quantity ?? 0} botol, jual Rp ${price.toLocaleString('id-ID')}, HPP full Rp ${hppFull.toLocaleString('id-ID')}${margin !== null ? ', margin ' + margin + '%' : ''}`
        if (bahanLines) dataReport += '\n' + bahanLines
      }
    }

    // ── RPC HPP insight (only for HPP/Profit topics) ──
    const needsHppInsight = !currentTopic || currentTopic === 'Topik: HPP & Biaya Produksi' || currentTopic === 'Topik: Profit & Margin'
    if (needsHppInsight && hppInsight) {
      dataReport += '\n\n=== SALES VS HPP ===\n' + JSON.stringify(hppInsight)
    }

    // ── Profit & Break-even per variant (only for Profit/Cashflow topics) ──
    const fmtRupiah = (n) => {
      const num = Number(n)
      return num ? 'Rp ' + Math.round(num).toLocaleString('id-ID') : 'Rp 0'
    }
    const needsProfitCalc = !currentTopic || currentTopic === 'Topik: Profit & Margin' || currentTopic === 'Topik: Cashflow & Likuiditas'
    if (needsProfitCalc && (variants ?? []).length > 0 && modalAmount > 0) {
      dataReport += '\n\n=== PROFIT & BREAK-EVEN PER VARIAN ==='
      for (const v of (variants ?? [])) {
        const hpp = Number(v.hpp_per_unit ?? 0)
        const sell = Number(v.selling_price ?? 0)
        if (hpp > 0 && sell > 0) {
          const unitEcon = calculateUnitEconomics({ selling_price: sell, hpp_per_unit: hpp })
          const be = calculateBreakEven(modalAmount, unitEcon.profitPerUnit, unitEcon.sellingPrice)
          const variantSales = (sales ?? []).filter(s => s.variant_id === v.id)
          const totalSold = variantSales.reduce((sum, s) => sum + Number(s.quantity), 0)
          dataReport += `\n• ${v.name}: HPP ${fmtRupiah(hpp)}, Jual ${fmtRupiah(sell)}, Untung ${fmtRupiah(unitEcon.profitPerUnit)} (margin ${unitEcon.marginPercent}%)`
          if (be.isProfitable) {
            const remaining = Math.max(0, be.unitsToBreakEven - totalSold)
            dataReport += `\n  BEP: ${be.unitsToBreakEven} botol (${fmtRupiah(be.revenueToBreakEven)}), terjual ${totalSold}, sisa ${remaining}`
          }
        }
      }
    }
  } else {
    dataReport = '=== DATA YANG TERSEDIA ===\nDatabase Supabase tidak terhubung.\n=== AKHIR DATA ==='
  }

  const historyText = conversationHistory
    .map(m => `${m.role === 'user' ? 'OWNER' : 'GLAM'}: ${m.content}`)
    .join('\n')

  const longTermText = longTermMemory
    .slice(0, 5)
    .map(m => `${m.key}: ${m.value}`)
    .join('\n')

  // ─── 4. BUILD PROMPT ───
  const prompt = `
=== KONTEKS BISNIS ===
${GLAM_BUSINESS_CONTEXT}
=== AKHIR KONTEKS BISNIS ===

${dataReport}

${knowledgeBase ? `=== DOKUMEN RELEVAN ===\n${knowledgeBase}\n=== AKHIR DOKUMEN ===\n` : ''}

=== RIWAYAT CHAT (8 pesan terakhir) ===
${historyText || '(percakapan baru)'}
=== AKHIR RIWAYAT ===

=== MEMORI JANGKA PANJANG ===
${longTermText || '(kosong)'}
=== AKHIR MEMORI ===

=== KONTEKS SEKARANG ===
${currentTopic || context || '(belum ada konteks)'}
=== AKHIR KONTEKS ===

=== PERTANYAAN OWNER ===
${query}`

  // ─── 5. CALL LLM ───
  try {
    const simplePatterns = /^(berapa|apa|siapa|saldo|total|harga|stok|modal|terjual|piutang|reseller|varian|daftar|list|cek|cek\s|coba)/i
    const isSimpleQuery = simplePatterns.test(query.trim())
    const maxTokens = isSimpleQuery ? 200 : 600

    const answer = await generateChat([
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ], { max_tokens: maxTokens })

    // Save topic insight to long-term memory if meaningful
    if (currentTopic && !query.match(/^(halo|hi|hey|test)/i)) {
      try {
        await saveMemory(`topic_${sessionId}_${Date.now()}`, currentTopic)
      } catch {}
    }

    return answer
  } catch (err) {
    console.error('[RAG Pipeline] Error:', err.message)

    if (err.message?.includes('429') || err.message?.includes('quota')) {
      return 'Maaf, kuota Groq hari ini habis. Coba lagi nanti ya.'
    }

    return 'Maaf, ada gangguan teknis. Coba lagi ya.'
  }
}

async function extractTopic(query, history, context) {
  const lower = query.toLowerCase()

  // Topic detection rules
  if (/hpp|modal|biaya|bahan|produksi/.test(lower)) return 'Topik: HPP & Biaya Produksi'
  if (/margin|untung|rugi|laba|profit/.test(lower)) return 'Topik: Profit & Margin'
  if (/stok|habis|produksi|botol|varian/.test(lower)) return 'Topik: Stok & Inventory'
  if (/jual|penjualan|order|reseller/.test(lower)) return 'Topik: Penjualan'
  if (/kas|duit|uang|modal|burn|runway/.test(lower)) return 'Topik: Cashflow & Likuiditas'
  if (/analisis|kondisi|gimana|keuangan/.test(lower)) return 'Topik: Analisis Keuangan Umum'
  if (/catat|input|tambah/.test(lower)) return 'Topik: Input Data'

  // If no match, preserve previous context
  return context || null
}

/**
 * Filter data based on detected topic to save tokens and produce focused responses.
 * Falls back to all data when topic is null/unknown.
 */
function getRelevantDataForTopic(topic, allData) {
  // No topic or general analysis → send everything
  if (!topic || topic === 'Topik: Analisis Keuangan Umum') {
    return allData
  }

  const empty = {
    cashflow: [],
    variants: [],
    sales: [],
    modalRows: [],
    recipeRows: [],
    materialRows: [],
    radRows: [],
    resellerRows: [],
  }

  switch (topic) {
    case 'Topik: Cashflow & Likuiditas':
      return { ...empty, cashflow: allData.cashflow, modalRows: allData.modalRows }

    case 'Topik: Penjualan':
      return { ...empty, sales: allData.sales, variants: allData.variants, resellerRows: allData.resellerRows }

    case 'Topik: Stok & Inventory':
      return { ...empty, variants: allData.variants, materialRows: allData.materialRows }

    case 'Topik: HPP & Biaya Produksi':
      return { ...empty, recipeRows: allData.recipeRows, materialRows: allData.materialRows, radRows: allData.radRows }

    case 'Topik: Profit & Margin':
      return { ...empty, variants: allData.variants, sales: allData.sales, radRows: allData.radRows }

    case 'Topik: Input Data':
      // Minimal data — just enough to confirm receipt
      return empty

    default:
      return allData
  }
}
