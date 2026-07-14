# Integrasi Glam AI ke Next.js Website

Base URL API: `https://GLfinance.marserver.my.id`

---

## 1. File API Helper

Buat file `lib/glam-ai.js` di project Next.js kamu:

```javascript
const BASE_URL = 'https://GLfinance.marserver.my.id'

export async function getProfit(month, year) {
  const params = new URLSearchParams()
  if (month) params.append('month', month)
  if (year) params.append('year', year)
  const res = await fetch(`${BASE_URL}/api/analysis/profit?${params}`)
  return res.json()
}

export async function getCashflow() {
  const res = await fetch(`${BASE_URL}/api/analysis/cashflow`)
  return res.json()
}

export async function getInventory() {
  const res = await fetch(`${BASE_URL}/api/inventory`)
  return res.json()
}

export async function getRatios() {
  const res = await fetch(`${BASE_URL}/api/analysis/ratios`)
  return res.json()
}

export async function getInsights() {
  const res = await fetch(`${BASE_URL}/api/insights`)
  return res.json()
}

export async function getForecast() {
  const res = await fetch(`${BASE_URL}/api/forecast/revenue`)
  return res.json()
}

export async function getAnomalies() {
  const res = await fetch(`${BASE_URL}/api/anomaly`)
  return res.json()
}

export async function chat(query, sessionId = 'web') {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, sessionId }),
  })
  return res.json()
}

export async function inputData(query) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, autoInput: true }),
  })
  return res.json()
}
```

---

## 2. Dashboard Overview Component

```jsx
// components/DashboardOverview.jsx
import { getProfit, getCashflow, getInventory, getRatios } from '@/lib/glam-ai'
import { useEffect, useState } from 'react'

export default function DashboardOverview() {
  const [data, setData] = useState(null)

  useEffect(() => {
    async function load() {
      const [profit, cashflow, inventory, ratios] = await Promise.all([
        getProfit(),
        getCashflow(),
        getInventory(),
        getRatios(),
      ])
      setData({ profit, cashflow, inventory, ratios })
    }
    load()
  }, [])

  if (!data) return <div>Loading...</div>

  const { profit, cashflow, inventory, ratios } = data

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4">
      <Card title="Revenue" value={profit?.revenue} format="rupiah" />
      <Card title="Net Profit" value={profit?.netProfit} format="rupiah" />
      <Card title="Margin" value={profit?.netMargin} format="percent" />
      <Card title="Kas" value={cashflow?.cashPosition} format="rupiah" />
      <Card title="Total Stok" value={inventory?.variants?.reduce((a,b) => a + b.totalAvailable, 0)} />
      <Card title="ROI" value={ratios?.roi} format="percent" />
      <Card title="Inventory Turnover" value={ratios?.inventoryTurnover} />
      <Card title="Avg HPP" value={ratios?.avgHpp} format="rupiah" />
    </div>
  )
}

function Card({ title, value, format }) {
  const display = format === 'rupiah'
    ? `Rp ${(value ?? 0).toLocaleString()}`
    : format === 'percent'
    ? `${(value ?? 0).toFixed(1)}%`
    : value ?? '-'

  return (
    <div className="bg-white rounded-xl shadow p-4">
      <p className="text-sm text-gray-500">{title}</p>
      <p className="text-2xl font-bold mt-1">{display}</p>
    </div>
  )
}
```

---

## 3. Chat Modal Component

```jsx
// components/ChatModal.jsx
import { useState } from 'react'
import { chat } from '@/lib/glam-ai'

export default function ChatModal() {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [answer, setAnswer] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleAsk() {
    if (!query.trim()) return
    setLoading(true)
    const res = await chat(query)
    setAnswer(res.answer)
    setLoading(false)
  }

  return (
    <>
      <button onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 bg-blue-600 text-white p-4 rounded-full shadow-lg">
        💬
      </button>

      {open && (
        <div className="fixed bottom-20 right-4 w-80 bg-white rounded-xl shadow-xl p-4">
          <div className="flex justify-between mb-2">
            <h3 className="font-bold">Glam AI</h3>
            <button onClick={() => setOpen(false)}>✕</button>
          </div>

          {answer && (
            <div className="bg-gray-50 rounded p-3 mb-3 text-sm whitespace-pre-wrap">
              {answer}
            </div>
          )}

          <div className="flex gap-2">
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAsk()}
              placeholder="Tanya Glam AI..."
              className="flex-1 border rounded px-3 py-2 text-sm"
            />
            <button onClick={handleAsk} disabled={loading}
              className="bg-blue-600 text-white px-4 py-2 rounded text-sm">
              {loading ? '...' : 'Kirim'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
```

---

## 4. Halaman Laporan Keuangan

```jsx
// app/laporan/page.jsx (App Router)
'use client'
import { getProfit, getCashflow, getRatios } from '@/lib/glam-ai'
import { useEffect, useState } from 'react'

export default function LaporanPage() {
  const [data, setData] = useState(null)

  useEffect(() => {
    Promise.all([getProfit(), getCashflow(), getRatios()])
      .then(([profit, cashflow, ratios]) => setData({ profit, cashflow, ratios }))
  }, [])

  if (!data) return <div className="p-8">Memuat data...</div>

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Laporan Keuangan</h1>

      {/* Ringkasan */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        <div className="bg-green-50 p-4 rounded">
          <p className="text-sm">Pendapatan</p>
          <p className="text-xl font-bold">Rp {data.profit?.revenue?.toLocaleString()}</p>
        </div>
        <div className="bg-red-50 p-4 rounded">
          <p className="text-sm">Pengeluaran</p>
          <p className="text-xl font-bold">Rp {data.profit?.expenses?.toLocaleString()}</p>
        </div>
        <div className="bg-blue-50 p-4 rounded">
          <p className="text-sm">Laba Bersih</p>
          <p className="text-xl font-bold">Rp {data.profit?.netProfit?.toLocaleString()}</p>
        </div>
      </div>

      {/* Per Varian */}
      {data.profit?.perVariant && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold mb-3">Per Varian</h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2">Varian</th>
                <th className="text-right">Terjual</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.profit.perVariant).map(([name, v]) => (
                <tr key={name} className="border-b">
                  <td className="py-2">{name}</td>
                  <td className="text-right">{v.qty}</td>
                  <td className="text-right">Rp {v.revenue.toLocaleString()}</td>
                  <td className="text-right">Rp {v.profit.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Rasio */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Rasio Keuangan</h2>
        <div className="grid grid-cols-2 gap-4">
          <InfoRow label="Gross Margin" value={`${data.ratios?.grossMargin?.toFixed(1)}%`} />
          <InfoRow label="Net Margin" value={`${data.ratios?.netProfitMargin?.toFixed(1)}%`} />
          <InfoRow label="ROI" value={`${data.ratios?.roi?.toFixed(1)}%`} />
          <InfoRow label="Inventory Turnover" value={data.ratios?.inventoryTurnover} />
        </div>
      </div>
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div className="flex justify-between border-b py-2">
      <span className="text-gray-600">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}
```

---

## 5. CORS

Kalau muncul error CORS di browser, tambahin ini di `next.config.js`:

```javascript
// next.config.js
module.exports = {
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
        ],
      },
    ]
  },
}
```

---

## Ringkasan

| File | Fungsi |
|------|--------|
| `lib/glam-ai.js` | Helper panggil semua API |
| `components/DashboardOverview.jsx` | Kartu statistik dashboard |
| `components/ChatModal.jsx` | Chat dengan AI |
| `app/laporan/page.jsx` | Halaman laporan keuangan |

Tinggal copy file-file di atas ke project Next.js kamu. Sesuaikan import path sesuai struktur folder kamu.
