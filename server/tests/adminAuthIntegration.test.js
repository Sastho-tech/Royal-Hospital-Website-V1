import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createDatabase, setDbForTesting } from '../db/database.js';
import { createApp } from '../index.js';
import { createAdminAuthRouter } from '../routes/adminAuth.js';
import { provisionInitialSuperAdmin } from '../scripts/provisionSuperAdmin.js';
import { createSlidingWindowRateLimiter } from '../utils/rateLimiter.js';
import { generateTotpCode } from '../utils/securityCrypto.js';

/**
 * Lightweight stateful cookie-jar HTTP client for integration tests.
 */
function createHttpClient(baseUrl) {
  const cookies = new Map();
  let csrfToken = '';

  function buildCookieHeader() {
    return Array.from(cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  function absorbSetCookies(headers) {
    const setCookies =
      typeof headers.getSetCookie === 'function'
        ? headers.getSetCookie()
        : headers.get('set-cookie')
          ? [headers.get('set-cookie')]
          : [];

    for (const raw of setCookies) {
      const firstPart = String(raw).split(';')[0];
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (!val || /Max-Age=0/i.test(raw)) {
        cookies.delete(name);
      } else {
        cookies.set(name, val);
      }
    }
    return setCookies;
  }

  return {
    get cookies() {
      return cookies;
    },
    get csrfToken() {
      return csrfToken;
    },
    setCsrfToken(token) {
      csrfToken = token;
    },
    setCookie(name, value) {
      cookies.set(name, value);
    },
    clearCookies() {
      cookies.clear();
      csrfToken = '';
    },
    async request(method, pathname, { body, headers = {}, includeCsrf = true } = {}) {
      const reqHeaders = {
        Origin: baseUrl,
        ...headers,
      };
      if (body !== undefined) {
        reqHeaders['Content-Type'] = 'application/json';
      }
      const cookieHeader = buildCookieHeader();
      if (cookieHeader) {
        reqHeaders.Cookie = cookieHeader;
      }
      if (
        includeCsrf &&
        csrfToken &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())
      ) {
        reqHeaders['X-CSRF-Token'] = csrfToken;
      }

      const res = await fetch(`${baseUrl}${pathname}`, {
        method,
        headers: reqHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

      const setCookies = absorbSetCookies(res.headers);
      let data = null;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        data = await res.json();
        if (data && typeof data.csrfToken === 'string') {
          csrfToken = data.csrfToken;
        }
      } else {
        data = await res.text();
      }

      return { status: res.status, headers: res.headers, setCookies, data };
    },
  };
}

test('Hospital Admin Authentication, RBAC, Security Controls & Patient Domain Isolation', async (t) => {
  // Keep bookings and site content in a temporary file, away from real local data
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'royal-test-'));
  process.env.SITE_DATA_PATH = path.join(dataDir, 'db.json');

  // Fresh isolated in-memory SQLite database with full migrations + RBAC seed
  const testDb = createDatabase(':memory:');
  setDbForTesting(testDb);

  // Inject test-controlled rate limiters so we can verify 429 deterministically
  const loginLimiter = createSlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 50 });
  const recoveryLimiter = createSlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 20 });

  const app = createApp({
    adminAuthRouter: createAdminAuthRouter({
      loginRateLimiter: loginLimiter,
      recoveryRateLimiter: recoveryLimiter,
    }),
  });

  const server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    testDb.close();
    setDbForTesting(null);
    delete process.env.SITE_DATA_PATH;
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  const superAdminPass = 'RoyalSuper#2026!';
  const superAdminEmail = 'director@royalhospital.test';
  const superAdminUsername = 'royal_director';

  // 1. Unauthenticated public & admin boundary checks
  await t.test('public hospital APIs work without login while admin APIs reject unauthenticated requests', async () => {
    const anon = createHttpClient(baseUrl);

    const docsRes = await anon.request('GET', '/api/doctors');
    assert.equal(docsRes.status, 200);
    assert.ok(Array.isArray(docsRes.data.doctors || docsRes.data));

    const servicesRes = await anon.request('GET', '/api/services');
    assert.equal(servicesRes.status, 200);

    const statusRes = await anon.request('GET', '/api/admin/auth/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.bootstrapRequired, true);
    assert.equal(statusRes.data.hasSuperAdmin, false);

    // Every protected admin API must return 401 when unauthenticated
    for (const protectedPath of [
      '/api/admin/auth/me',
      '/api/admin/overview',
      '/api/admin/users',
      '/api/admin/roles',
      '/api/admin/activity-logs',
      '/api/admin/patients',
      '/api/admin/settings',
    ]) {
      const res = await anon.request('GET', protectedPath);
      assert.equal(res.status, 401, `${protectedPath} must return 401 unauthenticated`);
    }
  });

  // 2. Initial Super Admin provisioning & bootstrap permanent lockout
  await t.test('initial Super Admin provisioning rejects weak passwords, blocks duplicates, and locks web bootstrap', async () => {
    assert.throws(
      () =>
        provisionInitialSuperAdmin({
          db: testDb,
          fullName: 'Weak Pass',
          email: superAdminEmail,
          username: superAdminUsername,
          password: 'password123',
        }),
      /Password must/
    );

    const created = provisionInitialSuperAdmin({
      db: testDb,
      fullName: 'Dr. Mahmudul Hasan',
      email: superAdminEmail,
      username: superAdminUsername,
      password: superAdminPass,
    });
    assert.equal(created.role, 'super_admin');
    assert.equal(created.email, superAdminEmail);

    // Duplicate Super Admin provisioning must fail
    assert.throws(
      () =>
        provisionInitialSuperAdmin({
          db: testDb,
          fullName: 'Duplicate Admin',
          email: 'dup@royalhospital.test',
          username: 'dup_admin',
          password: 'AnotherStrong#2026!',
        }),
      /already exists/
    );

    // Web bootstrap endpoint is now permanently locked (403)
    const anon = createHttpClient(baseUrl);
    const bootRes = await anon.request('POST', '/api/admin/auth/bootstrap', {
      body: {
        fullName: 'Rogue Admin',
        email: 'rogue@royalhospital.test',
        username: 'rogue_admin',
        password: 'RogueStrong#2026!',
      },
    });
    assert.equal(bootRes.status, 403);
    assert.equal(bootRes.data.code, 'BOOTSTRAP_LOCKED');

    // Audit log recorded provisioning
    const logRow = testDb
      .prepare("SELECT action, module FROM admin_activity_logs WHERE action = 'super_admin.provisioned'")
      .get();
    assert.ok(logRow, 'Provisioning must be logged to admin_activity_logs');
  });

  // 3. Valid login, HttpOnly cookie, Remember Me, Session Fixation Protection & CSRF enforcement
  const superClient = createHttpClient(baseUrl);
  await t.test('valid login sets HttpOnly cookie, rotates session against fixation, and enforces CSRF token', async () => {
    // Seed a fake pre-existing cookie to test session fixation defense
    superClient.setCookie('royal_admin_session', 'attacker-preplanted-token');

    const loginRes = await superClient.request('POST', '/api/admin/auth/login', {
      body: {
        identifier: superAdminUsername, // also verifies username login
        password: superAdminPass,
        rememberMe: true,
      },
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.data.user.role, 'super_admin');
    assert.ok(loginRes.data.csrfToken);

    const cookieLine = loginRes.setCookies.find((c) => c.startsWith('royal_admin_session='));
    assert.ok(cookieLine, 'Login must emit royal_admin_session cookie');
    assert.ok(cookieLine.includes('HttpOnly'), 'Session cookie must be HttpOnly');
    assert.notEqual(
      superClient.cookies.get('royal_admin_session'),
      'attacker-preplanted-token',
      'Session fixation: fresh session token must replace any pre-existing cookie'
    );

    // Auth/me works with HttpOnly cookie
    const meRes = await superClient.request('GET', '/api/admin/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.email, superAdminEmail);

    // Mutating request WITHOUT CSRF token must be rejected with 403
    const noCsrfRes = await superClient.request('POST', '/api/admin/roles', {
      body: { name: 'Blocked Role', permissions: ['dashboard.view'] },
      includeCsrf: false,
    });
    assert.equal(noCsrfRes.status, 403);
    assert.equal(noCsrfRes.data.code, 'CSRF_TOKEN_MISSING');

    // Mutating request WITH INVALID CSRF token must be rejected with 403
    const badCsrfRes = await superClient.request('POST', '/api/admin/roles', {
      body: { name: 'Blocked Role', permissions: ['dashboard.view'] },
      includeCsrf: false,
      headers: { 'X-CSRF-Token': 'tampered-csrf-value' },
    });
    assert.equal(badCsrfRes.status, 403);
    assert.equal(badCsrfRes.data.code, 'CSRF_TOKEN_INVALID');

    // Authenticated GET /api/admin/settings works for Super Admin
    const settingsRes = await superClient.request('GET', '/api/admin/settings');
    assert.equal(settingsRes.status, 200);
    assert.ok(settingsRes.data.security.passwordHashing.includes('scrypt'));
  });

  // 4. Create Staff Accounts for all remaining 5 roles and test full backend RBAC matrix
  const staffPasswords = {
    hospital_admin: 'HospAdmin#2026!',
    content_manager: 'ContentMgr#2026!',
    receptionist: 'FrontDesk#2026!',
    doctor: 'DoctorCare#2026!',
    department_manager: 'DeptLead#2026!',
  };

  const staffIds = {};

  await t.test('Super Admin provisions staff across all 5 remaining hospital roles', async () => {
    const accounts = [
      {
        fullName: 'Farhana Akter',
        email: 'hadmin@royalhospital.test',
        username: 'farhana_ha',
        role: 'hospital_admin',
        departmentId: 'Administration',
      },
      {
        fullName: 'Tanvir Ahmed',
        email: 'content@royalhospital.test',
        username: 'tanvir_cm',
        role: 'content_manager',
        departmentId: 'Communications',
      },
      {
        fullName: 'Nusrat Jahan',
        email: 'reception@royalhospital.test',
        username: 'nusrat_rec',
        role: 'receptionist',
        departmentId: 'Front Desk',
      },
      {
        fullName: 'Dr. Harun-Ur-Rashid',
        email: 'doctor@royalhospital.test',
        username: 'dr_harun',
        role: 'doctor',
        departmentId: 'ENT',
        doctorId: 'dr-harun-ur-rashid',
      },
      {
        fullName: 'Prof. Nasrin Sultana',
        email: 'deptmgr@royalhospital.test',
        username: 'nasrin_dept',
        role: 'department_manager',
        departmentId: 'ENT',
      },
    ];

    for (const acc of accounts) {
      const res = await superClient.request('POST', '/api/admin/users', {
        body: {
          ...acc,
          password: staffPasswords[acc.role],
        },
      });
      assert.equal(res.status, 201, `Creating ${acc.role} failed: ${JSON.stringify(res.data)}`);
      assert.equal(res.data.user.role, acc.role);
      staffIds[acc.role] = res.data.user.id;
    }
  });

  await t.test('backend RBAC enforces least privilege and prevents privilege escalation across all roles', async () => {
    async function loginAs(email, password) {
      const client = createHttpClient(baseUrl);
      const res = await client.request('POST', '/api/admin/auth/login', {
        body: { identifier: email, password },
      });
      assert.equal(res.status, 200, `Login failed for ${email}: ${JSON.stringify(res.data)}`);
      return client;
    }

    // A) Content Manager: allowed blog/gallery/content, DENIED staff, roles, patients, appointments, settings
    const cm = await loginAs('content@royalhospital.test', staffPasswords.content_manager);
    assert.equal((await cm.request('GET', '/api/admin/overview')).status, 200);
    assert.equal((await cm.request('GET', '/api/admin/blog')).status, 200);
    assert.equal((await cm.request('GET', '/api/admin/gallery')).status, 200);
    assert.equal((await cm.request('GET', '/api/admin/users')).status, 403);
    assert.equal((await cm.request('GET', '/api/admin/roles')).status, 403);
    assert.equal((await cm.request('GET', '/api/admin/patients')).status, 403);
    assert.equal((await cm.request('GET', '/api/admin/appointments')).status, 403);
    assert.equal((await cm.request('GET', '/api/admin/settings')).status, 403);

    // B) Receptionist: allowed appointments & patients, DENIED staff, roles, blog, gallery
    const rec = await loginAs('reception@royalhospital.test', staffPasswords.receptionist);
    assert.equal((await rec.request('GET', '/api/admin/appointments')).status, 200);
    assert.equal((await rec.request('GET', '/api/admin/patients')).status, 200);
    assert.equal((await rec.request('GET', '/api/admin/users')).status, 403);
    assert.equal((await rec.request('GET', '/api/admin/blog')).status, 403);
    assert.equal((await rec.request('GET', '/api/admin/gallery')).status, 403);

    // C) Doctor: allowed own schedule/appointments only, DENIED other doctors & staff
    const doc = await loginAs('doctor@royalhospital.test', staffPasswords.doctor);
    const docList = await doc.request('GET', '/api/admin/doctors');
    assert.equal(docList.status, 200);
    const docRows = docList.data.doctors || docList.data;
    assert.equal(docRows.length, 1);
    assert.equal(docRows[0].slug, 'dr-harun-ur-rashid');

    // Trying to edit another doctor must be rejected with 403
    const otherDocPut = await doc.request('PUT', '/api/admin/doctors/dr-md-ashik-iqbal', {
      body: { chamberDays: ['Mon'] },
    });
    assert.equal(otherDocPut.status, 403);
    assert.equal(otherDocPut.data.code, 'SCOPE_FORBIDDEN');
    assert.equal((await doc.request('GET', '/api/admin/users')).status, 403);

    // D) Department Manager: scoped to ENT department
    const dept = await loginAs('deptmgr@royalhospital.test', staffPasswords.department_manager);
    const deptDocs = await dept.request('GET', '/api/admin/doctors');
    assert.equal(deptDocs.status, 200);
    const deptRows = deptDocs.data.doctors || deptDocs.data;
    assert.ok(deptRows.length >= 1);
    assert.ok(
      deptRows.every(
        (d) =>
          String(d.specialty).toLowerCase().includes('ent') ||
          (Array.isArray(d.filterTags) && d.filterTags.some((t) => String(t).toLowerCase() === 'ent'))
      ),
      'Department manager should only receive doctors in their assigned department'
    );
    assert.equal((await dept.request('GET', '/api/admin/users')).status, 403);
    assert.equal((await dept.request('GET', '/api/admin/roles')).status, 403);

    // E) Hospital Admin: manages doctors/appointments/content/reports, CANNOT access Staff/Roles/Settings/Audit Logs
    const ha = await loginAs('hadmin@royalhospital.test', staffPasswords.hospital_admin);
    assert.equal((await ha.request('GET', '/api/admin/doctors')).status, 200);
    assert.equal((await ha.request('GET', '/api/admin/reports')).status, 200);
    assert.equal((await ha.request('GET', '/api/admin/users')).status, 403);
    assert.equal((await ha.request('GET', '/api/admin/roles')).status, 403);
    assert.equal((await ha.request('GET', '/api/admin/settings')).status, 403);

    const escalateRes = await ha.request('POST', '/api/admin/users', {
      body: {
        fullName: 'Illegal Escalation',
        email: 'escalate@royalhospital.test',
        username: 'escalate_sa',
        role: 'super_admin',
        password: 'Escalate#2026!',
      },
    });
    assert.equal(escalateRes.status, 403, 'Hospital Admin must NOT be able to create a Super Admin');
  });

  // 5. Invalid Login, Generic Error, Progressive Brute-Force Lockout & Rate Limiting
  await t.test('invalid logins return generic non-enumerating errors and trigger progressive brute-force lockout', async () => {
    const attacker = createHttpClient(baseUrl);

    const unknownUserRes = await attacker.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'nonexistent@royalhospital.test', password: 'WrongPassword#123' },
    });
    assert.equal(unknownUserRes.status, 401);

    const wrongPassRes = await attacker.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: 'WrongPassword#123' },
    });
    assert.equal(wrongPassRes.status, 401);
    assert.equal(
      unknownUserRes.data.error,
      wrongPassRes.data.error,
      'Unknown account and wrong password must return identical generic error message'
    );

    // Exhaust 4 more attempts (total 5 failed attempts on receptionist) to trigger 5-min lockout
    for (let i = 0; i < 4; i += 1) {
      await attacker.request('POST', '/api/admin/auth/login', {
        body: { identifier: 'reception@royalhospital.test', password: 'WrongPassword#123' },
      });
    }

    // 6th attempt even with CORRECT password must now be locked (429 ACCOUNT_LOCKED)
    const lockedRes = await attacker.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: staffPasswords.receptionist },
    });
    assert.equal(lockedRes.status, 429);
    assert.equal(lockedRes.data.code, 'ACCOUNT_LOCKED');

    // Unlock account for subsequent tests
    testDb
      .prepare('UPDATE staff_users SET failed_login_attempts = 0, locked_until = NULL WHERE email = ?')
      .run('reception@royalhospital.test');
  });

  // 6. Disabled & Suspended Account Login Rejection + Immediate Session Revocation
  await t.test('disabling or suspending an account revokes active sessions immediately and blocks login', async () => {
    const cmClient = createHttpClient(baseUrl);
    const loginRes = await cmClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'content@royalhospital.test', password: staffPasswords.content_manager },
    });
    assert.equal(loginRes.status, 200);
    assert.equal((await cmClient.request('GET', '/api/admin/auth/me')).status, 200);

    // Super Admin disables Content Manager
    const disableRes = await superClient.request('POST', `/api/admin/users/${staffIds.content_manager}/disable`);
    assert.equal(disableRes.status, 200);

    // Previously active Content Manager session must IMMEDIATELY fail with 401
    const afterDisableMe = await cmClient.request('GET', '/api/admin/auth/me');
    assert.equal(afterDisableMe.status, 401);

    // Disabled user login must be blocked (403)
    const disabledLogin = await cmClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'content@royalhospital.test', password: staffPasswords.content_manager },
    });
    assert.equal(disabledLogin.status, 403);
    assert.equal(disabledLogin.data.code, 'ACCOUNT_DISABLED');

    // Suspend & re-activate verification
    await superClient.request('POST', `/api/admin/users/${staffIds.content_manager}/suspend`);
    const suspendedLogin = await cmClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'content@royalhospital.test', password: staffPasswords.content_manager },
    });
    assert.equal(suspendedLogin.status, 403);

    await superClient.request('POST', `/api/admin/users/${staffIds.content_manager}/activate`);
    const reactivatedLogin = await cmClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'content@royalhospital.test', password: staffPasswords.content_manager },
    });
    assert.equal(reactivatedLogin.status, 200);
  });

  // 7. Logout Server-Side Session Invalidation & Expired Session Rejection
  await t.test('logout invalidates server-side session token and expired sessions are rejected', async () => {
    const recClient = createHttpClient(baseUrl);
    await recClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: staffPasswords.receptionist },
    });
    const rawCookie = recClient.cookies.get('royal_admin_session');
    assert.ok(rawCookie);

    const logoutRes = await recClient.request('POST', '/api/admin/auth/logout');
    assert.equal(logoutRes.status, 200);

    // Replaying the old cookie value directly must be rejected (server-side revocation)
    recClient.setCookie('royal_admin_session', rawCookie);
    const replayRes = await recClient.request('GET', '/api/admin/auth/me');
    assert.equal(replayRes.status, 401);

    // Login again, then expire the session in DB and confirm rejection
    await recClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: staffPasswords.receptionist },
    });
    testDb
      .prepare("UPDATE admin_sessions SET expires_at = '2020-01-01T00:00:00.000Z' WHERE user_id = ?")
      .run(staffIds.receptionist);

    const expiredRes = await recClient.request('GET', '/api/admin/auth/me');
    assert.equal(expiredRes.status, 401);
  });

  // 8. Password Reset (Single-Use Expiring Token + Reuse Rejection + Session Revocation) & MFA
  await t.test('password recovery enforces single-use expiring tokens, revokes sessions, and TOTP MFA works end-to-end', async () => {
    // Forgot password returns generic message for both existing and non-existing email
    const anon = createHttpClient(baseUrl);
    const fp1 = await anon.request('POST', '/api/admin/auth/forgot-password', {
      body: { email: 'reception@royalhospital.test' },
    });
    const fp2 = await anon.request('POST', '/api/admin/auth/forgot-password', {
      body: { email: 'ghost@royalhospital.test' },
    });
    assert.equal(fp1.status, 200);
    assert.equal(fp2.status, 200);
    assert.equal(fp1.data.message, fp2.data.message);
    assert.equal(fp1.data.emailConfigured, false);

    // Super Admin triggers reset link for Receptionist and gets a single-use handoff URL (SMTP unconfigured)
    const triggerRes = await superClient.request(
      'POST',
      `/api/admin/users/${staffIds.receptionist}/trigger-password-reset`
    );
    assert.equal(triggerRes.status, 200);
    assert.ok(triggerRes.data.manualHandoffUrl.includes('token='));
    const rawResetToken = new URL(triggerRes.data.manualHandoffUrl, baseUrl).searchParams.get('token');
    assert.ok(rawResetToken);

    // Reset password using single-use token
    const newRecPassword = 'NewFrontDesk#2026!';
    const resetRes = await anon.request('POST', '/api/admin/auth/reset-password', {
      body: { token: rawResetToken, newPassword: newRecPassword },
    });
    assert.equal(resetRes.status, 200);

    // Reusing the same reset token MUST fail
    const reuseRes = await anon.request('POST', '/api/admin/auth/reset-password', {
      body: { token: rawResetToken, newPassword: 'AnotherPass#2026!' },
    });
    assert.equal(reuseRes.status, 400);
    assert.equal(reuseRes.data.code, 'INVALID_RESET_TOKEN');

    // Login with new password succeeds; old password fails
    const recClient = createHttpClient(baseUrl);
    const oldLogin = await recClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: staffPasswords.receptionist },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await recClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: newRecPassword },
    });
    assert.equal(newLogin.status, 200);

    // Enable TOTP MFA on Receptionist and verify 2-step login
    const mfaSetup = await recClient.request('POST', '/api/admin/auth/mfa/setup');
    assert.equal(mfaSetup.status, 200);
    assert.ok(mfaSetup.data.secret);

    const validCode = generateTotpCode(mfaSetup.data.secret);
    const mfaEnable = await recClient.request('POST', '/api/admin/auth/mfa/enable', {
      body: { code: validCode },
    });
    assert.equal(mfaEnable.status, 200);
    assert.equal(mfaEnable.data.mfaEnabled, true);

    await recClient.request('POST', '/api/admin/auth/logout');

    // Login without MFA code prompts mfaRequired
    const step1 = await recClient.request('POST', '/api/admin/auth/login', {
      body: { identifier: 'reception@royalhospital.test', password: newRecPassword },
    });
    assert.equal(step1.status, 200);
    assert.equal(step1.data.mfaRequired, true);

    // Wrong MFA code rejected
    const badMfa = await recClient.request('POST', '/api/admin/auth/login', {
      body: {
        identifier: 'reception@royalhospital.test',
        password: newRecPassword,
        mfaCode: '000000',
      },
    });
    assert.equal(badMfa.status, 401);

    // Valid MFA code completes login
    const goodMfa = await recClient.request('POST', '/api/admin/auth/login', {
      body: {
        identifier: 'reception@royalhospital.test',
        password: newRecPassword,
        mfaCode: generateTotpCode(mfaSetup.data.secret),
      },
    });
    assert.equal(goodMfa.status, 200);
    assert.equal(goodMfa.data.user.mfaEnabled, true);
  });

  // 9. Custom Role Creation & Dynamic Permission Modification + Audit Log Trail
  await t.test('Super Admin can create custom roles, update role permissions, and inspect audit logs', async () => {
    const createRole = await superClient.request('POST', '/api/admin/roles', {
      body: {
        name: 'Lab Coordinator',
        description: 'Manages diagnostic services and viewing appointments',
        permissions: ['dashboard.view', 'services.manage', 'appointments.view'],
      },
    });
    assert.equal(createRole.status, 201);
    assert.equal(createRole.data.role.slug, 'lab_coordinator');

    const updatePerms = await superClient.request(
      'PATCH',
      `/api/admin/roles/${createRole.data.role.id}/permissions`,
      {
        body: { permissions: ['dashboard.view', 'services.manage', 'reports.view'] },
      }
    );
    assert.equal(updatePerms.status, 200);
    assert.ok(updatePerms.data.permissions.includes('reports.view'));

    const logsRes = await superClient.request('GET', '/api/admin/activity-logs?limit=50');
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.logs.length >= 5);
    assert.ok(logsRes.data.logs.some((l) => l.action === 'role.created'));
    assert.ok(logsRes.data.logs.some((l) => l.action === 'role.permissions_updated'));
  });

  // 10. Isolated Patient Registration (NO OTP) & Strict Admin Domain Separation
  await t.test('Patient registration works without OTP and patient sessions cannot access Admin APIs', async () => {
    const patient = createHttpClient(baseUrl);

    const regRes = await patient.request('POST', '/api/patient/auth/register', {
      body: {
        fullName: 'Karim Uddin',
        phone: '+8801711002233',
        address: 'Zindabazar, Sylhet',
        age: 34,
        gender: 'Male',
        password: 'Patient#Pass2026',
        confirmPassword: 'Patient#Pass2026',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.patient.fullName, 'Karim Uddin');
    assert.ok(patient.cookies.has('royal_patient_session'), 'Patient receives isolated royal_patient_session cookie');
    assert.ok(!patient.cookies.has('royal_admin_session'), 'Patient must NEVER receive royal_admin_session cookie');

    // Patient session MUST be denied on every Admin API (401)
    const adminCheck = await patient.request('GET', '/api/admin/auth/me');
    assert.equal(adminCheck.status, 401);
    const adminOverview = await patient.request('GET', '/api/admin/overview');
    assert.equal(adminOverview.status, 401);

    // Patient booking with account creation (no OTP) works and masks phone on unauthenticated lookup
    const freshPatient = createHttpClient(baseUrl);
    const bookingRes = await freshPatient.request('POST', '/api/appointments', {
      body: {
        patientName: 'Salma Begum',
        patientPhone: '+8801819223344',
        patientAddress: 'Ambarkhana, Sylhet',
        patientAge: 29,
        patientGender: 'Female',
        doctorSlug: 'dr-harun-ur-rashid',
        doctorName: 'Dr. Harun-Ur-Rashid',
        specialty: 'ENT Specialist & Surgeon',
        preferredDate: '2026-12-20',
        preferredTime: '5:00 PM – 6:00 PM',
        createPatientAccount: true,
        patientPassword: 'Salma#Pass2026',
        patientConfirmPassword: 'Salma#Pass2026',
      },
    });
    assert.equal(bookingRes.status, 201, `Booking failed: ${JSON.stringify(bookingRes.data)}`);
    assert.ok(bookingRes.data.reference);
    assert.equal(bookingRes.data.patientAccountCreated, true);

    const anonLookup = await createHttpClient(baseUrl).request(
      'GET',
      `/api/appointments/${bookingRes.data.reference}`
    );
    assert.equal(anonLookup.status, 200);
    assert.notEqual(anonLookup.data.patientPhone, '+8801819223344', 'Unauthenticated lookup should mask phone');

    const own = await freshPatient.request('GET', '/api/patient/auth/appointments');
    assert.deepEqual(own.data.appointments.map((a) => a.reference), [bookingRes.data.reference]);

    // Registering with someone else's phone number must not reveal their guest bookings
    const victimPhone = '+8801819556677';
    const guestBooking = await createHttpClient(baseUrl).request('POST', '/api/appointments', {
      body: { patientName: 'Guest Patient', patientPhone: victimPhone, preferredDate: '2026-12-21' },
    });
    assert.equal(guestBooking.status, 201);
    const attacker = createHttpClient(baseUrl);
    const registration = await attacker.request('POST', '/api/patient/auth/register', {
      body: {
        fullName: 'Someone Else',
        phone: victimPhone,
        address: 'Elsewhere',
        age: 30,
        gender: 'Male',
        password: 'Attacker#2026',
        confirmPassword: 'Attacker#2026',
      },
    });
    assert.equal(registration.status, 201, JSON.stringify(registration.data));
    const visible = await attacker.request('GET', '/api/patient/auth/appointments');
    assert.equal(visible.status, 200);
    assert.deepEqual(visible.data.appointments, []);
    const lookup = await attacker.request('GET', `/api/appointments/${guestBooking.data.reference}`);
    assert.notEqual(lookup.data.patientPhone, victimPhone);
  });

  // 11. IP Rate Limiter enforcement (429)
  await t.test('IP rate limiter returns HTTP 429 when login threshold is exceeded', async () => {
    const tightLimiter = createSlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 2 });
    const tightApp = createApp({
      adminAuthRouter: createAdminAuthRouter({ loginRateLimiter: tightLimiter }),
    });
    const tightServer = await new Promise((resolve) => {
      const srv = tightApp.listen(0, '127.0.0.1', () => resolve(srv));
    });
    const tightUrl = `http://127.0.0.1:${tightServer.address().port}`;
    try {
      const client = createHttpClient(tightUrl);
      await client.request('POST', '/api/admin/auth/login', {
        body: { identifier: 'nobody@test.local', password: 'WrongPassword#1' },
      });
      await client.request('POST', '/api/admin/auth/login', {
        body: { identifier: 'nobody@test.local', password: 'WrongPassword#1' },
      });
      const third = await client.request('POST', '/api/admin/auth/login', {
        body: { identifier: 'nobody@test.local', password: 'WrongPassword#1' },
      });
      assert.equal(third.status, 429);
      assert.equal(third.data.code, 'RATE_LIMITED');
    } finally {
      await new Promise((resolve) => tightServer.close(resolve));
    }
  });
});
