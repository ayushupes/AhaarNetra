const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export function isSupabaseClientConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

export async function supabaseSendEmailOtp(email) {
  if (!isSupabaseClientConfigured()) {
    throw new Error('Supabase Auth not configured in frontend');
  }
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/otp`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, create_user: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.msg || data.error_description || 'Could not send verification email.');
  }
  return data;
}

export async function supabaseVerifyEmailOtp(email, token) {
  if (!isSupabaseClientConfigured()) {
    throw new Error('Supabase Auth not configured in frontend');
  }
  const res = await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, token, type: 'email' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(data.msg || data.error_description || 'Invalid or expired code.');
  }
  return data;
}

export async function supabaseSignOut(accessToken) {
  if (!isSupabaseClientConfigured() || !accessToken) return;
  try {
    await fetch(`${SUPABASE_URL.replace(/\/$/, '')}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${accessToken}`,
      },
    });
  } catch {
    // Best-effort signout
  }
}
