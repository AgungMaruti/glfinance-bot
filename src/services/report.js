import { getSupabase, USER_ID } from '../config/supabase.js'
import XLSX from 'xlsx'
import path from 'path'
import os from 'os'
import fs from 'fs'

export async function generateReport({ type = 'cashflow', format = 'xlsx', startDate, endDate } = {}) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const now = new Date()
  const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  
  const s = startDate || defaultStart.toISOString().split('T')[0]
  const e = endDate || defaultEnd.toISOString().split('T')[0]

  let data = []
  let headers = []
  let filename = ''

  switch (type) {
    case 'cashflow':
      const { data: cf } = await supabase
        .from('cashflow')
        .select('*')
        .eq('user_id', USER_ID)
        .gte('transaction_date', s)
        .lte('transaction_date', e)
        .order('transaction_date', { ascending: true })
      
      data = (cf || []).map(t => ({
        Tanggal: t.transaction_date?.split('T')[0],
        Tipe: t.type,
        Kategori: t.category,
        Jumlah: Number(t.amount),
        Deskripsi: t.description || '-',
      }))
      headers = ['Tanggal', 'Tipe', 'Kategori', 'Jumlah', 'Deskripsi']
      filename = `laporan-cashflow-${s}-sampai-${e}`
      break

    case 'sales':
      const { data: sales } = await supabase
        .from('sales')
        .select('*, variants(name, selling_price, hpp_per_unit)')
        .eq('user_id', USER_ID)
        .gte('sold_at', s)
        .lte('sold_at', e)
        .order('sold_at', { ascending: true })
      
      data = (sales || []).map(s => ({
        Tanggal: s.sold_at?.split('T')[0],
        Varian: s.variants?.name || '-',
        Qty: s.quantity,
        'Harga per Unit': s.unit_price,
        'Total': s.total_amount,
        HPP: s.variants?.hpp_per_unit || 0,
        'Est. Profit': (s.unit_price - (s.variants?.hpp_per_unit || 0)) * s.quantity,
        Catatan: s.notes || '-',
      }))
      headers = ['Tanggal', 'Varian', 'Qty', 'Harga per Unit', 'Total', 'HPP', 'Est. Profit', 'Catatan']
      filename = `laporan-penjualan-${s}-sampai-${e}`
      break

    case 'inventory':
      const { data: variants } = await supabase
        .from('variants')
        .select('*')
        .eq('user_id', USER_ID)
      data = (variants || []).map(v => ({
        Varian: v.name,
        'Harga Jual': v.selling_price,
        HPP: v.hpp_per_unit || 0,
        Margin: v.selling_price > 0 ? ((v.selling_price - (v.hpp_per_unit || 0)) / v.selling_price * 100).toFixed(1) + '%' : 'N/A',
        'Stok Gudang': v.stock_own,
        'Stok Reseller': v.stock_reseller,
        'Total Stok': (v.stock_own || 0) + (v.stock_reseller || 0),
      }))
      headers = ['Varian', 'Harga Jual', 'HPP', 'Margin', 'Stok Gudang', 'Stok Reseller', 'Total Stok']
      filename = `laporan-stok-${now.toISOString().split('T')[0]}`
      break

    case 'summary':
      const { data: cfSum } = await supabase
        .from('cashflow')
        .select('*')
        .eq('user_id', USER_ID)
        .gte('transaction_date', s)
        .lte('transaction_date', e)
      const totalIncome = (cfSum || []).filter(t => t.type === 'income').reduce((s, t) => s + Number(t.amount), 0)
      const totalExpense = (cfSum || []).filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0)
      
      const { data: sData } = await supabase
        .from('sales')
        .select('*')
        .eq('user_id', USER_ID)
        .gte('sold_at', s)
        .lte('sold_at', e)
      const totalSales = (sData || []).reduce((sum, t) => sum + Number(t.total_amount), 0)
      const totalQty = (sData || []).reduce((sum, t) => sum + Number(t.quantity), 0)

      data = [{
        'Periode': `${s} s/d ${e}`,
        'Total Pemasukan': totalIncome,
        'Total Pengeluaran': totalExpense,
        'Net Cashflow': totalIncome - totalExpense,
        'Total Penjualan': totalSales,
        'Total Unit Terjual': totalQty,
        'Rata-rata per Transaksi': totalSales / (sData?.length || 1),
      }]
      headers = Object.keys(data[0])
      filename = `laporan-ringkasan-${s}-sampai-${e}`
      break

    default:
      return { error: 'Tipe laporan tidak dikenali: cashflow, sales, inventory, summary' }
  }

  if (format === 'xlsx') {
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Laporan')
    
    const tmpPath = path.join(os.tmpdir(), `${filename}.xlsx`)
    XLSX.writeFile(wb, tmpPath)
    
    const buffer = fs.readFileSync(tmpPath)
    fs.unlinkSync(tmpPath)
    
    return {
      buffer,
      filename: `${filename}.xlsx`,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      recordCount: data.length,
    }
  }

  if (format === 'csv') {
    const ws = XLSX.utils.json_to_sheet(data)
    const csv = XLSX.utils.sheet_to_csv(ws)
    
    return {
      buffer: Buffer.from(csv, 'utf-8'),
      filename: `${filename}.csv`,
      contentType: 'text/csv',
      recordCount: data.length,
    }
  }

  if (format === 'json') {
    return {
      buffer: Buffer.from(JSON.stringify(data, null, 2), 'utf-8'),
      filename: `${filename}.json`,
      contentType: 'application/json',
      recordCount: data.length,
    }
  }

  return { error: 'Format tidak didukung. Gunakan: xlsx, csv, json' }
}
