import dotenv from 'dotenv'
dotenv.config()

import express from 'express'
import { testConnection as testSupabase } from './config/supabase.js'
import { testConnection as testGroq } from './config/groq.js'
import { testConnection as testGemini } from './config/gemini.js'
import { initDatabase } from './config/sqlite.js'
import { initBot, sendMessage } from './telegram/bot.js'
import { initNLPHandler } from './telegram/nlp.js'
import { initScheduler } from './telegram/scheduler.js'
import { setupMiddleware } from './api/middleware.js'
import routes from './api/routes.js'
import { simpleForecast } from './services/ml/forecasting.js'
import { detectAnomalies } from './services/ml/anomaly.js'

const PORT = process.env.PORT || 4000
const app = express()

async function main() {
  console.log('╔══════════════════════════════════════════╗')
  console.log('║        GLAM AI — System Startup          ║')
  console.log('╚══════════════════════════════════════════╝')

  // Init database & koneksi
  const supabaseOk = await testSupabase()
  const groqOk = await testGroq()
  const geminiOk = await testGemini()
  const sqliteOk = await initDatabase()

  console.log('\n📊 Status Koneksi:')
  console.log(`  Supabase : ${supabaseOk ? '✅' : '❌'}`)
  console.log(`  Groq     : ${groqOk ? '✅' : '❌'}`)
  console.log(`  Gemini   : ${geminiOk ? '✅' : '❌'}`)
  console.log(`  SQLite   : ${sqliteOk ? '✅' : '❌'}`)

  // Setup Express
  setupMiddleware(app)
  app.use('/api', routes)
  app.listen(PORT, () => {
    console.log(`\n🌐 REST API: http://localhost:${PORT}`)
    console.log(`   Health:   http://localhost:${PORT}/health`)
  })

  // Init Telegram
  initBot()
  initNLPHandler()
  initScheduler()

  // Kirim startup notification
  await sendMessage(`🚀 Glam AI siap!\n${supabaseOk ? '✅ Database' : '❌ Database'}\n${groqOk ? '✅ Groq AI siap' : '❌ Groq error'}\n${geminiOk ? '✅ Gemini AI siap' : '❌ Gemini error'}\nSiap bantu bisnis kamu!`)

  console.log(`\n🎯 Semua sistem berjalan di port ${PORT}`)
}

main().catch(err => {
  console.error('[FATAL] Startup error:', err)
  process.exit(1)
})
