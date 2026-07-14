import { generateEmbedding } from './embeddings.js'
import { searchSimilar, storeDocument } from './vectorStore.js'
import { getSupabase } from '../config/supabase.js'

export async function retrieveRelevantData(query) {
  const embedding = await generateEmbedding(query)
  if (!embedding) return []

  const results = await searchSimilar(embedding)
  return results
}

export async function indexTransaction(data, type) {
  const content = `${type}: ${JSON.stringify(data)}`
  const metadata = { type, id: data.id, date: data.transaction_date ?? data.created_at }
  const embedding = await generateEmbedding(content)
  if (embedding) {
    await storeDocument(content, metadata, embedding)
  }
}
