# GLAM AI — CFO Virtual untuk Glam Suite

## Apa Ini?

Glam AI adalah bot CFO (Chief Financial Officer) virtual untuk bisnis parfum Glam Suite. Dia bisa:
- Chat via Telegram (@GmodelBot)
- Akses database keuangan & stok langsung
- Jawab pertanyaan soal untung/rugi, stok, penjualan
- Input & update data (harga, HPP, stok, modal)
- Generate laporan (Excel, CSV, JSON)
- Deteksi transaksi aneh
- Prediksi keuangan 30/60/90 hari

---

## Status: Semua Fitur Selesai (24 Mei 2026)

### Telegram Bot (@GmodelBot)

**Input Data:**
- `catat pemasukan Rp 500000 jualan retail`
- `catat pengeluaran Rp 200000 beli bahan`
- `jual 2 botol Scandalous New`
- `produksi 10 botol Black Opium`

**Update Data:**
- `harga Scandalous New jadi 80000` → update harga jual
- `HPP Scandalous New 45000` → update HPP
- `stok Scandalous New jadi 50` → update stok
- `modal 5000000` → simpan modal

**Tanya AI:**
- `Bulan ini untung berapa?`
- `Stok Scandalous New tinggal berapa?`
- `Kondisi keuangan gimana?`
- `Ada transaksi aneh ga?`

**Upload File:**
- Kirim Excel/CSV/JSON ke chat → auto import ke database
- Kirim foto nota → bot baca & catat (beta)

---

### REST API (https://GLfinance.marserver.my.id/api)

| Endpoint | Method | Fungsi |
|----------|--------|--------|
| `/chat` | POST | Tanya jawab AI |
| `/analysis/profit` | GET | Laba rugi |
| `/analysis/cashflow` | GET | Ringkasan kas |
| `/analysis/cashflow/trend` | GET | Trend harian |
| `/analysis/hpp` | GET | HPP semua varian |
| `/analysis/ratios` | GET | Rasio keuangan |
| `/insights` | GET | Insight strategis |
| `/forecast/revenue` | GET | Forecast simple |
| `/forecast/advanced` | GET | Forecast 30/60/90 hari |
| `/anomaly` | GET | Anomaly statistik |
| `/anomaly/ml` | GET | Anomaly Isolation Forest |
| `/inventory` | GET | Status stok |
| `/reorder` | GET | Rekomendasi reorder |
| `/waste` | GET | Deteksi waste |
| `/warnings` | GET | Semua warning sekaligus |
| `/report/:type` | GET | Export laporan (cashflow, sales, inventory, summary) |
| `/update/price` | POST | Update harga jual |
| `/update/hpp` | POST | Update HPP |
| `/update/stock` | POST | Update stok |
| `/update/modal` | POST | Update modal |

---

### Scheduler Otomatis

- **07:00 pagi** → Morning briefing ke Telegram
- **12:00 & 18:00** → Cek anomali & kirim alert

---

### Database (Supabase)

**Tabel yang dipakai:**
- `cashflow` — pemasukan & pengeluaran
- `sales` — penjualan
- `variants` — data varian parfum (harga, HPP, stok)
- `products` — data produk
- `productions` — riwayat produksi
- `materials` — bahan baku
- `bom` — bill of materials
- `modal` — modal awal
- `document_embeddings` — dokumen RAG (vector)
- `conversation_memory` — memori jangka panjang bot

---

### Cara Connect dari Glam Suite Web

```javascript
const BASE_URL = 'https://GLfinance.marserver.my.id'

// Tanya AI
fetch(`${BASE_URL}/api/chat`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: 'Bulan ini untung berapa?' })
})

// Update harga
fetch(`${BASE_URL}/api/update/price`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    variant_id: 'uuid-varian',
    selling_price: 80000
  })
})

// Export laporan
fetch(`${BASE_URL}/api/report/cashflow?format=xlsx`)
```

---

### File Penting di Server

| File | Fungsi |
|------|--------|
| `src/index.js` | Entry point server |
| `src/telegram/bot.js` | Telegram bot setup |
| `src/telegram/nlp.js` | Handler chat Telegram |
| `src/rag/pipeline.js` | AI reasoning engine |
| `src/config/groq.js` | LLM Groq config |
| `src/config/supabase.js` | Database connection |
| `src/services/input.js` | CRUD operations |
| `src/services/report.js` | Generate laporan |
| `src/services/ml/forecasting.js` | Prediksi keuangan |
| `src/services/ml/anomaly.js` | Deteksi anomali |
| `src/services/ml/anomaly-ml.js` | Isolation Forest |
| `ecosystem.config.cjs` | PM2 config |
| `src/scripts/setup-minimal.sql` | Setup Supabase (sudah di-run) |

---

### Teknologi

- **Backend:** Node.js + Express
- **AI LLM:** Groq (Llama 3.3 70B)
- **AI Vision/Embeddings:** Google Gemini (opsional)
- **Database:** Supabase (PostgreSQL)
- **Memory:** SQLite (file-based)
- **Process Manager:** PM2
- **Domain:** GLfinance.marserver.my.id

---

**Semua fitur sudah jalan. Tidak ada PR pending.**
