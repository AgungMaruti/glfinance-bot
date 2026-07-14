import { getSupabase } from '../config/supabase.js'

const EMBEDDING_DIM = 768

export async function setupVectorStore() {
  const supabase = getSupabase()
  if (!supabase) return false

  const { error } = await supabase.rpc('exec_sql', {
    sql: `
      CREATE EXTENSION IF NOT EXISTS vector;

      CREATE TABLE IF NOT EXISTS document_embeddings (
        id BIGSERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        metadata JSONB DEFAULT '{}',
        embedding VECTOR(${EMBEDDING_DIM}),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_document_embeddings_embedding
      ON document_embeddings USING ivfflat (embedding vector_cosine_ops)
      WITH (lists = 100);
    `
  })

  if (error) {
    if (error.message.includes('type "vector" does not exist')) {
      console.log('[VectorStore] pgvector belum diaktifkan. Jalankan SQL manual: CREATE EXTENSION vector;')
      return false
    }
    console.error('[VectorStore] Gagal setup:', error.message)
    return false
  }

  console.log('[VectorStore] pgvector siap')
  return true
}

export async function storeDocument(content, metadata = {}, embedding) {
  const supabase = getSupabase()
  if (!supabase) return

  const { error } = await supabase
    .from('document_embeddings')
    .insert({ content, metadata, embedding })

  if (error) console.error('[VectorStore] Gagal simpan dokumen:', error.message)
}

export async function searchSimilar(queryEmbedding, limit = 5) {
  const supabase = getSupabase()
  if (!supabase) return []

  const { data, error } = await supabase.rpc('match_documents', {
    query_embedding: queryEmbedding,
    match_threshold: 0.7,
    match_count: limit,
  })

  if (error) {
    console.error('[VectorStore] Gagal search:', error.message)
    return []
  }

  return data ?? []
}
