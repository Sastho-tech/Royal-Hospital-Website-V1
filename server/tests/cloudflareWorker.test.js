/**
 * Runs the built site on Cloudflare's local runtime (workerd) with a temporary database.
 * Needs client/dist, so run `npm run build` first, then `npm run test:worker`.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PASSWORD = 'WorkerTest#2026!';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function freePort() {
  const server = net.createServer().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startWorker(stateDir, sasthoUrl) {
  const port = await freePort();
  const vars = {
    SUPER_ADMIN_EMAIL: 'admin@hospital.test',
    SUPER_ADMIN_PASSWORD: PASSWORD,
    SASTHO_API_URL: sasthoUrl,
  };
  const child = spawn(
    process.execPath,
    [
      path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js'),
      'dev', '--port', String(port), '--ip', '127.0.0.1', '--inspector-port', String(await freePort()),
      '--persist-to', stateDir,
      ...Object.entries(vars).flatMap(([key, value]) => ['--var', `${key}:${value}`]),
    ],
    { cwd: ROOT, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' } }
  );
  let output = '';
  child.stdout.on('data', (chunk) => (output += chunk));
  child.stderr.on('data', (chunk) => (output += chunk));

  const base = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (child.exitCode !== null) return;
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill('SIGINT');
    await exited;
  };
  for (let i = 0; i < 120; i += 1) {
    if (child.exitCode !== null) break;
    const res = await fetch(`${base}/api/health`).catch(() => null);
    if (res?.ok) return { base, stop, logs: () => output };
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await stop();
  throw new Error(`wrangler dev did not start:\n${output}`);
}

function createClient(base) {
  let cookie = '';
  let csrf = '';
  return async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: {
        Origin: base,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.getSetCookie();
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const data = await res.json();
    if (data.csrfToken) csrf = data.csrfToken;
    return { status: res.status, data };
  };
}

test('the site runs on Cloudflare Workers and keeps its data', { timeout: 110_000 }, async (t) => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'royal-worker-'));
  let requestStatus = 'SUBMITTED';
  const sastho = http.createServer((req, res) => {
    const date = new URL(req.url, 'http://sastho').searchParams.get('date');
    if (req.method === 'POST') {
      const data = {
        status: requestStatus, doctorName: 'Harun Ur Rashid', appointmentDate: '2099-12-31', timeOf: '2099-12-31T10:00:00.000Z',
      };
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ success: true, data }));
    }
    const data = date
      ? { slots: [{ startTime: `${date}T10:00:00.000Z`, endTime: `${date}T14:00:00.000Z` }] }
      : [{ doctorId: 'h', name: 'Dr. Harun Ur Rashid', chamber: {} }];
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ success: true, data }));
  });
  await new Promise((resolve) => sastho.listen(0, '127.0.0.1', resolve));
  const sasthoUrl = `http://127.0.0.1:${sastho.address().port}`;
  let worker = await startWorker(stateDir, sasthoUrl);
  t.after(async () => {
    await worker.stop();
    sastho.close();
    fs.rmSync(stateDir, { recursive: true, force: true });
  });

  const longName = 'মোহাম্মদ আব্দুর রহমান চৌধুরী সিদ্দিকী';
  const bigText = 'রোগীর স্বাস্থ্য 🏥 '.repeat(45_000); // over 2 MB, so it spans several rows
  let reference;
  let uploadUrl;

  await t.test('serves pages and public API data', async () => {
    const page = await fetch(`${worker.base}/doctors`);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<div id="root">/);
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.match(page.headers.get('cache-control'), /max-age=0/);

    const [script] = html.match(/\/static\/index-[^"]+\.js/);
    const file = await fetch(worker.base + script);
    assert.match(file.headers.get('content-type'), /javascript/);
    assert.match(file.headers.get('cache-control'), /immutable/);
    for (const missing of ['/static/gone-abc123.js', '/assets/gone.webp']) {
      const res = await fetch(worker.base + missing);
      assert.equal(res.status, 404);
      assert.equal(res.headers.get('cache-control'), 'no-store');
    }

    const visitor = createClient(worker.base);
    assert.equal((await visitor('GET', '/api/doctors')).status, 200);
    assert.equal((await visitor('GET', '/api/nothing')).status, 404);
    assert.equal((await visitor('GET', '/api/admin/users')).status, 401);
  });

  await t.test('reads chamber times from Sastho on a schedule', async () => {
    const recorded = await fetch(`${worker.base}/api/appointments/sastho`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'SASTHO22', phone: '01700000000', name: 'Online Patient' }),
    });
    assert.equal(recorded.status, 204, worker.logs());
    requestStatus = 'CONFIRMED';
    const run = await fetch(`${worker.base}/cdn-cgi/handler/scheduled`);
    assert.equal(run.status, 200, worker.logs());
    const doctor = await (await fetch(`${worker.base}/api/doctors/dr-harun-ur-rashid`)).json();
    assert.equal(doctor.chamberHours, '4:00 PM – 8:00 PM', worker.logs());
    assert.equal(doctor.chamberDays.length, 7);
  });

  await t.test('books an appointment with a patient account', async () => {
    const patient = createClient(worker.base);
    const { status, data } = await patient('POST', '/api/appointments', {
      patientName: longName,
      patientPhone: '01712345678',
      preferredDate: '2099-12-30',
      patientAge: '40',
      patientAddress: 'Taherpur',
      createPatientAccount: true,
      patientPassword: 'Patient#2026',
      patientConfirmPassword: 'Patient#2026',
    });
    assert.equal(status, 201, JSON.stringify(data));
    reference = data.reference;
    assert.equal((await patient('GET', '/api/patient/auth/me')).status, 200);
  });

  await t.test('admin can log in, manage staff, search and upload', async () => {
    const admin = createClient(worker.base);
    const wrong = await admin('POST', '/api/admin/auth/login', {
      identifier: 'admin@hospital.test',
      password: 'wrong',
    });
    assert.equal(wrong.status, 401);
    const login = await admin(
      'POST',
      '/api/admin/auth/login',
      { identifier: 'admin@hospital.test', password: PASSWORD },
      { 'X-Forwarded-For': '6.6.6.6' }
    );
    assert.equal(login.status, 200, JSON.stringify(login.data));
    const { appointments } = (await admin('GET', '/api/admin/appointments')).data;
    const online = appointments.find((item) => item.reference === 'SASTHO22');
    assert.deepEqual([online.patientName, online.status], ['Online Patient', 'Confirmed']);

    const role = await admin('POST', '/api/admin/roles', {
      name: 'Front Desk Test',
      permissions: ['appointments.view'],
    });
    assert.equal(role.status, 201, JSON.stringify(role.data));
    const staff = {
      fullName: 'Desk Staff',
      email: 'desk@hospital.test',
      username: 'desk',
      password: 'DeskStaff#2026',
      role: role.data.role.slug,
    };
    const created = await admin('POST', '/api/admin/users', staff);
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal((await admin('POST', '/api/admin/users', staff)).status, 409);

    // Longer than the 50-byte LIKE limit of Durable Objects
    const found = await admin('GET', `/api/admin/patients?search=${encodeURIComponent(longName)}`);
    assert.equal(found.data.total, 1, JSON.stringify(found.data));

    const logs = await admin('GET', '/api/admin/activity-logs?search=STAFF.CREATED');
    assert.equal(logs.status, 200, JSON.stringify(logs.data));
    assert.equal(logs.data.total, 1);
    const allLogs = await admin('GET', '/api/admin/activity-logs');
    assert.ok(!JSON.stringify(allLogs.data).includes('6.6.6.6'), 'client-supplied IP was trusted');

    const upload = await admin('POST', '/api/admin/upload', {
      dataUrl: `data:image/png;base64,${PNG.toString('base64')}`,
    });
    assert.equal(upload.status, 201, JSON.stringify(upload.data));
    uploadUrl = upload.data.url;

    const post = await admin('POST', '/api/admin/blog', {
      title: 'Large Bangla article',
      category: 'Wellness',
      summary: 'Summary of the article',
      excerpt: 'Summary of the article',
      content: bigText,
      image: uploadUrl,
      status: 'published',
    });
    assert.equal(post.status, 201, JSON.stringify(post.data).slice(0, 500));
    for (const url of ['overview', 'reports', 'settings', 'users', 'sessions', 'appointments']) {
      assert.equal((await admin('GET', `/api/admin/${url}`)).status, 200, url);
    }
  });

  await t.test('blocks other sites and repeated reference guessing', async () => {
    const login = { identifier: 'admin@hospital.test', password: PASSWORD };
    const headers = { Origin: 'https://attacker.run.app' };
    const foreign = await fetch(`${worker.base}/api/admin/auth/login`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(login),
    });
    assert.equal(foreign.status, 403);
    assert.equal(foreign.headers.get('access-control-allow-origin'), null);
    await foreign.arrayBuffer();

    const guesser = createClient(worker.base);
    assert.equal((await guesser('GET', `/api/appointments/${reference}`)).status, 200);
    for (let i = 0; i < 20; i += 1) {
      const method = i % 2 ? 'PATCH' : 'GET';
      const body = i % 2 ? { action: 'cancel' } : undefined;
      assert.equal((await guesser(method, `/api/appointments/RYL-2026-${1000 + i}`, body)).status, 404);
    }
    assert.equal((await guesser('GET', '/api/appointments/RYL-2026-9999')).status, 429);
    assert.equal((await guesser('PATCH', '/api/appointments/RYL-2026-9999', { action: 'cancel' })).status, 429);
  });

  await t.test('data is still there after a restart', async () => {
    await worker.stop();
    worker = await startWorker(stateDir, sasthoUrl);

    const admin = createClient(worker.base);
    const login = await admin('POST', '/api/admin/auth/login', {
      identifier: 'desk',
      password: 'DeskStaff#2026',
    });
    assert.equal(login.status, 200, JSON.stringify(login.data));

    const appointment = await admin('GET', `/api/appointments/${reference}`);
    assert.equal(appointment.data.patientName, longName);

    const image = await fetch(worker.base + uploadUrl);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
    const cached = await fetch(worker.base + uploadUrl, {
      headers: { 'If-None-Match': image.headers.get('etag') },
    });
    assert.equal(cached.status, 304);

    const blog = await admin('GET', '/api/blog');
    assert.ok(JSON.stringify(blog.data).includes('Large Bangla article'));
    assert.ok(!JSON.stringify(blog.data).includes('\uFFFD'), 'text was corrupted');
  });
});
