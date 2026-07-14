import TelegramBot from 'node-telegram-bot-api'
import dotenv from 'dotenv'
dotenv.config()

const token = process.env.TELEGRAM_BOT_TOKEN
let bot = null

export function getBot() {
  if (bot) return bot
  if (!token) {
    console.warn('[Telegram] Token belum di-set')
    return null
  }
  bot = new TelegramBot(token, { polling: true })
  return bot
}

export function initBot() {
  const b = getBot()
  if (!b) return

  b.onText(/\/start/, (msg) => {
    b.sendMessage(msg.chat.id,
      `👋 Halo! Aku Glam AI — CFO & Admin Gudang virtual untuk Glam Suite.

Aku bisa bantu:
• Analisis keuangan & P&L
• Monitoring stok & produksi
• Prediksi cashflow
• Deteksi anomali transaksi
• Rekomendasi strategis

Tanya aja langsung dalam bahasa natural, misal:
"Bulan ini untung berapa?"
"Stok varian apa yang mau habis?"
"Kasih rekomendasi buat bulan depan"

Atau tunggu aja, aku kirim briefing otomatis setiap pagi ☀️`
    )
  })

  let pollingFailCount = 0
  b.on('polling_error', (error) => {
    console.error('[Telegram] polling_error:', error.code, error.message)
    pollingFailCount++

    if (error.code === 'EFATAL') {
      try { b.stopPolling() } catch (_) {}
      const delay = Math.min(5000 * pollingFailCount, 60000)
      console.log(`[Telegram] Polling fatally stopped, restarting in ${delay / 1000}s (fail #${pollingFailCount})...`)
      setTimeout(() => {
        b.startPolling().then(() => {
          console.log('[Telegram] Polling restarted successfully')
          pollingFailCount = 0
        }).catch(err => {
          console.error('[Telegram] Failed to restart polling:', err.message)
        })
      }, delay)
    }
  })

  console.log('[Telegram] Bot siap — polling dimulai')
}

export async function sendMessage(text, chatId) {
  const b = getBot()
  if (!b) return

  const targetChatId = chatId ?? process.env.TELEGRAM_CHAT_ID
  if (!targetChatId) {
    console.warn('[Telegram] Chat ID belum di-set')
    return
  }

  const cleanText = text.replace(/\*\*/g, '').replace(/\*/g, '').replace(/`/g, '')

  try {
    await b.sendMessage(targetChatId, cleanText)
  } catch (err) {
    console.error('[Telegram] Gagal kirim pesan:', err.message)
  }
}
