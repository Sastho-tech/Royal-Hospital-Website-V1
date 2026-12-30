const API_BASE = '/api';

// CSRF token is held strictly in JS memory (never localStorage or sessionStorage).
// Session authentication itself relies exclusively on HttpOnly server cookies.
let adminCsrfToken = '';
let sessionExpiredHandler = null;

export function setAdminCsrfToken(token) {
  adminCsrfToken = token || '';
}

export function getAdminCsrfToken() {
  return adminCsrfToken;
}

export function setSessionExpiredHandler(fn) {
  sessionExpiredHandler = typeof fn === 'function' ? fn : null;
}

// Public pages share answers for a minute, so going back or switching pages is instant
const CACHE_MS = 60_000;
const publicCache = new Map();

function cachedGet(path) {
  const hit = publicCache.get(path);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;
  const promise = request(path).catch((err) => {
    publicCache.delete(path);
    throw err;
  });
  publicCache.set(path, { promise, at: Date.now() });
  return promise;
}

async function request(path, options = {}, { admin = false, credentials = false } = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {}),
  };

  if (admin && method !== 'GET' && method !== 'HEAD') {
    headers['X-Requested-With'] = 'XMLHttpRequest';
    if (adminCsrfToken) {
      headers['X-CSRF-Token'] = adminCsrfToken;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: admin || credentials ? 'include' : 'same-origin',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      admin &&
      res.status === 401 &&
      (data.code === 'SESSION_EXPIRED' || data.code === 'SESSION_INVALID') &&
      sessionExpiredHandler
    ) {
      sessionExpiredHandler(data.error || 'Session expired. Please sign in again.');
    }
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.code = data.code || '';
    err.data = data;
    throw err;
  }
  // Staff may have changed what the public pages show
  if (admin && method !== 'GET') publicCache.clear();
  return data;
}

export const api = {
  // Public Hospital Website endpoints
  getHospitalInfo: () => request('/hospital'),
  getDoctors: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return cachedGet(`/doctors${query ? `?${query}` : ''}`);
  },
  getDoctor: (slug) => cachedGet(`/doctors/${encodeURIComponent(slug)}`),
  getServices: () => cachedGet('/services'),
  getService: (slug) => cachedGet(`/services/${encodeURIComponent(slug)}`),
  getGallery: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return cachedGet(`/gallery${query ? `?${query}` : ''}`);
  },
  getSiteContent: () => cachedGet('/site-content'),
  getJournal: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return cachedGet(`/blog${query ? `?${query}` : ''}`);
  },
  getArticle: (slug) => cachedGet(`/blog/${encodeURIComponent(slug)}`),
  createAppointment: (payload) =>
    request('/appointments', { method: 'POST', body: JSON.stringify(payload) }, { credentials: true }),
  /** For the list in the admin portal. The visitor's request itself is already in Sastho. */
  recordSasthoRequest: (payload) => {
    const send = () =>
      request('/appointments/sastho', { method: 'POST', body: JSON.stringify(payload), keepalive: true });
    const sendAgain = () => new Promise((resolve) => setTimeout(resolve, 3000)).then(send);
    send().catch(sendAgain).catch(() => {});
  },
  getAppointment: (reference) =>
    request(`/appointments/${encodeURIComponent(reference)}`, {}, { credentials: true }),
  updateAppointment: (reference, payload) =>
    request(
      `/appointments/${encodeURIComponent(reference)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      { credentials: true }
    ),
  createInquiry: (payload) =>
    request('/inquiries', { method: 'POST', body: JSON.stringify(payload) }),

  // Isolated Patient Auth endpoints (separate from Admin Auth; no OTP)
  registerPatient: (payload) =>
    request('/patient/auth/register', { method: 'POST', body: JSON.stringify(payload) }, { credentials: true }),
  loginPatient: (payload) =>
    request('/patient/auth/login', { method: 'POST', body: JSON.stringify(payload) }, { credentials: true }),
  logoutPatient: () =>
    request('/patient/auth/logout', { method: 'POST' }, { credentials: true }),
  getPatientMe: () => request('/patient/auth/me', {}, { credentials: true }),
  getPatientAppointments: () => request('/patient/auth/appointments', {}, { credentials: true }),

  // Admin Portal Authentication & Session endpoints
  getAdminAuthStatus: () => request('/admin/auth/status', {}, { admin: true }),
  bootstrapSuperAdmin: (payload) =>
    request('/admin/auth/bootstrap', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  loginAdmin: (payload) =>
    request('/admin/auth/login', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  logoutAdmin: () => request('/admin/auth/logout', { method: 'POST' }, { admin: true }),
  getAdminMe: () => request('/admin/auth/me', {}, { admin: true }),
  forgotAdminPassword: (email) =>
    request('/admin/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }, { admin: true }),
  resetAdminPassword: (payload) =>
    request('/admin/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  changeAdminPassword: (payload) =>
    request('/admin/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),

  setupAdminMfa: () => request('/admin/auth/mfa/setup', { method: 'POST' }, { admin: true }),
  enableAdminMfa: (code) =>
    request('/admin/auth/mfa/enable', { method: 'POST', body: JSON.stringify({ code }) }, { admin: true }),
  disableAdminMfa: (currentPassword) =>
    request(
      '/admin/auth/mfa/disable',
      { method: 'POST', body: JSON.stringify({ currentPassword }) },
      { admin: true }
    ),

  getAdminPermissions: () => request('/admin/permissions', {}, { admin: true }),
  getAdminSessions: () => request('/admin/sessions', {}, { admin: true }),
  revokeAdminSession: (id) =>
    request(`/admin/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }, { admin: true }),

  // Admin Staff, Roles, Audit Logs, Settings, Patients & Reports
  getAdminUsers: () => request('/admin/users', {}, { admin: true }),
  createAdminUser: (payload) =>
    request('/admin/users', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminUser: (id, payload) =>
    request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }, { admin: true }),
  disableAdminUser: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}/disable`, { method: 'POST' }, { admin: true }),
  suspendAdminUser: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}/suspend`, { method: 'POST' }, { admin: true }),
  activateAdminUser: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}/activate`, { method: 'POST' }, { admin: true }),
  revokeAdminUserSessions: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}/revoke-sessions`, { method: 'POST' }, { admin: true }),
  triggerAdminUserPasswordReset: (id) =>
    request(`/admin/users/${encodeURIComponent(id)}/trigger-password-reset`, { method: 'POST' }, { admin: true }),

  getAdminRoles: () => request('/admin/roles', {}, { admin: true }),
  createAdminRole: (payload) =>
    request('/admin/roles', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminRolePermissions: (roleId, permissions) =>
    request(
      `/admin/roles/${encodeURIComponent(roleId)}/permissions`,
      { method: 'PATCH', body: JSON.stringify({ permissions }) },
      { admin: true }
    ),

  getAdminActivityLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/admin/activity-logs${query ? `?${query}` : ''}`, {}, { admin: true });
  },
  getAdminSettings: () => request('/admin/settings', {}, { admin: true }),
  getAdminReports: () => request('/admin/reports', {}, { admin: true }),

  getAdminPatients: (search = '') => {
    const query = search ? `?${new URLSearchParams({ search }).toString()}` : '';
    return request(`/admin/patients${query}`, {}, { admin: true });
  },
  createAdminPatient: (payload) =>
    request('/admin/patients', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminPatient: (id, payload) =>
    request(`/admin/patients/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }, { admin: true }),

  // Admin Hospital CMS & Operations endpoints
  getAdminOverview: () => request('/admin/overview', {}, { admin: true }),
  uploadAdminImage: (dataUrl) =>
    request('/admin/upload', { method: 'POST', body: JSON.stringify({ dataUrl }) }, { admin: true }),

  getAdminDoctors: () => request('/admin/doctors', {}, { admin: true }),
  createAdminDoctor: (payload) =>
    request('/admin/doctors', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminDoctor: (id, payload) =>
    request(
      `/admin/doctors/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      { admin: true }
    ),
  readAdminDoctorSasthoTimes: (id) =>
    request(`/admin/doctors/${encodeURIComponent(id)}/sastho-times`, { method: 'POST' }, { admin: true }),
  deleteAdminDoctor: (id) =>
    request(`/admin/doctors/${encodeURIComponent(id)}`, { method: 'DELETE' }, { admin: true }),
  reorderAdminDoctors: (orderedIds) =>
    request(
      '/admin/doctors/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      { admin: true }
    ),

  getAdminInquiries: () => request('/admin/inquiries', {}, { admin: true }),

  getAdminAppointments: () => request('/admin/appointments', {}, { admin: true }),
  createAdminAppointment: (payload) =>
    request('/admin/appointments', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminAppointment: (reference, payload) =>
    request(
      `/admin/appointments/${encodeURIComponent(reference)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      { admin: true }
    ),

  getAdminGallery: () => request('/admin/gallery', {}, { admin: true }),
  createAdminGalleryItem: (payload) =>
    request('/admin/gallery', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminGalleryItem: (id, payload) =>
    request(
      `/admin/gallery/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      { admin: true }
    ),
  deleteAdminGalleryItem: (id) =>
    request(`/admin/gallery/${encodeURIComponent(id)}`, { method: 'DELETE' }, { admin: true }),
  reorderAdminGallery: (orderedIds) =>
    request(
      '/admin/gallery/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      { admin: true }
    ),

  getAdminBlogPosts: () => request('/admin/blog', {}, { admin: true }),
  createAdminBlogPost: (payload) =>
    request('/admin/blog', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminBlogPost: (id, payload) =>
    request(
      `/admin/blog/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      { admin: true }
    ),
  deleteAdminBlogPost: (id) =>
    request(`/admin/blog/${encodeURIComponent(id)}`, { method: 'DELETE' }, { admin: true }),
  reorderAdminBlog: (orderedIds) =>
    request(
      '/admin/blog/reorder',
      { method: 'PUT', body: JSON.stringify({ orderedIds }) },
      { admin: true }
    ),

  getAdminServices: () => request('/admin/services', {}, { admin: true }),
  createAdminService: (payload) =>
    request('/admin/services', { method: 'POST', body: JSON.stringify(payload) }, { admin: true }),
  updateAdminService: (kind, slug, payload) =>
    request(
      `/admin/services/${encodeURIComponent(kind)}/${encodeURIComponent(slug)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      { admin: true }
    ),
  deleteAdminService: (kind, slug) =>
    request(
      `/admin/services/${encodeURIComponent(kind)}/${encodeURIComponent(slug)}`,
      { method: 'DELETE' },
      { admin: true }
    ),
  reorderAdminServices: (kind, orderedSlugs) =>
    request(
      `/admin/services/${encodeURIComponent(kind)}/reorder`,
      { method: 'PUT', body: JSON.stringify({ orderedSlugs }) },
      { admin: true }
    ),

  getAdminSiteContent: () => request('/admin/site-content', {}, { admin: true }),
  updateAdminSiteContent: (content) =>
    request('/admin/site-content', { method: 'PUT', body: JSON.stringify({ content }) }, { admin: true }),
  resetAdminSiteContent: (pageKey = '') =>
    request(
      '/admin/site-content/reset',
      { method: 'POST', body: JSON.stringify({ pageKey }) },
      { admin: true }
    ),
};
