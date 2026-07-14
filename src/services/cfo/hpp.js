import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getHPP(variantId) {
  const supabase = getSupabase()
  if (!supabase) return null

  const { data: variant } = await supabase
    .from('variants')
    .select('*, products(name)')
    .eq('id', variantId)
    .eq('user_id', USER_ID)
    .single()

  if (!variant) return null

  const { data: recipeItems } = await supabase
    .from('recipes')
    .select('*, raw_materials(name, unit, cost_per_unit)')
    .eq('variant_id', variantId)
    .eq('user_id', USER_ID)

  let totalBahan = 0
  const detail = []

  for (const item of recipeItems ?? []) {
    const qty = Number(item.quantity_needed ?? 0)
    const price = Number(item.raw_materials?.cost_per_unit ?? 0)
    const cost = qty * price
    totalBahan += cost
    detail.push({
      bahan: item.raw_materials?.name ?? 'unknown',
      qty,
      unit: item.raw_materials?.unit ?? 'pcs',
      pricePerUnit: price,
      cost,
    })
  }

  const currentHpp = Number(variant.hpp_per_unit ?? 0)
  const sellingPrice = Number(variant.selling_price ?? 0)
  const margin = sellingPrice > 0 ? ((sellingPrice - currentHpp) / sellingPrice) * 100 : 0

  return {
    variantId: variant.id,
    variantName: variant.name,
    product: variant.products?.name ?? '-',
    sizeMl: variant.size_ml,
    hppDatabase: currentHpp,
    hppCalculated: totalBahan,
    hppDiff: currentHpp - totalBahan,
    sellingPrice,
    marginPercent: margin,
    breakEven: sellingPrice > 0 ? Math.ceil(currentHpp / sellingPrice) : Infinity,
    detail,
  }
}

export async function getAllHPP() {
  const supabase = getSupabase()
  if (!supabase) return []

  const { data: variants } = await supabase
    .from('variants')
    .select('id, name')
    .eq('user_id', USER_ID)

  const results = []
  for (const v of variants ?? []) {
    const hpp = await getHPP(v.id)
    if (hpp) results.push(hpp)
  }
  return results
}
