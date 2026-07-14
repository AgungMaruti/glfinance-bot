/**
 * Profit Calculator & Break-even Engine
 * CFO Glam Bot — Financial analysis service
 *
 * Provides comprehensive financial calculation utilities:
 * - Per-unit profit & margin analysis
 * - Batch profit calculations
 * - Break-even point determination
 * - Sales history profit analysis
 * - Full scenario modeling
 * - Modal (capital) payback period estimation
 *
 * All monetary values in IDR (Indonesian Rupiah).
 * Percentages rounded to 1 decimal place.
 *
 * @module profitCalculator
 */

// ─── Utility ────────────────────────────────────────────────────────────────

/**
 * Round a number to specified decimal places.
 * @param {number} value
 * @param {number} [decimals=1]
 * @returns {number}
 */
function round(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Safely coerce any value to a finite number, defaulting to 0.
 * @param {*} value
 * @returns {number}
 */
function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// ─── Exported Functions ─────────────────────────────────────────────────────

/**
 * Calculate per-unit economics: profit, margin, and markup.
 *
 * @param {Object}  params
 * @param {number}  params.selling_price - Selling price per unit (IDR)
 * @param {number}  params.hpp_per_unit  - Cost of goods sold (HPP) per unit (IDR)
 * @returns {{ hppPerUnit: number, sellingPrice: number, profitPerUnit: number, marginPercent: number, markupPercent: number }}
 *
 * @example
 *   calculateUnitEconomics({ selling_price: 85000, hpp_per_unit: 45000 })
 *   // → { hppPerUnit: 45000, sellingPrice: 85000, profitPerUnit: 40000, marginPercent: 47.1, markupPercent: 88.9 }
 */
export function calculateUnitEconomics({ selling_price, hpp_per_unit }) {
  const sellingPrice = num(selling_price);
  const hppPerUnit = num(hpp_per_unit);
  const profitPerUnit = sellingPrice - hppPerUnit;

  const marginPercent =
    sellingPrice > 0 ? round((profitPerUnit / sellingPrice) * 100, 1) : 0;

  const markupPercent =
    hppPerUnit > 0 ? round((profitPerUnit / hppPerUnit) * 100, 1) : 0;

  return {
    hppPerUnit,
    sellingPrice,
    profitPerUnit,
    marginPercent,
    markupPercent,
  };
}

/**
 * Calculate profit for a batch of products (multi-unit order).
 *
 * @param {Object}  params
 * @param {number}  params.sellingPrice    - Selling price per unit
 * @param {number}  params.hppPerUnit      - HPP per unit
 * @param {number}  params.quantity        - Number of units
 * @param {number}  [params.additionalCosts=0] - Additional costs (shipping, packaging, etc.)
 * @param {number}  [params.modal]             - Total capital invested (for ROI calculation)
 * @returns {Object} Batch profit breakdown
 */
export function calculateBatchProfit({
  sellingPrice,
  hppPerUnit,
  quantity,
  additionalCosts = 0,
  modal,
}) {
  const sp = num(sellingPrice);
  const hpp = num(hppPerUnit);
  const qty = num(quantity);
  const extra = num(additionalCosts);

  const totalRevenue = sp * qty;
  const totalHpp = hpp * qty;
  const totalCost = totalHpp + extra;
  const totalProfit = totalRevenue - totalCost;
  const profitPerUnit = qty > 0 ? totalProfit / qty : 0;
  const marginPercent =
    sp > 0 ? round((profitPerUnit / sp) * 100, 1) : 0;
  const markupPercent =
    hpp > 0 ? round((profitPerUnit / hpp) * 100, 1) : 0;

  const result = {
    totalRevenue: round(totalRevenue, 0),
    totalHpp: round(totalHpp, 0),
    totalCost: round(totalCost, 0),
    totalProfit: round(totalProfit, 0),
    profitPerUnit: round(profitPerUnit, 0),
    marginPercent,
    markupPercent,
    quantity: qty,
  };

  if (modal != null) {
    const m = num(modal);
    result.modal = m;
    result.roi = m > 0 ? round((totalProfit / m) * 100, 1) : 0;
    result.netReturn = round(totalProfit - m, 0);
  }

  return result;
}

/**
 * Calculate the break-even point.
 *
 * Formula:
 *   breakEvenUnits  = ⌈ modal / profitPerUnit ⌉
 *   breakEvenRevenue = breakEvenUnits × sellingPrice
 *
 * @param {number} modal         - Total capital/modal invested (IDR)
 * @param {number} profitPerUnit - Net profit per unit (IDR)
 * @param {number} sellingPrice  - Selling price per unit (IDR)
 * @returns {{ unitsToBreakEven: number, revenueToBreakEven: number, isProfitable: boolean }}
 *
 * @example
 *   calculateBreakEven(5000000, 40000, 85000)
 *   // → { unitsToBreakEven: 125, revenueToBreakEven: 10625000 }
 */
export function calculateBreakEven(modal, profitPerUnit, sellingPrice) {
  const m = num(modal);
  const ppu = num(profitPerUnit);
  const sp = num(sellingPrice);

  if (ppu <= 0) {
    return {
      unitsToBreakEven: Infinity,
      revenueToBreakEven: Infinity,
      isProfitable: false,
      message:
        'Profit per unit must be positive to calculate break-even.',
    };
  }

  const unitsToBreakEven = Math.ceil(m / ppu);
  const revenueToBreakEven = round(unitsToBreakEven * sp, 0);

  return {
    unitsToBreakEven,
    revenueToBreakEven,
    isProfitable: true,
  };
}

/**
 * Analyze profit from historical sales data.
 *
 * If `modal` is provided, also computes ROI and break-even projections
 * based on average daily sales rate.
 *
 * @param {Object}  params
 * @param {number}  params.sellingPrice - Selling price per unit
 * @param {number}  params.hppPerUnit   - HPP per unit
 * @param {Array<{ date?: string, quantity: number }>} params.salesHistory - Sales records
 * @param {number}  [params.modal]      - Total capital invested (for ROI / payback)
 * @returns {Object} Sales profit analysis
 */
export function calculateSalesProfit({
  sellingPrice,
  hppPerUnit,
  salesHistory,
  modal,
}) {
  const sp = num(sellingPrice);
  const hpp = num(hppPerUnit);

  // Edge case: no sales history
  if (!salesHistory || salesHistory.length === 0) {
    return {
      totalUnits: 0,
      totalRevenue: 0,
      totalHpp: 0,
      totalProfit: 0,
      avgDailySales: 0,
      profitPerUnit: sp - hpp,
      marginPercent: sp > 0 ? round(((sp - hpp) / sp) * 100, 1) : 0,
      daysAnalyzed: 0,
    };
  }

  const totalUnits = salesHistory.reduce(
    (sum, record) => sum + num(record.quantity),
    0,
  );
  const totalRevenue = totalUnits * sp;
  const totalHpp = totalUnits * hpp;
  const totalProfit = totalRevenue - totalHpp;
  const daysAnalyzed = salesHistory.length;
  const avgDailySales =
    daysAnalyzed > 0 ? round(totalUnits / daysAnalyzed, 1) : 0;
  const profitPerUnit = sp - hpp;
  const marginPercent =
    sp > 0 ? round((profitPerUnit / sp) * 100, 1) : 0;

  const result = {
    totalUnits,
    totalRevenue: round(totalRevenue, 0),
    totalHpp: round(totalHpp, 0),
    totalProfit: round(totalProfit, 0),
    avgDailySales,
    profitPerUnit,
    marginPercent,
    daysAnalyzed,
  };

  if (modal != null) {
    const m = num(modal);
    result.modal = m;
    result.roi = m > 0 ? round((totalProfit / m) * 100, 1) : 0;

    if (profitPerUnit > 0) {
      const beUnits = Math.ceil(m / profitPerUnit);
      result.breakEvenUnits = beUnits;
      result.breakEvenRevenue = round(beUnits * sp, 0);
      result.daysToBreakEven =
        avgDailySales > 0 ? round(beUnits / avgDailySales, 1) : Infinity;
    }
  }

  return result;
}

/**
 * Run a full scenario analysis combining unit economics, batch profit,
 * and break-even calculations.
 *
 * @param {Object}  params
 * @param {number}  params.sellingPrice    - Selling price per unit
 * @param {number}  params.hppPerUnit      - HPP per unit
 * @param {number}  params.quantity        - Number of units sold
 * @param {number}  params.modal           - Total capital/modal invested
 * @param {number}  [params.additionalCosts=0] - Additional costs
 * @returns {Object} Complete scenario analysis
 *
 * @example
 *   calculateScenario({ sellingPrice: 90000, hppPerUnit: 50000, quantity: 100, modal: 5000000 })
 *   // → { profitPerUnit: 40000, totalProfit: 4000000, margin: 44.4, breakEvenUnits: 125, roi: 80 }
 */
export function calculateScenario({
  sellingPrice,
  hppPerUnit,
  quantity,
  modal,
  additionalCosts = 0,
}) {
  const sp = num(sellingPrice);
  const hpp = num(hppPerUnit);
  const qty = num(quantity);
  const m = num(modal);
  const extra = num(additionalCosts);

  const profitPerUnit = sp - hpp;
  const totalRevenue = sp * qty;
  const totalHpp = hpp * qty;
  const totalProfit = totalRevenue - totalHpp - extra;
  const margin = sp > 0 ? round((profitPerUnit / sp) * 100, 1) : 0;

  const result = {
    profitPerUnit,
    totalRevenue: round(totalRevenue, 0),
    totalHpp: round(totalHpp, 0),
    totalProfit: round(totalProfit, 0),
    margin,
    quantity: qty,
    modal: m,
  };

  if (profitPerUnit > 0 && m > 0) {
    const breakEvenUnits = Math.ceil(m / profitPerUnit);
    result.breakEvenUnits = breakEvenUnits;
    result.breakEvenRevenue = round(breakEvenUnits * sp, 0);
    result.roi = round((totalProfit / m) * 100, 1);
  } else if (m > 0 && profitPerUnit <= 0) {
    result.breakEvenUnits = Infinity;
    result.breakEvenRevenue = Infinity;
    result.roi = round((totalProfit / m) * 100, 1);
    result.warning =
      'Profit per unit is zero or negative — break-even not achievable';
  }

  return result;
}

/**
 * Calculate modal (capital) payback period.
 *
 * Determines how many days are needed to recover the initial capital
 * based on unit profit and average daily sales velocity.
 *
 * @param {Object}  params
 * @param {number}  params.modal          - Total capital/modal invested (IDR)
 * @param {number}  params.profitPerUnit  - Net profit per unit (IDR)
 * @param {number}  params.avgDailySales  - Average units sold per day
 * @param {number}  params.sellingPrice   - Selling price per unit (IDR)
 * @returns {Object} Payback analysis with days and months estimates
 */
export function calculateModalPayback({
  modal,
  profitPerUnit,
  avgDailySales,
  sellingPrice,
}) {
  const m = num(modal);
  const ppu = num(profitPerUnit);
  const ads = num(avgDailySales);
  const sp = num(sellingPrice);

  if (ppu <= 0) {
    return {
      modal: m,
      breakEvenUnits: Infinity,
      daysToBreakEven: Infinity,
      revenueToBreakEven: Infinity,
      isRecoverable: false,
      message:
        'Profit per unit must be positive to recover modal.',
    };
  }

  const breakEvenUnits = Math.ceil(m / ppu);
  const daysToBreakEven =
    ads > 0 ? round(breakEvenUnits / ads, 1) : Infinity;
  const revenueToBreakEven = round(breakEvenUnits * sp, 0);

  return {
    modal: m,
    profitPerUnit: ppu,
    avgDailySales: ads,
    sellingPrice: sp,
    breakEvenUnits,
    daysToBreakEven,
    revenueToBreakEven,
    isRecoverable: true,
    estimatedMonths:
      daysToBreakEven !== Infinity
        ? round(daysToBreakEven / 30, 1)
        : Infinity,
  };
}
