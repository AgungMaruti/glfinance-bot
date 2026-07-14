import { getBot, sendMessage } from './bot.js'
import { runRAGPipeline } from '../rag/pipeline.js'
import { addMessage, getContext, setContext } from '../memory/shortTerm.js'
import { saveMemory } from '../memory/longTerm.js'
import { addCashflow, addSale, addProduction, updateVariantPrice, updateVariantHPP, updateVariantStock, addOrUpdateModal } from '../services/input.js'
import { reconcile } from '../services/reconciliation.js'
import { getSupabase, USER_ID } from '../config/supabase.js'
import XLSX from 'xlsx'
import path from 'path'
import fs from 'fs'
import os from 'os'

const INPUT_KEYWORDS = ['catat', 'tambah', 'input', 'jual', 'terjual', 'produksi', 'produk']

const OFF_TOPIC_KEYWORDS = [
  'cuaca', 'politik', 'film', 'lagu', 'musik', 'berita', 'bola', 'sepak',
  'siapa presiden', 'resep', 'masak', 'cinta', 'pacar', 'nikah', 'facebook',
  'instagram', 'tiktok', 'youtube', 'game', 'pubg', 'mobile legend',
  'trump', 'prabowo', 'jokowi', 'gempa', 'tsunami', 'war', 'russia',
  'palestin', 'israel', 'chatgpt', 'openai', 'wanita', 'pria', 'gombal'
]

function detectIntent(text) {
  const lower = text.toLowerCase()
  const hasInputKeyword = INPUT_KEYWORDS.some(k => lower.startsWith(k))
  return hasInputKeyword ? 'input' : 'ask'
}

function isOffTopic(text) {
  const lower = text.toLowerCase()
  return OFF_TOPIC_KEYWORDS.some(k => lower.includes(k))
}

async function handleInput(text) {
  const lower = text.toLowerCase()

  // Cashflow: "catat pemasukan Rp 500.000 jualan reseller"
  const cashflowMatch = lower.match(/(?:catat|tambah|input)\s*(pemasukan|income|pendapatan|pengeluaran|expense|biaya|modal)\s*(?:rp\s*)?([\d.,]+)\s*(.*)/i)
  if (cashflowMatch) {
    const type = /pemasukan|income|pendapatan|modal/i.test(cashflowMatch[1]) ? 'income' : 'expense'
    const amount = parseFloat(cashflowMatch[2].replace(/\./g, ''))
    const description = cashflowMatch[3]?.trim() || ''
    const result = await addCashflow({ type, amount, description })
    if (result.success) {
      return `✅ ${type === 'income' ? 'Pemasukan' : 'Pengeluaran'} Rp ${amount.toLocaleString()} tercatat!\n${description ? `Keterangan: ${description}` : ''}`
    }
    return `❌ Gagal: ${result.error}`
  }

  // Penjualan: "jual 2 botol Scandalous New"
  const saleMatch = lower.match(/(?:jual|terjual)\s*(\d+)\s*(?:botol|unit|pcs)?\s*(.*)/i)
  if (saleMatch) {
    const qty = parseInt(saleMatch[1])
    const variantName = saleMatch[2]?.trim()
    if (!variantName) return 'Sebutkan nama variannya, contoh: "jual 2 botol Scandalous New"'

    const supabase = getSupabase()
    const { data: variants } = await supabase
      .from('variants')
      .select('id, name, selling_price, stock_own')
      .eq('user_id', USER_ID)
      .ilike('name', `%${variantName}%`)

    if (!variants?.length) return `Varian "${variantName}" tidak ditemukan. Cek daftar varian dulu.`

    const v = variants[0]
    if (Number(v.stock_own) < qty) return `Stok ${v.name} tinggal ${v.stock_own}, tidak cukup untuk menjual ${qty}.`

    const result = await addSale({
      variant_id: v.id,
      quantity: qty,
      unit_price: v.selling_price,
      notes: 'Penjualan via Telegram',
    })

    if (result.success) {
      const total = qty * Number(v.selling_price)
      return `✅ Penjualan tercatat!\nVarian: ${v.name}\nQty: ${qty} botol\nHarga: Rp ${Number(v.selling_price).toLocaleString()}/botol\nTotal: Rp ${total.toLocaleString()}\nSisa stok: ${result.stock_remaining} botol`
    }
    return `❌ Gagal: ${result.error}`
  }

  // Produksi: "produksi 10 botol Scandalous New"
  const prodMatch = lower.match(/(?:produksi|produk)\s*(\d+)\s*(?:botol|unit|pcs)?\s*(.*)/i)
  if (prodMatch) {
    const qty = parseInt(prodMatch[1])
    const variantName = prodMatch[2]?.trim()
    if (!variantName) return 'Sebutkan nama variannya, contoh: "produksi 10 botol Scandalous New"'

    const supabase = getSupabase()
    const { data: variants } = await supabase
      .from('variants')
      .select('id, name')
      .eq('user_id', USER_ID)
      .ilike('name', `%${variantName}%`)

    if (!variants?.length) return `Varian "${variantName}" tidak ditemukan.`

    const result = await addProduction({ variant_id: variants[0].id, quantity: qty })
    if (result.success) {
      return `✅ Produksi tercatat!\nVarian: ${variants[0].name}\nQty: ${qty} botol\nStok sudah otomatis terupdate.`
    }
    return `❌ Gagal: ${result.error}`
  }

  return null
}

async function handleUpdate(text) {
  const lower = text.toLowerCase()
  const supabase = getSupabase()

  // 1. Update harga jual: "harga Scandalous New jadi 80000" atau "update harga Scandalous 80rb"
  const priceMatch = lower.match(/(?:update|ubah|ganti|harga)\s*(?:jual)?\s*(?:varian)?\s*(.*?)\s*(?:jadi|menjadi|=)\s*rp?\s*([\d.,]+)/i)
  if (priceMatch || lower.match(/harga .* jadi rp?\s*[\d.,]+/i)) {
    const m = priceMatch || lower.match(/harga\s+(.*?)\s+jadi\s+rp?\s*([\d.,]+)/i)
    const variantName = m[1].trim()
    const rawPrice = m[2].replace(/\./g, '').replace(/,/g, '')
    const price = parseInt(rawPrice)
    if (isNaN(price)) return 'Format harga tidak dikenali. Contoh: "harga Scandalous New jadi 80000"'

    const { data: variants } = await supabase.from('variants').select('id, name, selling_price').eq('user_id', USER_ID).ilike('name', `%${variantName}%`)
    if (!variants?.length) return `Varian "${variantName}" tidak ditemukan.`

    const result = await updateVariantPrice({ variant_id: variants[0].id, selling_price: price })
    if (result.success) {
      return `✅ Harga ${variants[0].name} diupdate!\nLama: Rp ${Number(variants[0].selling_price).toLocaleString('id-ID')}\nBaru: Rp ${price.toLocaleString('id-ID')}`
    }
    return `❌ Gagal update harga: ${result.error}`
  }

  // 2. Update HPP: "HPP Scandalous New 45000"
  const hppMatch = lower.match(/(?:hpp|biaya pokok)\s+(.*?)\s+(?:jadi|menjadi|=)?\s*rp?\s*([\d.,]+)/i)
  if (hppMatch) {
    const variantName = hppMatch[1].trim()
    const rawHpp = hppMatch[2].replace(/\./g, '').replace(/,/g, '')
    const hpp = parseInt(rawHpp)
    if (isNaN(hpp)) return 'Format HPP tidak dikenali. Contoh: "HPP Scandalous New 45000"'

    const { data: variants } = await supabase.from('variants').select('id, name, hpp_per_unit').eq('user_id', USER_ID).ilike('name', `%${variantName}%`)
    if (!variants?.length) return `Varian "${variantName}" tidak ditemukan.`

    const result = await updateVariantHPP({ variant_id: variants[0].id, hpp_per_unit: hpp })
    if (result.success) {
      return `✅ HPP ${variants[0].name} diupdate!\nLama: ${variants[0].hpp_per_unit ? 'Rp ' + Number(variants[0].hpp_per_unit).toLocaleString('id-ID') : 'BELUM DIISI'}\nBaru: Rp ${hpp.toLocaleString('id-ID')}`
    }
    return `❌ Gagal update HPP: ${result.error}`
  }

  // 3. Update stok manual: "stok Scandalous New jadi 50" atau "update stok Scandalous 50"
  const stockMatch = lower.match(/(?:update|ubah)?\s*stok\s+(.*?)\s+(?:jadi|menjadi|=)\s*(\d+)/i)
  if (stockMatch) {
    const variantName = stockMatch[1].trim()
    const stock = parseInt(stockMatch[2])

    const { data: variants } = await supabase.from('variants').select('id, name, stock_own').eq('user_id', USER_ID).ilike('name', `%${variantName}%`)
    if (!variants?.length) return `Varian "${variantName}" tidak ditemukan.`

    const result = await updateVariantStock({ variant_id: variants[0].id, stock_own: stock })
    if (result.success) {
      return `✅ Stok ${variants[0].name} diupdate!\nLama: ${variants[0].stock_own} botol\nBaru: ${stock} botol`
    }
    return `❌ Gagal update stok: ${result.error}`
  }

  // 4. Update modal: "modal 5000000" atau "update modal jadi 5jt"
  const modalMatch = lower.match(/(?:update|ubah|catat)?\s*modal\s+(?:jadi|menjadi|=)?\s*rp?\s*([\d.,]+)/i)
  if (modalMatch) {
    const rawAmount = modalMatch[1].replace(/\./g, '').replace(/,/g, '')
    const amount = parseInt(rawAmount)
    if (isNaN(amount)) return 'Format modal tidak dikenali. Contoh: "modal 5000000"'

    const result = await addOrUpdateModal({ amount })
    if (result.success) {
      return `✅ Modal ${result.action === 'updated' ? 'diupdate' : 'dicatat'}!\nJumlah: Rp ${amount.toLocaleString('id-ID')}`
    }
    return `❌ Gagal: ${result.error}`
  }

  return null
}

export function initNLPHandler() {
  const bot = getBot()
  if (!bot) return

  bot.on('message', async (msg) => {
    try {
    console.log('[Telegram NLP] Pesan masuk:', msg.text?.slice(0, 60) || '(non-text)', 'dari', msg.chat?.id)
    if (msg.text?.startsWith('/')) { console.log('[Telegram NLP] Command, skip'); return }

    const sessionId = `telegram_${msg.chat.id}`
    const query = msg.text
    if (!query) { console.log('[Telegram NLP] No text, skip'); return }

    bot.sendChatAction(msg.chat.id, 'typing')

    // Topic enforcement: if way off topic, gently steer back
    if (isOffTopic(query)) {
      console.log('[Telegram NLP] Off-topic, reply')
      const context = await getContext(sessionId)
      const steerBack = `🙏 Saya fokus membantu bisnis Glam Suite (keuangan, stok, penjualan, produksi).\n\n${context ? `Sebelumnya kita bahas: ${context}\nMau lanjut soal itu?` : 'Mau tanya soal keuangan atau stok hari ini?'}`
      addMessage(sessionId, 'user', query)
      addMessage(sessionId, 'assistant', steerBack)
      await sendMessage(steerBack, msg.chat.id)
      console.log('[Telegram NLP] Off-topic reply sent')
      return
    }

    const intent = detectIntent(query)

    if (intent === 'input') {
      console.log('[Telegram NLP] Input intent, processing')
      addMessage(sessionId, 'user', query)
      const answer = await handleInput(query)
      if (answer) {
        addMessage(sessionId, 'assistant', answer)
        await sendMessage(answer, msg.chat.id)
        console.log('[Telegram NLP] Input reply sent')
        return
      }
    }

    // Coba handle update/edit commands
    console.log('[Telegram NLP] Trying handleUpdate')
    const updateAnswer = await handleUpdate(query)
    if (updateAnswer) {
      addMessage(sessionId, 'user', query)
      addMessage(sessionId, 'assistant', updateAnswer)
      await sendMessage(updateAnswer, msg.chat.id)
      console.log('[Telegram NLP] Update reply sent')
      return
    }

    // Fallback ke RAG pipeline (tanya biasa)
    console.log('[Telegram NLP] Calling RAG pipeline for:', query?.slice(0, 40))
    addMessage(sessionId, 'user', query)
    const answer = await runRAGPipeline(query, sessionId)
    console.log('[Telegram NLP] RAG response:', answer?.slice(0, 40))
    addMessage(sessionId, 'assistant', answer)
    await sendMessage(answer, msg.chat.id)
    console.log('[Telegram NLP] RAG reply sent')

    // Auto-save insight to long-term memory if answer contains meaningful data
    try {
      if (answer.length > 20 && answer.length < 500) {
        const topic = await getContext(sessionId)
        if (topic && !answer.includes('Maaf') && !answer.includes('gagal') && !answer.includes('tidak bisa')) {
          await saveMemory(`insight_${sessionId}_${Date.now()}`, `${topic} | ${answer.slice(0, 200)}`)
        }
      }
    } catch {}
    } catch (err) {
      console.error('[Telegram NLP] Gagal proses pesan:', err.message)
      try { await sendMessage('Maaf, ada gangguan teknis. Coba lagi ya.', msg.chat.id) } catch {}
    }
  })

  async function downloadFile(fileId) {
    const botApi = getBot()
    const file = await botApi.getFile(fileId)
    const ext = path.extname(file.file_path).toLowerCase()
    const tmpPath = path.join(os.tmpdir(), `glam-upload-${Date.now()}${ext}`)
    const fileUrl = `https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${file.file_path}`
    const response = await fetch(fileUrl)
    const buffer = Buffer.from(await response.arrayBuffer())
    fs.writeFileSync(tmpPath, buffer)
    return { tmpPath, ext, buffer }
  }

  function parseCSV(text) {
    const lines = text.split('\n').filter(l => l.trim())
    if (lines.length < 2) return []
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase())
    return lines.slice(1).map(line => {
      const values = line.split(',').map(v => v.trim())
      const row = {}
      headers.forEach((h, i) => { row[h] = values[i] || '' })
      return row
    })
  }

  function parseTabularData(jsonData) {
    const supabase = getSupabase()
    let success = 0, failed = 0
    for (const row of jsonData) {
      const r = Object.keys(row).reduce((acc, k) => {
        acc[k.toLowerCase().trim()] = row[k]
        return acc
      }, {})
      const type = r['type'] || r['tipe']
      const amount = r['amount'] || r['jumlah'] || r['nominal']
      if (type && amount) {
        addCashflow({
          type: String(type).toLowerCase().includes('income') || String(type).toLowerCase().includes('masuk')
            ? 'income' : 'expense',
          amount: Number(amount),
          category: String(r['category'] || r['kategori'] || ''),
          description: String(r['description'] || r['keterangan'] || r['deskripsi'] || ''),
          date: (r['date'] || r['tanggal'] || r['transaction_date'] || '').toString().split('T')[0] || undefined,
        }).then(r => r.success ? success++ : failed++)
      }
    }
    return { success, failed }
  }

  async function isReconcileRequest(msg) {
    const caption = (msg.caption || msg.text || '').toLowerCase()
    return caption.includes('cocok') || caption.includes('rekonsiliasi') || caption.includes('cocokkan')
  }

  async function runReconciliation(jsonData, chatId) {
    const result = await reconcile(jsonData)
    let reply = '📊 Rekonsiliasi\n\n'
    reply += `File: ${result.total_file} transaksi\n`
    reply += `Database: ${result.total_db} transaksi\n`
    reply += `Cocok: ${result.matched}\n\n`

    if (result.not_in_database.length > 0) {
      reply += 'Di file tapi tidak ada di database:\n'
      result.not_in_database.slice(0, 5).forEach(t => {
        reply += `• Rp ${Number(t.amount).toLocaleString()} (${t.date || '-'}) - ${t.description || t.category || '-'}\n`
      })
      if (result.not_in_database.length > 5) reply += `  ...dan ${result.not_in_database.length - 5} lainnya\n`
    }

    if (result.not_in_records.length > 0) {
      reply += '\nDi database tapi tidak ada di file:\n'
      result.not_in_records.slice(0, 5).forEach(t => {
        reply += `• Rp ${Number(t.amount).toLocaleString()} (${t.transaction_date?.split('T')[0] || '-'}) ${t.description || t.category || '-'}\n`
      })
      if (result.not_in_records.length > 5) reply += `  ...dan ${result.not_in_records.length - 5} lainnya\n`
    }

    reply += `\n${result.status}`
    if (result.not_in_database.length > 0) {
      reply += '\n\nMau import yang belum masuk? Chat: "iya import"'
    }
    await sendMessage(reply, chatId)
  }

  // Handle semua upload file
  bot.on('document', async (msg) => {
    if (!msg.document) return
    const fileName = msg.document.file_name || ''
    const ext = path.extname(fileName).toLowerCase()

    bot.sendChatAction(msg.chat.id, 'typing')
    await sendMessage('📂 Memproses file...', msg.chat.id)

    try {
      const { tmpPath, ext: fileExt, buffer } = await downloadFile(msg.document.file_id)

      const supportedExts = ['.xlsx', '.xls', '.csv', '.pdf', '.txt', '.json']
      if (!supportedExts.includes(ext)) {
        fs.unlinkSync(tmpPath)
        return await sendMessage(`❌ Format ${ext} belum didukung. Gunakan: Excel (.xlsx/.xls), CSV, PDF, atau TXT.`, msg.chat.id)
      }

      if (ext === '.pdf') {
        const pdfParse = (await import('pdf-parse')).default
        const pdfData = await pdfParse(buffer)
        const text = pdfData.text.trim()

        if (text.includes(',') && text.includes('\n')) {
          const jsonData = parseCSV(text)
          if (jsonData.length > 1) {
            const { success, failed } = parseTabularData(jsonData)
            await sendMessage(`✅ PDF berisi ${success} transaksi berhasil diimpor.${failed ? ` ⚠️ ${failed} gagal.` : ''}\n💡 Coba tanya: "Kondisi keuangan gimana?"`, msg.chat.id)
            fs.unlinkSync(tmpPath)
            return
          }
        }

        await sendMessage(`📄 Isi PDF:\n\n${text.slice(0, 2000)}`, msg.chat.id)
        fs.unlinkSync(tmpPath)
        return
      }

      if (ext === '.csv') {
        const text = buffer.toString('utf-8')
        const jsonData = parseCSV(text)
        if (jsonData.length < 2) {
          fs.unlinkSync(tmpPath)
          return await sendMessage('❌ CSV kosong atau format salah. Pastikan baris pertama adalah header.', msg.chat.id)
        }
        if (await isReconcileRequest(msg)) {
          fs.unlinkSync(tmpPath)
          return await runReconciliation(jsonData, msg.chat.id)
        }
        const { success, failed } = parseTabularData(jsonData)
        fs.unlinkSync(tmpPath)
        return await sendMessage(`✅ ${success} transaksi dari CSV berhasil diimpor.${failed ? ` ⚠️ ${failed} gagal.` : ''}\n💡 Coba tanya: "Kondisi keuangan gimana?"`, msg.chat.id)
      }

      if (ext === '.txt' || ext === '.json') {
        const text = buffer.toString('utf-8')
        if (ext === '.json') {
          const jsonData = JSON.parse(text)
          if (Array.isArray(jsonData)) {
            if (await isReconcileRequest(msg)) {
              fs.unlinkSync(tmpPath)
              return await runReconciliation(jsonData, msg.chat.id)
            }
            const { success, failed } = parseTabularData(jsonData)
            fs.unlinkSync(tmpPath)
            return await sendMessage(`✅ ${success} transaksi dari JSON berhasil diimpor.${failed ? ` ⚠️ ${failed} gagal.` : ''}`, msg.chat.id)
          }
        }
        fs.unlinkSync(tmpPath)
        return await sendMessage(`📄 Isi file:\n\n${text.slice(0, 2000)}`, msg.chat.id)
      }

      if (ext === '.xlsx' || ext === '.xls') {
        const workbook = XLSX.readFile(tmpPath)
        const sheet = workbook.Sheets[workbook.SheetNames[0]]
        const jsonData = XLSX.utils.sheet_to_json(sheet)
        fs.unlinkSync(tmpPath)

        if (!jsonData.length) return await sendMessage('❌ File Excel kosong.', msg.chat.id)

        if (await isReconcileRequest(msg)) {
          return await runReconciliation(jsonData, msg.chat.id)
        }

        const { success, failed } = parseTabularData(jsonData)
        let reply = `✅ ${success} transaksi berhasil diimpor.`
        if (failed > 0) reply += `\n⚠️ ${failed} gagal (cek format).`
        reply += `\n💡 Coba tanya: "Kondisi keuangan gimana sekarang?"`
        await sendMessage(reply, msg.chat.id)
      }

    } catch (err) {
      console.error('[Telegram Upload] Error:', err.message)
      await sendMessage('❌ Gagal baca file. Format yang didukung: Excel (xlsx/xls), CSV, PDF, TXT, JSON.\n\nUntuk Excel/CSV: kolom type, amount, category, description, date', msg.chat.id)
    }
  })

  // Handle foto (resi / nota)
  bot.on('photo', async (msg) => {
    if (!msg.photo) return
    bot.sendChatAction(msg.chat.id, 'typing')

    try {
      const photo = msg.photo[msg.photo.length - 1]
      const { tmpPath } = await downloadFile(photo.file_id)

      const imageBuffer = fs.readFileSync(tmpPath)
      const base64 = imageBuffer.toString('base64')
      fs.unlinkSync(tmpPath)

      let text
      try {
        const { model: geminiModel } = await import('../config/gemini.js')
        const result = await geminiModel.generateContent([
          'Extract all financial information from this image (receipt, invoice, or note). Return as JSON array with keys: type (income/expense), amount (number), category, description, date (YYYY-MM-DD). If this is not a financial document, describe what you see in Bahasa Indonesia.',
          { inlineData: { mimeType: 'image/jpeg', data: base64 } },
        ])
        text = result.response.text()
      } catch {
        text = 'Fitur baca foto untuk sementara pakai Gemini. Kirim file Excel/CSV untuk input data.'
      }

      // Coba parse JSON dari response
      try {
        const jsonMatch = text.match(/\[[\s\S]*\]/)
        if (jsonMatch) {
          const jsonData = JSON.parse(jsonMatch[0])
          if (Array.isArray(jsonData) && jsonData.length) {
            const { success, failed } = parseTabularData(jsonData)
            return await sendMessage(`✅ Foto berisi ${success} transaksi berhasil diimpor.${failed ? ` ⚠️ ${failed} gagal.` : ''}`, msg.chat.id)
          }
        }
      } catch {}

      await sendMessage(`📸 Dari foto:\n${text.slice(0, 2000)}`, msg.chat.id)

    } catch (err) {
      console.error('[Telegram Photo] Error:', err.message)
      await sendMessage('❌ Gagal baca foto.', msg.chat.id)
    }
  })

  console.log('[Telegram NLP] Handler siap + mode input data + upload Excel aktif')
}
