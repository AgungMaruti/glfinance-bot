import OpenAI from 'openai'
import dotenv from 'dotenv'
dotenv.config()

const groq = new OpenAI({
  baseURL: 'https://api.groq.com/openai/v1',
  apiKey: process.env.GROQ_API_KEY,
})

const MODEL = 'llama-3.3-70b-versatile'

export const LLM_CONFIG = {
  temperature: 0.7,
  top_p: 0.9,
  max_tokens: 600,
  frequency_penalty: 0.2,
}

export const model = groq

export async function generateChat(messages, options = {}) {
  try {
    const result = await groq.chat.completions.create({
      model: MODEL,
      messages,
      ...LLM_CONFIG,
      ...options,
    })
    return result.choices[0]?.message?.content || ''
  } catch (err) {
    console.error('[Groq] Gagal generate:', err.message)
    throw err
  }
}

export async function testConnection() {
  try {
    const result = await groq.chat.completions.create({
      model: MODEL,
      messages: [{ role: 'user', content: 'Balas satu kata: OK' }],
      max_tokens: 5,
    })
    const text = result.choices[0]?.message?.content?.trim()
    console.log('[Groq] Koneksi berhasil — respons:', text)
    return true
  } catch (err) {
    console.error('[Groq] Gagal konek:', err.message)
    return false
  }
}
