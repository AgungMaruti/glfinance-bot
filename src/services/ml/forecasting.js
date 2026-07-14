import { getSupabase, USER_ID } from '../../config/supabase.js'

// Helper: Simple Exponential Smoothing
function exponentialSmoothing(data, alpha = 0.3) {
  if (!data.length) return []
  const smoothed = [data[0]]
  for (let i = 1; i < data.length; i++) {
    smoothed.push(alpha * data[i] + (1 - alpha) * smoothed[i - 1])
  }
  return smoothed
}

// Helper: Calculate trend line (linear regression)
function calculateTrend(data) {
  const n = data.length
  if (n < 2) return { slope: 0, intercept: 0 }
  
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0
  for (let i = 0; i < n; i++) {
    sumX += i
    sumY += data[i]
    sumXY += i * data[i]
    sumXX += i * i
  }
  
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX)
  const intercept = (sumY - slope * sumX) / n
  
  return { slope, intercept }
}

// Helper: Seasonal decomposition (weekly pattern)
function detectWeeklyPattern(data) {
  if (data.length < 14) return null
  
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const byDay = Array(7).fill(0).map(() => ({ sum: 0, count: 0 }))
  
  data.forEach((val, idx) => {
    const dayIdx = idx % 7
    byDay[dayIdx].sum += val
    byDay[dayIdx].count++
  })
  
  return byDay.map((d, i) => ({
    day: days[i],
    avg: d.count > 0 ? d.sum / d.count : 0,
  }))
}

export async function getForecastData(daysHistory = 120) {
  const supabase = getSupabase()
  if (!supabase) return null

  const startDate = new Date()
  startDate.setDate(startDate.getDate() - daysHistory)

  const { data: transactions } = await supabase
    .from('cashflow')
    .select('transaction_date, amount, type')
    .eq('user_id', USER_ID)
    .gte('transaction_date', startDate.toISOString().split('T')[0])
    .order('transaction_date', { ascending: true })

  const daily = {}
  for (const t of transactions ?? []) {
    const date = t.transaction_date.split('T')[0]
    if (!daily[date]) daily[date] = { date, income: 0, expense: 0 }
    if (t.type === 'income') daily[date].income += Number(t.amount)
    else daily[date].expense += Number(t.amount)
  }

  return Object.values(daily).sort((a, b) => a.date.localeCompare(b.date))
}

export async function advancedForecast() {
  const history = await getForecastData(120)
  if (!history || history.length < 14) {
    return {
      error: 'Data kurang dari 14 hari. Forecast memerlukan minimal 2 minggu data.',
      simple: await simpleForecast(),
    }
  }

  const incomeData = history.map(d => d.income)
  const expenseData = history.map(d => d.expense)

  // 1. Exponential Smoothing
  const smoothedIncome = exponentialSmoothing(incomeData, 0.3)
  const smoothedExpense = exponentialSmoothing(expenseData, 0.3)

  // 2. Trend Analysis
  const incomeTrend = calculateTrend(incomeData)
  const expenseTrend = calculateTrend(expenseData)

  // 3. Weekly Pattern
  const weeklyPattern = detectWeeklyPattern(incomeData)

  // 4. Forecast 30, 60, 90 days
  const lastIdx = history.length - 1
  const lastDate = new Date(history[lastIdx].date)

  function projectDays(days) {
    const trendIncome = incomeTrend.slope * days + incomeTrend.intercept
    const trendExpense = expenseTrend.slope * days + incomeTrend.intercept
    
    // Combine with recent average for stability
    const recentIncomeAvg = incomeData.slice(-7).reduce((s, v) => s + v, 0) / 7
    const recentExpenseAvg = expenseData.slice(-7).reduce((s, v) => s + v, 0) / 7
    
    const projectedIncome = Math.max(0, (trendIncome + recentIncomeAvg * days) / 2)
    const projectedExpense = Math.max(0, (trendExpense + recentExpenseAvg * days) / 2)
    
    return {
      revenue: Math.round(projectedIncome),
      expense: Math.round(projectedExpense),
      net: Math.round(projectedIncome - projectedExpense),
    }
  }

  // 5. Confidence intervals (simplified)
  const incomeStd = Math.sqrt(
    incomeData.reduce((s, v) => s + Math.pow(v - (smoothedIncome.at(-1) || 0), 2), 0) / incomeData.length
  )
  
  const forecast = {
    method: 'advanced_exponential_trend',
    historyDays: history.length,
    trend: {
      incomeSlope: Number(incomeTrend.slope.toFixed(2)),
      expenseSlope: Number(expenseTrend.slope.toFixed(2)),
      direction: incomeTrend.slope > 0 ? 'naik' : incomeTrend.slope < 0 ? 'turun' : 'stabil',
    },
    forecast30: projectDays(30),
    forecast60: projectDays(60),
    forecast90: projectDays(90),
    weeklyPattern: weeklyPattern?.filter(d => d.avg > 0).map(d => `${d.day}: Rp ${Math.round(d.avg).toLocaleString('id-ID')}`),
    bestDays: weeklyPattern
      ?.map((d, i) => ({ day: d.day, avg: d.avg, idx: i }))
      ?.filter(d => d.avg > 0)
      ?.sort((a, b) => b.avg - a.avg)
      ?.slice(0, 3)
      ?.map(d => d.day),
    confidence: history.length > 90 ? 'high' : history.length > 60 ? 'medium' : 'low',
    recommendation: generateRecommendation(incomeTrend.slope, expenseTrend.slope, projectDays(30)),
  }

  return forecast
}

export async function simpleForecast() {
  const history = await getForecastData(90)
  if (!history || history.length < 7) return null

  const recentIncome = history.slice(-30).map(d => d.income).filter(v => v > 0)
  const recentExpense = history.slice(-30).map(d => d.expense).filter(v => v > 0)

  const avgDailyIncome = recentIncome.length > 0
    ? recentIncome.reduce((s, v) => s + v, 0) / recentIncome.length
    : 0

  const avgDailyExpense = recentExpense.length > 0
    ? recentExpense.reduce((s, v) => s + v, 0) / recentExpense.length
    : 0

  const forecast30 = avgDailyIncome * 30
  const forecastExpense30 = avgDailyExpense * 30

  return {
    method: 'simple_moving_average',
    avgDailyIncome: Number(avgDailyIncome.toFixed(0)),
    avgDailyExpense: Number(avgDailyExpense.toFixed(0)),
    forecast30Day: {
      revenue: Number(forecast30.toFixed(0)),
      expense: Number(forecastExpense30.toFixed(0)),
      net: Number((forecast30 - forecastExpense30).toFixed(0)),
    },
    confidence: history.length > 60 ? 'medium' : history.length > 30 ? 'low' : 'very_low',
  }
}

function generateRecommendation(incomeSlope, expenseSlope, forecast30) {
  const recs = []
  
  if (incomeSlope < 0 && expenseSlope > 0) {
    recs.push('⚠️ Trend berbahaya: pemasukan turun, pengeluaran naik. Perlu evaluasi strategi penjualan & tekan biaya.')
  } else if (incomeSlope > 0 && expenseSlope < 0) {
    recs.push('✅ Trend positif: pemasukan naik, pengeluaran turun. Pertahankan strategi saat ini.')
  } else if (incomeSlope > 0 && expenseSlope > 0) {
    recs.push('📈 Pemasukan naik tapi pengeluaran juga naik. Pastikan margin tetap positif.')
  } else {
    recs.push('📊 Trend stabil. Fokus ke efisiensi & peluang pertumbuhan.')
  }
  
  if (forecast30.net < 0) {
    recs.push(`🚨 Proyeksi 30 hari: minus Rp ${Math.abs(forecast30.net).toLocaleString('id-ID')}. Segera cari pemasukan tambahan atau kurangi pengeluaran.`)
  } else {
    recs.push(`💰 Proyeksi 30 hari: +Rp ${forecast30.net.toLocaleString('id-ID')}. Kas akan bertambah.`)
  }
  
  return recs
}
