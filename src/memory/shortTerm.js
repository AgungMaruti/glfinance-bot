import { v4 as uuidv4 } from 'uuid'
import { getDb, saveDatabase } from '../config/sqlite.js'

export function addMessage(sessionId, role, content) {
  const db = getDb()
  if (!db) return

  const id = uuidv4()
  db.run(
    `INSERT INTO short_term_memory (id, session_id, role, content) VALUES (?, ?, ?, ?)`,
    [id, sessionId, role, content]
  )
  saveDatabase()

  // Cleanup old messages (keep last 30 per session)
  db.run(`
    DELETE FROM short_term_memory
    WHERE session_id = ?
    AND id NOT IN (
      SELECT id FROM short_term_memory
      WHERE session_id = ?
      ORDER BY created_at DESC
      LIMIT 30
    )
  `, [sessionId, sessionId])

  saveDatabase()
}

export function getConversation(sessionId, limit = 10) {
  const db = getDb()
  if (!db) return []

  const results = db.exec(
    `SELECT role, content, created_at FROM short_term_memory
     WHERE session_id = '${sessionId.replace(/'/g, "''")}'
     ORDER BY created_at DESC LIMIT ${limit}`
  )

  if (!results.length) return []
  return results[0].values.reverse().map(row => ({
    role: row[0],
    content: row[1],
    created_at: row[2],
  }))
}

export function setContext(sessionId, context) {
  const db = getDb()
  if (!db) return

  db.run(
    `INSERT OR REPLACE INTO conversation_context (session_id, context, updated_at)
     VALUES (?, ?, datetime('now'))`,
    [sessionId, context]
  )
  saveDatabase()
}

export function getContext(sessionId) {
  const db = getDb()
  if (!db) return null

  const results = db.exec(
    `SELECT context FROM conversation_context WHERE session_id = '${sessionId.replace(/'/g, "''")}'`
  )
  if (!results.length || !results[0].values.length) return null
  return results[0].values[0][0]
}

export function getSessionTopics(sessionId) {
  const db = getDb()
  if (!db) return []

  const results = db.exec(
    `SELECT content FROM short_term_memory
     WHERE session_id = '${sessionId.replace(/'/g, "''")}'
     AND role = 'assistant'
     AND content LIKE 'Topik:%'
     ORDER BY created_at DESC
     LIMIT 5`
  )

  if (!results.length) return []
  return results[0].values.map(row => row[0])
}

export function clearSession(sessionId) {
  const db = getDb()
  if (!db) return

  db.run(
    `DELETE FROM short_term_memory WHERE session_id = ?`,
    [sessionId]
  )
  db.run(
    `DELETE FROM conversation_context WHERE session_id = ?`,
    [sessionId]
  )
  saveDatabase()
}
