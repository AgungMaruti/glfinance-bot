# FUNDAMENTAL GLAM AI

File ini menjelaskan **konsep dasar & arsitektur** project Glam AI dari nol. Baca ini kalau mau paham kenapa project ini dibangun seperti ini.

---

## 1. PROBLEM STATEMENT

**Glam Suite** punya data keuangan di Supabase, tapi owner harus buka web dashboard buat:
- Lihat laporan
- Input data manual (klik form)
- Hitung-hitungan sendiri

**Glam AI** datang sebagai solusi: **apa yang bisa dilakukan lewat chat, tidak perlu buka web.**

---

## 2. ARSITEKTUR MENTAL

Bayangkan Glam AI sebagai **pegawai toko kecil** yang kerja 24 jam.

```
┌─────────────────────────────────────────────┐
│  OWNER (HP/Laptop)                          │
│  ├─ Chat Telegram (@GmodelBot)             │
│  └─ Web Dashboard (Glam Suite)              │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│  SERVER (Mini PC)                           │
│  ├─ Telegram Bot (menerima pesan)            │
│  ├─ Express API (menerima request web)      │
│  ├─ AI Engine (Groq/Llama)                  │
│  └─ Memory (SQLite)                          │
└─────────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────────┐
│  SUPABASE (Cloud Database)                  │
  │  ├─ cashflow, sales, variants              │
  │  └─ document_embeddings (RAG)              │
└─────────────────────────────────────────────┘
```

**3 lapisan ini selalu terpisah.** Kalau server mati, data di Supabase aman. Kalau Supabase mati, server tetap jalan (tapi tidak bisa baca database).

---

## 3. KENAPA PAKAI 2 AI? (Groq + Gemini)

**Bukan karena mau ribet.** Tapi karena **setiap AI punya kelebihan & kekurangan**.

| Fitur | Groq (Llama 3.3 70B) | Gemini (Google) |
|-------|---------------------|-----------------|
| **Chat reasoning** | ✅ Bagus, murah, cepat | ⚠️ Limit ketat |
| **Baca foto nota** | ❌ Tidak bisa | ✅ Bisa |
| **Bikin embeddings** | ❌ Tidak bisa | ✅ Bisa |
| **Harga** | Murah per token | Gratis tier terbatas |

**Analogi:**
- **Groq** = Manager toko (bisa mikir, strategi, ngobrol)
- **Gemini** = Staff arsip (bikin katalog) + Staff scan (baca dokumen)

Kalau cukup Groq doang → tidak bisa baca foto, tidak bisa RAG.
Kalau cukup Gemini doang → chat reasoning-nya kurang bagus untuk keuangan panjang.

---

## 4. RAG — BUKAN MODEL, TAPI "CARA KERJA"

**RAG = Retrieval Augmented Generation**

Bukan AI model. Bukan teknologi. Tapi **metode** (seperti resep masak).

### Tanpa RAG (Ujian Tutup Buku)
```
User: "Strategi harga Scandalous New gimana?"
    ↓
LLM: "Biasanya UKM naikkan harga 10%..."
    ↑
    Jawaban umum, tidak spesifik bisnis Anda
```

### Dengan RAG (Ujian Buka Buku)
```
User: "Strategi harga Scandalous New gimana?"
    ↓
Sistem cari dokumen relevan dari database:
  - Catatan meeting 15 Mei: "Scandalous naik 5rb"
  - SOP harga: "Margin minimal 30%"
    ↓
LLM baca dokumen + data realtime → jawab spesifik
```

### 3 Langkah RAG
1. **Retrieve** → Cari dokumen relevan (pakai embeddings/vector)
2. **Augment** → Gabung dokumen + pertanyaan user
3. **Generate** → LLM baca semuanya, lalu jawab

---

## 5. EMBEDDINGS — "PENERJEMAH BAHASA KE ANGKA"

Komputer tidak paham kata "harga naik". Komputer paham angka.

**Embeddings** mengubah teks jadi serangkaian angka (vector).

```
"Harga Scandalous New naik"     → [0.12, -0.45, 0.89, ... 768 angka]
"Harga Scandalous New turun"    → [0.11, -0.43, 0.87, ...]
"Stok habis total"              → [-0.80, 0.33, 0.10, ...]
```

**Sifat ajaib:** Kalimat maknanya mirip → angkanya mirip.

**Kenapa 768 angka?** Itu adalah "dimensi" yang dipilih Google untuk model Gemini Embedding. Semakin banyak dimensi, semakin detail makna yang bisa ditangkap.

---

## 6. VECTOR STORE — "LEMARI PENCARIAN CEPAT"

Kalau punya 10.000 dokumen, bagaimana cari yang relevan dalam 1 detik?

**Vector Store (pgvector)** adalah database khusus yang:
- Menyimpan angka-angka (vector)
- Bisa menghitung "jarak" antar angka dengan cepat
- Cari "yang paling mirip" tanpa baca satu per satu

**Analogi:** Lemari arsip di laboratorium parfum. Tiap sampel parfum punya "kode aroma". Mau cari "yang mirip Scandalous New"? Bandingkan kode aroma, bukan baca nama satu per satu.

---

## 7. MEMORY SYSTEM — KENAPA LLM "AMNESIA"?

**Fakta penting: LLM (Groq/Llama) tidak punya memori asli.**

Setiap kali Anda chat, LLM mulai dari nol. Seperti konsultan amnesia yang harus Anda ceritakan ulang riwayatnya tiap kali telepon.

**Solusi di Glam AI:**

| Jenis | Cara Kerja | Contoh |
|-------|-----------|--------|
| **Short-Term** | Simpan 8-10 chat terakhir di SQLite, kirim ke LLM tiap kali | "Tadi kita bahas harga, terus?" |
| **Long-Term** | Simpan insight penting ke Supabase, ambil saat relevan | "Owner suka laporan ringkas" |
| **Context** | Catat topik sedang dibahas, arahkan balik kalau ngelantur | "Kita bahas stok, bukan cuaca" |

**Kenapa tidak simpan 100 chat?** Karena LLM punya batas token (ukuran teks). Kalau history terlalu panjang, tidak ada ruang untuk data realtime.

---

## 8. PROMPT ENGINEERING — KENAPA BOT TIDAK NGELANTUR?

**Prompt = Instruksi yang kita berikan ke LLM.**

Prompt yang buruk:
```
"Jawab pertanyaan user"
→ LLM bebas ngomong apa saja, bisa ngelantur
```

Prompt yang baik (di Glam AI):
```
"ATURAN MUTLAK:
1. Jawab HANYA dari data yang diberikan di bawah
2. Jika data kosong, sebutkan jujur
3. JANGAN mengarang angka
4. JANGAN pakai markdown"
→ LLM terkunci pada data, tidak nebak
```

**Teknik yang dipakai:**
- **System prompt** → Kepribadian & aturan bot
- **Section markers** (`=== DATA ===`, `=== PERTANYAAN ===`) → LLM tidak bingung
- **Few-shot examples** → Contoh jawaban benar & salah
- **Negative constraints** → "JANGAN" lebih penting dari "harus"

---

## 9. DATABASE DESIGN — KENAPA TABEL DIPISAH?

**Normalisasi** = pisah data supaya tidak redundant.

| Jika digabung 1 tabel | Jika dipisah (seperti sekarang) |
|-----------------------|-------------------------------|
| `transaksi` (campur income, expense, sale) | `cashflow` (income/expense), `sales` (penjualan), `variants` (master data) |
| Susah hitung total income saja | Mudah: `SELECT SUM(amount) FROM cashflow WHERE type='income'` |
| Data varian (nama, harga) diulang tiap transaksi | Hanya simpan `variant_id` di `sales`, detail di `variants` |

**Konsekuensi:** Harus JOIN tabel saat query. Tapi lebih rapi & tidak ada data duplikat.

---

## 10. API DESIGN — RESTful

**Kenapa pakai REST (GET/POST), bukan WebSocket?**

| REST | WebSocket |
|------|-----------|
| Stateless (tiap request mandiri) | Stateful (koneksi terus terbuka) |
| Mudah cache & debug | Lebih cepat untuk real-time |
| Cocok untuk request-response | Cocok untuk chat terus-menerus |

**Glam AI pakai REST** karena mayoritas interaksi adalah "tanya → jawab → selesai", bukan chat streaming terus.

Telegram bot sendiri pakai **polling** (minta ke Telegram tiap detik: "ada pesan baru ga?") — bukan WebSocket. Ini lebih stabil untuk server rumahan.

---

## 11. ANOMALY DETECTION — Z-SCORE vs ISOLATION FOREST

**Z-Score (yang simple):**
```
Rata-rata transaksi: Rp 100rb
Standar deviasi: Rp 20rb
Transaksi Rp 1jt → (1jt - 100rb) / 20rb = 45x deviasi
→ ANOMALI
```
- Cocok untuk data berdistribusi normal (bentuk lonceng)
- Cepat, tidak perlu training

**Isolation Forest (yang ML):**
- Buat 100 "pohon keputusan" acak
- Data normal butuh banyak pertanyaan untuk diisolasi
- Data aneh (outlier) cepat terisolasi
- Lebih robust untuk data tidak berdistribusi normal

**Glam AI punya keduanya** — simple untuk overview, ML untuk deep dive.

---

## 12. FORECASTING — SIMPLE vs ADVANCED

**Simple (Moving Average):**
```
Penjualan 7 hari terakhir: 10, 12, 8, 15, 11, 13, 12
Rata-rata: 11.5
Prediksi besok: 11.5
```
- Cepat, tidak perlu data banyak
- Asumsi: besok = rata-rata kemarin

**Advanced (Exponential Smoothing + Trend):**
```
Berikan bobot lebih ke data terbaru
+ Deteksi trend naik/turun
+ Seasonal pattern (hari tertentu ramai)
```
- Butuh data minimal 14 hari
- Lebih akurat, lebih kompleks

---

## 13. SECURITY CONSIDERATIONS

**Apa yang dilindungi:**

| Risiko | Solusi di Glam AI |
|--------|-------------------|
| API key bocor | Simpan di `.env`, tidak di-commit ke Git |
| Orang lain akses API | CORS hanya dari domain tertentu (bisa diatur) |
| Database injection | Pakai Supabase SDK (auto-escape SQL) |
| File upload berbahaya | Cek extension, simpan di /tmp, hapus setelah proses |
| Bot Telegram di-hack | Token di `.env`, tidak hardcode |

**Yang belum dilindungi:**
- RLS policy masih `allow_all` (semua bisa baca/tulis)
- Kalau mau production: buat policy per user role

---

## 14. DEPLOYMENT & DEVOPS

**Kenapa pakai PM2?**
- Kalau Node.js crash, PM2 auto-restart
- Kalau server reboot, PM2 auto-start bot
- Bisa monitor CPU/memory

**Kenapa tidak Docker?**
- Project ini sederhana, 1 process saja
- Docker overkill untuk server rumahan (Mini PC)
- Kalau mau scale nanti, baru pakai Docker

**File penting:**
- `ecosystem.config.cjs` → konfigurasi PM2
- `.env` → secrets (API key, token)
- `logs/` → output & error log

---

## 15. GLOSSARY

| Istilah | Arti Sederhana |
|---------|---------------|
| **LLM** | Otak AI yang bisa ngobrol & mikir |
| **RAG** | Cara kerja: cari dokumen dulu, baru jawab |
| **Embedding** | Mengubah kata jadi angka |
| **Vector** | Serangkaian angka yang merepresentasikan makna |
| **Token** | Unit teks yang dibaca LLM (kira-kira 1 kata = 1 token) |
| **Prompt** | Instruksi yang diberikan ke LLM |
| **Stateles** | Tidak ingat apa-apa antar-request |
| **HPP** | Harga Pokok Penjualan (biaya produksi per unit) |
| **Margin** | Persentase untung dari harga jual |
| **Burn Rate** | Rata-rata pengeluaran per bulan |
| **Runway** | Berapa bulan bisnis bertahan tanpa pemasukan |
| **Anomaly** | Transaksi yang jauh dari pola normal |
| **Z-Score** | Ukuran seberapa jauh data dari rata-rata |

---

## 16. ROADMAP LOGIC (Kalau Mau Develop Lagi)

**Urutan prioritas kalau mau nambah fitur:**

1. **Data dulu** → Pastikan HPP, modal lengkap
2. **Accuracy** → Perbaiki prompt & filter data
3. **Speed** → Cache query Supabase, jangan query tiap kali chat
4. **Channel** → WhatsApp, bukan cuma Telegram
5. **Advanced ML** → Time-series forecasting dengan Prophet (butuh Python)
6. **Voice** → Speech-to-text untuk input via suara

**Jangan:** Nambah fitur baru kalau data masih berantakan.

---

## 17. KESIMPULAN

Glam AI dibangun dengan prinsip:
1. **Jujur** — kalau data kurang, bilang. Jangan nebak.
2. **Simpel** — pakai tool yang paling sedikit dependency.
3. **Terbuka** — API endpoint lengkap, bisa diakses dari mana saja.
4. **Modular** — tiap file punya 1 tugas spesifik.

Kalau paham 17 poin di atas, Anda sudah menguasai fundamental project ini.

---

**Referensi File Lengkap:** `ABOUT.md`
**Status Project:** `Semua fitur selesai — 24 Mei 2026`
