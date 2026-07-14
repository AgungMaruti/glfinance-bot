import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getInventoryStatus() {
  const supabase = getSupabase()
  if (!supabase) return null

  const { data: variants } = await supabase
    .from('variants')
    .select('*, products(name)')
    .eq('user_id', USER_ID)

  const { data: materials } = await supabase
    .from('raw_materials')
    .select('*')
    .eq('user_id', USER_ID)

  const { data: productions } = await supabase
    .from('productions')
    .select('*, variants(name, size_ml)')
    .eq('user_id', USER_ID)
    .order('produced_at', { ascending: false })
    .limit(20)

  return {
    variants: (variants ?? []).map(v => ({
      id: v.id,
      name: v.name,
      product: v.products?.name ?? '-',
      sizeMl: v.size_ml,
      stock: Number(v.stock_own ?? 0),
      stockReseller: Number(v.stock_reseller ?? 0),
      totalAvailable: Number(v.stock_own ?? 0) + Number(v.stock_reseller ?? 0),
      sellingPrice: Number(v.selling_price ?? 0),
      hpp: Number(v.hpp_per_unit ?? 0),
    })),
    materials: (materials ?? []).map(m => ({
      id: m.id,
      name: m.name,
      unit: m.unit,
      price: Number(m.cost_per_unit ?? 0),
    })),
    recentProductions: (productions ?? []).map(p => ({
      variant: p.variants?.name ?? '-',
      quantity: p.quantity,
      date: p.produced_at,
    })),
  }
}
