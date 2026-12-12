import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('aahar_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const PRODUCT_CACHE_KEY = 'aahar_offline_products_v1';

export function cacheProductOffline(barcode, analysisPayload) {
  if (!barcode || !analysisPayload) return;
  try {
    const existing = JSON.parse(localStorage.getItem(PRODUCT_CACHE_KEY) || '{}');
    // Only store non-sensitive public product, score, and ingredients (strip personalized notices)
    const publicCopy = {
      product: analysisPayload.product,
      health_score: analysisPayload.health_score,
      ingredients_analysis: analysisPayload.ingredients_analysis,
      quantity_guidance: analysisPayload.quantity_guidance,
      recall_alerts: analysisPayload.recall_alerts,
      data_provenance: analysisPayload.data_provenance,
      personalized_notices: [],
      cached_offline_at: new Date().toISOString(),
    };
    existing[barcode] = publicCopy;
    const keys = Object.keys(existing);
    if (keys.length > 25) {
      delete existing[keys[0]];
    }
    localStorage.setItem(PRODUCT_CACHE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }
}

export function getOfflineCachedProduct(barcode) {
  try {
    const existing = JSON.parse(localStorage.getItem(PRODUCT_CACHE_KEY) || '{}');
    return existing[barcode] || null;
  } catch {
    return null;
  }
}

export function recordGuestScan(product) {
  if (!product) return;
  try {
    const key = 'aahar_guest_history_v1';
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const filtered = list.filter((x) => x.barcode !== product.barcode && x.id !== product.id);
    filtered.unshift({
      id: product.id,
      barcode: product.barcode,
      name: product.name,
      brand_name: product.brand_name,
      category_name: product.category_name,
      scanned_at: new Date().toISOString(),
    });
    localStorage.setItem(key, JSON.stringify(filtered.slice(0, 25)));
  } catch {
    // Ignore storage errors
  }
}

export function getGuestScanHistory() {
  try {
    return JSON.parse(localStorage.getItem('aahar_guest_history_v1') || '[]');
  } catch {
    return [];
  }
}

export { API_BASE };
