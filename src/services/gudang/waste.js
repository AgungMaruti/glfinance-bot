import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function detectWaste() {
  const supabase = getSupabase()
  if (!supabase) return []

  const warnings = []

  const { data: productions } = await supabase
    .from('productions')
    .select('*, variants(hpp_per_unit)')
    .eq('user_id', USER_ID)

  for (const prod of productions ?? []) {
    const expectedQty = Number(prod.quantity ?? 0)

    const { data: sales } = await supabase
      .from('sales')
      .select('quantity')
      .eq('variant_id', prod.variant_id)
      .eq('user_id', USER_ID)
      .gte('sold_at', prod.produced_at)

    const totalSold = (sales ?? []).reduce((s, sl) => s + Number(sl.quantity ?? 0), 0)
    const hpp = Number(prod.variants?.hpp_per_unit ?? 0)
    const potentialWaste = (expectedQty - totalSold) * hpp

    if (potentialWaste > 0) {
      warnings.push({
        type: 'potential_waste',
        productionId: prod.id,
        produced: expectedQty,
        sold: totalSold,
        unsold: expectedQty - totalSold,
        potentialLoss: potentialWaste,
        suggestion: `Produksi ${expectedQty} unit, baru terjual ${totalSold}. Potensi rugi Rp ${potentialWaste.toLocaleString()} dari stok mengendap.`,
      })
    }
  }

  return warnings
}
