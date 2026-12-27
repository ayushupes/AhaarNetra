const GUEST_LOG_KEY = 'aahar_guest_food_log_v1';
const WATER_KEY = 'aahar_daily_water_v1';

export const MEAL_SLOTS = ['breakfast', 'lunch', 'snacks', 'dinner'];

export function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getGuestFoodLogs() {
  try {
    const list = JSON.parse(localStorage.getItem(GUEST_LOG_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveGuestFoodLogs(list) {
  try {
    localStorage.setItem(GUEST_LOG_KEY, JSON.stringify(list.slice(0, 120)));
  } catch {
    // Ignore storage quota errors
  }
}

export function addGuestFoodLog(entry) {
  const logs = getGuestFoodLogs();
  const record = {
    id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    product_id: entry.product_id || null,
    barcode: entry.barcode || null,
    product_name: entry.product_name || 'Logged Food',
    meal_type: MEAL_SLOTS.includes(entry.meal_type) ? entry.meal_type : 'snacks',
    amount: Number(entry.amount) || 1,
    unit: entry.unit || 'serving',
    quantity: Number(entry.grams) || 30,
    calories: entry.calories ?? null,
    sugar_g: entry.sugar_g ?? null,
    sodium_mg: entry.sodium_mg ?? null,
    protein_g: entry.protein_g ?? null,
    fiber_g: entry.fiber_g ?? null,
    saturated_fat_g: entry.saturated_fat_g ?? null,
    logged_date: entry.logged_date || todayIsoDate(),
  };
  saveGuestFoodLogs([record, ...logs]);
  return record;
}

export function updateGuestFoodLog(logId, updates) {
  const logs = getGuestFoodLogs();
  const next = logs.map((item) => (item.id === logId ? { ...item, ...updates } : item));
  saveGuestFoodLogs(next);
  return next;
}

export function deleteGuestFoodLog(logId) {
  const logs = getGuestFoodLogs().filter((item) => item.id !== logId);
  saveGuestFoodLogs(logs);
  return logs;
}

export function summarizeFoodLogs(logs) {
  const today = todayIsoDate();
  const todayTotals = { calories: 0, protein_g: 0, sugar_g: 0, sodium_mg: 0, fiber_g: 0 };
  const periodTotals = { calories: 0, protein_g: 0, sugar_g: 0, sodium_mg: 0, fiber_g: 0 };
  const daysSet = new Set();

  for (const item of logs) {
    if (item.logged_date) daysSet.add(item.logged_date);
    periodTotals.calories += Number(item.calories || 0);
    periodTotals.protein_g += Number(item.protein_g || 0);
    periodTotals.sugar_g += Number(item.sugar_g || 0);
    periodTotals.sodium_mg += Number(item.sodium_mg || 0);
    periodTotals.fiber_g += Number(item.fiber_g || 0);

    if (item.logged_date === today) {
      todayTotals.calories += Number(item.calories || 0);
      todayTotals.protein_g += Number(item.protein_g || 0);
      todayTotals.sugar_g += Number(item.sugar_g || 0);
      todayTotals.sodium_mg += Number(item.sodium_mg || 0);
      todayTotals.fiber_g += Number(item.fiber_g || 0);
    }
  }

  return {
    today_totals: {
      calories: Math.round(todayTotals.calories),
      protein_g: Math.round(todayTotals.protein_g * 10) / 10,
      sugar_g: Math.round(todayTotals.sugar_g * 10) / 10,
      sodium_mg: Math.round(todayTotals.sodium_mg),
      fiber_g: Math.round(todayTotals.fiber_g * 10) / 10,
    },
    period_totals: {
      calories: Math.round(periodTotals.calories),
      protein_g: Math.round(periodTotals.protein_g * 10) / 10,
      sugar_g: Math.round(periodTotals.sugar_g * 10) / 10,
      sodium_mg: Math.round(periodTotals.sodium_mg),
      fiber_g: Math.round(periodTotals.fiber_g * 10) / 10,
    },
    active_days: daysSet.size,
  };
}

export function getWaterByDate(dateStr = todayIsoDate()) {
  try {
    const map = JSON.parse(localStorage.getItem(WATER_KEY) || '{}');
    return Number(map[dateStr] || 0);
  } catch {
    return 0;
  }
}

export function adjustWaterForDate(deltaMl, dateStr = todayIsoDate()) {
  try {
    const map = JSON.parse(localStorage.getItem(WATER_KEY) || '{}');
    const nextVal = Math.max(0, Math.min(6000, Number(map[dateStr] || 0) + deltaMl));
    map[dateStr] = nextVal;
    localStorage.setItem(WATER_KEY, JSON.stringify(map));
    return nextVal;
  } catch {
    return 0;
  }
}

export function getWaterHistorySummary() {
  try {
    const map = JSON.parse(localStorage.getItem(WATER_KEY) || '{}');
    const vals = Object.values(map).map(Number).filter((n) => !Number.isNaN(n));
    if (vals.length === 0) return { avgPct: 0, daysHitTarget: 0 };
    const recent = vals.slice(-7);
    const avgMl = recent.reduce((a, b) => a + b, 0) / recent.length;
    return {
      avgPct: Math.min(100, Math.round((avgMl / 2500) * 100)),
      daysHitTarget: recent.filter((v) => v >= 2000).length,
    };
  } catch {
    return { avgPct: 0, daysHitTarget: 0 };
  }
}
