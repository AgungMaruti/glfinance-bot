import { getSupabase, USER_ID } from '../config/supabase.js'
import { indexTransaction } from '../rag/retriever.js'

const DEFAULT_CATEGORIES = {
  income: ['Penjualan Retail', 'Penjualan Reseller', 'Pendapatan Lain'],
  expense: ['Operasional', 'Produksi', 'Gaji Karyawan', 'Marketing', 'Belanja Bahan'],
}

export async function addCashflow({ type, amount, category, description, date }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const cat = category || DEFAULT_CATEGORIES[type]?.[0] || 'Lainnya'
  const validCategories = DEFAULT_CATEGORIES[type] || []
  const finalCategory = validCategories.includes(cat) ? cat : validCategories[0] || cat

  const { data, error } = await supabase.from('cashflow').insert({
    user_id: USER_ID,
    type,
    amount: Number(amount),
    category: finalCategory,
    description: description || '',
    transaction_date: date || new Date().toISOString().split('T')[0],
    created_at: new Date().toISOString(),
  }).select().single()

  if (error) return { error: error.message }
  indexTransaction(data, 'cashflow').catch(() => {})
  return { success: true, data }
}

export async function addSale({ variant_id, quantity, unit_price, notes }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data: variant } = await supabase
    .from('variants')
    .select('id, name, stock_own, stock_reseller')
    .eq('id', variant_id)
    .eq('user_id', USER_ID)
    .single()

  if (!variant) return { error: 'Varian tidak ditemukan' }

  const total_amount = Number(quantity) * Number(unit_price)

  const { data, error } = await supabase.from('sales').insert({
    user_id: USER_ID,
    variant_id,
    quantity: Number(quantity),
    unit_price: Number(unit_price),
    total_amount,
    notes: notes || '',
    sold_at: new Date().toISOString(),
  }).select().single()

  if (error) return { error: error.message }

  const newStock = Math.max(0, Number(variant.stock_own) - Number(quantity))
  await supabase.from('variants').update({ stock_own: newStock }).eq('id', variant_id).eq('user_id', USER_ID)

  indexTransaction(data, 'sale').catch(() => {})
  return { success: true, data, stock_remaining: newStock }
}

export async function addProduction({ variant_id, quantity, notes }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data, error } = await supabase.from('productions').insert({
    user_id: USER_ID,
    variant_id,
    quantity: Number(quantity),
    notes: notes || '',
    produced_at: new Date().toISOString(),
  }).select().single()

  if (error) return { error: error.message }

  const { data: variant } = await supabase
    .from('variants')
    .select('stock_own')
    .eq('id', variant_id)
    .eq('user_id', USER_ID)
    .single()

  if (variant) {
    await supabase.from('variants').update({
      stock_own: Number(variant.stock_own) + Number(quantity)
    }).eq('id', variant_id).eq('user_id', USER_ID)
  }

  indexTransaction(data, 'production').catch(() => {})
  return { success: true, data }
}

export async function updateVariantPrice({ variant_id, selling_price }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data, error } = await supabase
    .from('variants')
    .update({ selling_price: Number(selling_price) })
    .eq('id', variant_id)
    .eq('user_id', USER_ID)
    .select()
    .single()

  if (error) return { error: error.message }
  return { success: true, data }
}

export async function updateVariantHPP({ variant_id, hpp_per_unit }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data, error } = await supabase
    .from('variants')
    .update({ hpp_per_unit: Number(hpp_per_unit) })
    .eq('id', variant_id)
    .eq('user_id', USER_ID)
    .select()
    .single()

  if (error) return { error: error.message }
  return { success: true, data }
}

export async function updateVariantStock({ variant_id, stock_own, stock_reseller }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const updates = {}
  if (stock_own !== undefined) updates.stock_own = Number(stock_own)
  if (stock_reseller !== undefined) updates.stock_reseller = Number(stock_reseller)

  const { data, error } = await supabase
    .from('variants')
    .update(updates)
    .eq('id', variant_id)
    .eq('user_id', USER_ID)
    .select()
    .single()

  if (error) return { error: error.message }
  return { success: true, data }
}

export async function addOrUpdateModal({ amount, date, description }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const { data: existing } = await supabase
    .from('settings')
    .select('id')
    .eq('user_id', USER_ID)
    .eq('key', 'modal_bisnis')
    .limit(1)

  if (existing?.length) {
    const { data, error } = await supabase
      .from('settings')
      .update({ value: String(amount), updated_at: new Date().toISOString() })
      .eq('id', existing[0].id)
      .eq('user_id', USER_ID)
      .select()
      .single()
    if (error) return { error: error.message }
    return { success: true, data, action: 'updated' }
  } else {
    const { data, error } = await supabase.from('settings').insert({
      user_id: USER_ID,
      key: 'modal_bisnis',
      value: String(amount),
      updated_at: new Date().toISOString(),
    }).select().single()
    if (error) return { error: error.message }
    return { success: true, data, action: 'inserted' }
  }
}

export async function updateMaterial({ material_id, price, name, unit }) {
  const supabase = getSupabase()
  if (!supabase) return { error: 'Database tidak tersedia' }

  const updates = {}
  if (price) updates.cost_per_unit = Number(price)
  if (name) updates.name = name
  if (unit) updates.unit = unit

  const { data, error } = await supabase
    .from('raw_materials')
    .update(updates)
    .eq('id', material_id)
    .eq('user_id', USER_ID)
    .select()
    .single()

  if (error) return { error: error.message }
  return { success: true, data }
}
