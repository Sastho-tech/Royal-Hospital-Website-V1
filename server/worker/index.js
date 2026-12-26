/**
 * Cloudflare Workers entry point.
 *
 * Static website files are served before this code runs (see wrangler.jsonc).
 * The API runs in one Durable Object, which holds the SQLite database.
 */
import { DurableObject } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import { createApp } from '../app.js';
import { createDatabase, setDb } from '../db/database.js';
import { bindPlatform } from '../platform/cloudflare.js';
import { getAdminPortalAuthStatus } from '../services/adminAuthService.js';
import { provisionInitialSuperAdmin } from '../scripts/provisionSuperAdmin.js';

const APP_PORT = 3000;
let appStarted = false;

function provisionFromSecrets(db, env) {
  const {
    SUPER_ADMIN_NAME: fullName,
    SUPER_ADMIN_EMAIL: email,
    SUPER_ADMIN_USERNAME: username,
    SUPER_ADMIN_PASSWORD: password,
  } = env;
  if (!email || !password) return; // The name and username are optional
  if (getAdminPortalAuthStatus(db).hasSuperAdmin) return;
  try {
    provisionInitialSuperAdmin({ db, fullName, email, username, password, source: 'worker-secrets' });
    console.log('Initial Super Admin provisioned from Worker secrets.');
  } catch (err) {
    // The public site must stay up when a secret is invalid
    console.error(`Super Admin provisioning failed: ${err.message}`);
  }
}

export class HospitalServer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    bindPlatform({ storage: ctx.storage, uploads: env.UPLOADS });
    const db = createDatabase();
    setDb(db);
    provisionFromSecrets(db, env);
    if (!appStarted) {
      createApp().listen(APP_PORT);
      appStarted = true;
    }
  }

  fetch(request) {
    return handleAsNodeRequest(APP_PORT, request);
  }
}

async function serveUpload(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  const object = await env.UPLOADS.get(url.pathname.slice('/uploads/'.length), {
    onlyIf: request.headers,
  });
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers({
    // Every upload gets a new random name, so a cached copy never goes stale
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
    ETag: object.httpEtag,
  });
  object.writeHttpMetadata(headers);
  // R2 omits the body when the browser's cached copy is still current
  if (!('body' in object)) return new Response(null, { status: 304, headers });
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

/**
 * Pages such as /doctors are not files: the website draws them itself from index.html.
 * A missing script or photo must stay a 404. While an update is going out it can be missing
 * for a moment, and browsers would keep index.html in its place for a year.
 */
function serveMissingFile(request, env, url) {
  if (/^\/(static|assets)\//.test(url.pathname)) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  return env.ASSETS.fetch(new Request(new URL('/', url), request));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/uploads/')) return serveUpload(request, env, url);
    if (!url.pathname.startsWith('/api/')) return serveMissingFile(request, env, url);

    // Replace client-supplied forwarding headers: rate limits and audit logs rely on them
    const headers = new Headers(request.headers);
    headers.set('X-Forwarded-For', request.headers.get('CF-Connecting-IP') || 'unknown');
    headers.set('X-Forwarded-Proto', url.protocol.slice(0, -1));
    headers.delete('X-Forwarded-Host');

    const id = env.HOSPITAL.idFromName('main');
    // Applies only when the object is first created
    const server = env.HOSPITAL.get(id, { locationHint: 'apac' });
    return server.fetch(new Request(request, { headers }));
  },
};
