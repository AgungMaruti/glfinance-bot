-- ╔════════════════════════════════════════════════════════════╗
-- ║  GLAM v2 — Setup Minimal (Bot Tables Only)                 ║
-- ║  Note: Business tables already created via supabase/init.sql║
-- ║  Copy-paste ke Supabase SQL Editor, lalu RUN sekali        ║
-- ╚════════════════════════════════════════════════════════════╝

-- 1. CONVERSATION_MEMORY (memori jangka panjang bot)
CREATE TABLE IF NOT EXISTS conversation_memory (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. PGVECTOR + RAG (cari dokumen relevan)
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS document_embeddings (
  id BIGSERIAL PRIMARY KEY,
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  embedding VECTOR(768),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_document_embeddings_embedding
ON document_embeddings USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

CREATE OR REPLACE FUNCTION match_documents(
  query_embedding VECTOR(768),
  match_threshold FLOAT,
  match_count INT
)
RETURNS TABLE(id BIGINT, content TEXT, metadata JSONB, similarity FLOAT)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT de.id, de.content, de.metadata,
    1 - (de.embedding <=> query_embedding) AS similarity
  FROM document_embeddings de
  WHERE 1 - (de.embedding <=> query_embedding) > match_threshold
  ORDER BY de.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- 3. EXEC_SQL (supaya bot bisa query advanced)
CREATE OR REPLACE FUNCTION exec_sql(sql text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN EXECUTE sql; END; $$;

-- 4. KEAMANAN DASAR (RLS)
ALTER TABLE conversation_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_embeddings ENABLE ROW LEVEL SECURITY;

CREATE POLICY allow_all_mem ON conversation_memory FOR ALL USING (true);
CREATE POLICY allow_all_doc ON document_embeddings FOR ALL USING (true);

-- ════════════════════════════════════════════════════════════
-- SELESAI — Business tables di-handle oleh supabase/init.sql
-- ════════════════════════════════════════════════════════════
