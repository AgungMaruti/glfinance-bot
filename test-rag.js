import { runRAGPipeline } from './src/rag/pipeline.js'

async function test() {
  console.log('=== TEST RAG PIPELINE ===\n')
  console.log('Query: "saldo saat ini"')
  console.time('RAG-Response-Time')
  try {
    const answer = await runRAGPipeline('saldo saat ini', 'test_session')
    console.timeEnd('RAG-Response-Time')
    console.log('\nAnswer:', answer)
  } catch (err) {
    console.timeEnd('RAG-Response-Time')
    console.error('Error:', err.message)
    if (err.stack) console.error('Stack:', err.stack.split('\n').slice(0, 5).join('\n'))
  }
}

test().catch(console.error)
