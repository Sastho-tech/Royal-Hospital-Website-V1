/**
 * Sastho Website API: appointment requests go straight to the hospital's reception software.
 *
 * Off until VITE_SASTHO_TURNSTILE_SITE_KEY is set at build time (see DEPLOY-CLOUDFLARE.md).
 * The site key is public. The browser calls the API itself, because Sastho checks the
 * website's address and limits requests per visitor.
 */
const env = import.meta.env;
const BASE_URL = (env.VITE_SASTHO_API_URL || 'https://royal.sastho.app/api/v1').replace(/\/+$/, '');
export const TURNSTILE_SITE_KEY = env.VITE_SASTHO_TURNSTILE_SITE_KEY || '';
export const sasthoEnabled = Boolean(TURNSTILE_SITE_KEY);

async function call(path, { body, headers, timeoutMs = 20_000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  let answer;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit',
      signal: controller.signal,
    });
    answer = await response.json();
  } catch {
    // It is unknown whether the request arrived
    throw Object.assign(new Error('No answer from the booking service.'), { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok || !answer?.success) {
    throw Object.assign(new Error(answer?.error?.message || 'Request failed.'), {
      code: answer?.error?.code || 'INTERNAL_ERROR',
      requestId: answer?.error?.requestId,
    });
  }
  return answer.data;
}

export const sasthoApi = {
  getOptions: () => call('/guest/options', { timeoutMs: 8_000 }),
  getDoctors: () => call('/doctors'),
  getSlots: (doctorId, date) =>
    call(`/doctors/${encodeURIComponent(doctorId)}/slots?date=${encodeURIComponent(date)}`),
  sendCode: (phone, turnstileToken) => call('/guest/otp/send', { body: { phone, turnstileToken } }),
  createRequest: (body, idempotencyKey) =>
    call('/guest/requests', { body, headers: { 'Idempotency-Key': idempotencyKey } }),
  getStatus: (code, phone) => call('/guest/requests/status', { body: { code, phone } }),
};
