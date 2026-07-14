import { getSupabase, USER_ID } from '../../config/supabase.js'

// Isolation Forest-like anomaly detection in pure JavaScript
// Simplified algorithm: recursive random partitioning

function isolationTree(data, indices, height = 0, maxHeight = 8) {
  if (indices.length <= 1 || height >= maxHeight) {
    return { leaf: true, size: indices.length }
  }

  // Random feature (we only have 1 feature: amount)
  const min = Math.min(...indices.map(i => data[i]))
  const max = Math.max(...indices.map(i => data[i]))
  
  if (min === max) {
    return { leaf: true, size: indices.length }
  }

  const splitValue = min + Math.random() * (max - min)
  
  const left = indices.filter(i => data[i] < splitValue)
  const right = indices.filter(i => data[i] >= splitValue)

  return {
    splitValue,
    left: isolationTree(data, left, height + 1, maxHeight),
    right: isolationTree(data, right, height + 1, maxHeight),
  }
}

function pathLength(data, tree, index, currentLength = 0) {
  if (tree.leaf) {
    return currentLength + (tree.size <= 1 ? 0 : Math.log2(tree.size))
  }

  if (data[index] < tree.splitValue) {
    return pathLength(data, tree.left, index, currentLength + 1)
  } else {
    return pathLength(data, tree.right, index, currentLength + 1)
  }
}

function isolationForest(data, nTrees = 100, sampleSize = 256) {
  const trees = []
  const n = data.length
  const actualSampleSize = Math.min(sampleSize, n)

  for (let t = 0; t < nTrees; t++) {
    const indices = []
    for (let i = 0; i < actualSampleSize; i++) {
      indices.push(Math.floor(Math.random() * n))
    }
    const tree = isolationTree(data, indices, 0, Math.ceil(Math.log2(actualSampleSize)))
    trees.push(tree)
  }

  const avgPathLengths = data.map((_, i) => {
    const lengths = trees.map(tree => pathLength(data, tree, i))
    return lengths.reduce((s, v) => s + v, 0) / lengths.length
  })

  // Calculate anomaly scores
  const maxHeight = Math.ceil(Math.log2(actualSampleSize))
  const scores = avgPathLengths.map(len => {
    return Math.pow(2, -len / maxHeight)
  })

  return scores
}

export async function detectAnomaliesML() {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('*')
    .eq('user_id', USER_ID)
    .order('transaction_date', { ascending: false })
    .limit(200)

  if (!transactions || transactions.length < 10) {
    return { error: 'Data kurang dari 10 transaksi untuk deteksi anomali ML' }
  }

  // Filter valid data
  const validData = transactions.filter(t => {
    const date = t.transaction_date?.split('T')[0] || ''
    return !date.startsWith('1970') && Number(t.amount) > 0
  })

  if (validData.length < 10) {
    return { error: 'Data valid kurang dari 10 transaksi' }
  }

  const amounts = validData.map(t => Number(t.amount))
  
  // Run Isolation Forest
  const anomalyScores = isolationForest(amounts, 100, Math.min(256, amounts.length))
  
  // Determine threshold (typically 0.6)
  const threshold = 0.6
  
  const anomalies = validData.map((t, i) => ({
    id: t.id,
    type: t.type,
    category: t.category,
    amount: Number(t.amount),
    date: t.transaction_date?.split('T')[0] || t.transaction_date,
    description: t.description || '-',
    anomalyScore: Number(anomalyScores[i].toFixed(3)),
    isAnomaly: anomalyScores[i] > threshold,
  })).filter(a => a.isAnomaly)
  .sort((a, b) => b.anomalyScore - a.anomalyScore)

  // Group by severity
  const highRisk = anomalies.filter(a => a.anomalyScore > 0.8)
  const mediumRisk = anomalies.filter(a => a.anomalyScore > 0.6 && a.anomalyScore <= 0.8)

  return {
    method: 'isolation_forest_js',
    totalTransactions: validData.length,
    anomaliesFound: anomalies.length,
    threshold,
    highRisk: highRisk.length,
    mediumRisk: mediumRisk.length,
    anomalies: anomalies.map(a => ({
      ...a,
      severity: a.anomalyScore > 0.8 ? 'high' : 'medium',
      reason: `Anomaly Score: ${a.anomalyScore} — transaksi ini terisolasi dari pola normal`,
    })),
    normalRange: {
      min: Math.min(...amounts),
      max: Math.max(...amounts),
      avg: Math.round(amounts.reduce((s, v) => s + v, 0) / amounts.length),
    },
  }
}
