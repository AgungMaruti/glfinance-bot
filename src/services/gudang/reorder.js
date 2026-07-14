import { getSupabase, USER_ID } from '../../config/supabase.js'

export async function getReorderRecommendations() {
  const supabase = getSupabase()
  if (!supabase) return []

  const { data: materials } = await supabase
    .from('raw_materials')
    .select('*, recipes(quantity_needed, variant_id)')
    .eq('user_id', USER_ID)

  const recommendations = []

  for (const m of materials ?? []) {
    const totalUsage = (m.recipes ?? []).reduce((s, r) => s + Number(r.quantity_needed ?? 0), 0)
    const reorderPoint = totalUsage * 5

    recommendations.push({
      materialId: m.id,
      materialName: m.name,
      unit: m.unit,
      price: Number(m.cost_per_unit ?? 0),
      reorderPoint,
      suggestion: `Pesan lagi kalau stok ${m.name} di bawah ${reorderPoint} ${m.unit}`,
    })
  }

  return recommendations
}
