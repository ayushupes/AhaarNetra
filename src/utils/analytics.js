import { API_BASE } from '../services/api';

const ANALYTICS_KEY = 'aahar_analytics_events_v1';
const SESSION_KEY = 'aahar_session_started_v1';
const UTM_KEY = 'aahar_utm_attribution_v1';

const SENSITIVE_PROP_KEYS = new Set([
  'email',
  'name',
  'full_name',
  'allergies',
  'health_considerations',
  'message',
  'query',
  'raw_text',
]);

function sanitizeProps(props = {}) {
  const safe = {};
  for (const [k, v] of Object.entries(props || {})) {
    if (SENSITIVE_PROP_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === 'string') safe[k] = v.slice(0, 80);
    else if (typeof v === 'number' || typeof v === 'boolean') safe[k] = v;
  }
  return safe;
}

export function captureUtmParams() {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const utm = {
      utm_source: params.get('utm_source'),
      utm_medium: params.get('utm_medium'),
      utm_campaign: params.get('utm_campaign'),
    };
    if (utm.utm_source || utm.utm_medium || utm.utm_campaign) {
      localStorage.setItem(UTM_KEY, JSON.stringify(utm));
    }
    return JSON.parse(localStorage.getItem(UTM_KEY) || '{}');
  } catch {
    return {};
  }
}

export function trackEvent(eventName, props = {}) {
  if (!eventName || typeof window === 'undefined') return;
  try {
    const utm = captureUtmParams();
    const record = {
      event: eventName,
      ts: new Date().toISOString(),
      props: sanitizeProps(props),
      ...(utm.utm_source ? { utm_source: utm.utm_source } : {}),
      ...(utm.utm_campaign ? { utm_campaign: utm.utm_campaign } : {}),
    };

    const existing = JSON.parse(localStorage.getItem(ANALYTICS_KEY) || '[]');
    existing.unshift(record);
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(existing.slice(0, 100)));

    // Best-effort non-blocking backend beacon when endpoint is available
    if (navigator.onLine && typeof fetch === 'function') {
      fetch(`${API_BASE}/analytics/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Analytics must never interrupt user flow
  }
}

export function initAppTelemetry() {
  if (typeof window === 'undefined') return;
  try {
    const alreadyStarted = sessionStorage.getItem(SESSION_KEY);
    if (alreadyStarted) return;
    sessionStorage.setItem(SESSION_KEY, '1');
    const priorVisits = Number(localStorage.getItem('aahar_visit_count_v1') || '0');
    localStorage.setItem('aahar_visit_count_v1', String(priorVisits + 1));
    trackEvent('app_opened');
    if (priorVisits > 0) {
      trackEvent('return_visit', { visit_number: priorVisits + 1 });
    }
  } catch {
    // Ignore
  }
}
