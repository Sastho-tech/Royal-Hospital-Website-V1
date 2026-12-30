# Deploy to Cloudflare Workers

The whole site runs as one Worker:

| Part | Where it runs | Config in `wrangler.jsonc` |
|---|---|---|
| React website | Workers static assets | `assets` |
| Express API and database | One Durable Object with SQLite storage | `durable_objects` |
| Images uploaded in the admin portal | R2 bucket `royal-hospital-uploads` | `r2_buckets` |

`npm start` still runs the site as a normal Node.js server, with its data on local disk.

## First deployment

You need Node.js 22.19 or later and a Cloudflare account. Turn on **R2** once in the
Cloudflare dashboard. It has a free allowance, but Cloudflare may ask for a payment method.

1. Install and sign in:

   ```bash
   npm install
   ```

   ```bash
   npx wrangler login
   ```

2. Create the bucket for uploaded images:

   ```bash
   npx wrangler r2 bucket create royal-hospital-uploads
   ```

3. Deploy. The command prints your `https://royal-hospital-website-v1.<account>.workers.dev` address:

   ```bash
   npm run cf:deploy
   ```

4. Create the first admin account. Each command asks for a value. Set the password last:

   ```bash
   npx wrangler secret put SUPER_ADMIN_EMAIL
   ```

   ```bash
   npx wrangler secret put SUPER_ADMIN_PASSWORD
   ```

   Sign in with this email. `SUPER_ADMIN_NAME` and `SUPER_ADMIN_USERNAME` are optional: without
   them the account is called "Super Admin" with the username `superadmin`.

   The password needs at least 10 characters, with upper and lower case letters, a number
   and a symbol. The account is created on the next request. If login fails, run
   `npx wrangler tail`, reload the site and look for "Super Admin provisioning failed".

5. Sign in at `/admin`, then remove the password secret. The account stays:

   ```bash
   npx wrangler secret delete SUPER_ADMIN_PASSWORD
   ```

## Alternative: deploy from GitHub in the dashboard

1. In the Cloudflare dashboard, turn on R2 and create the bucket `royal-hospital-uploads`.
2. Under **Workers & Pages**, create an application from the GitHub repository. Use:

   | Setting | Value |
   |---|---|
   | Project name | `royal-hospital-website-v1` (same as `name` in `wrangler.jsonc`) |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |

3. After the first deployment, add `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` as secrets in the
   Worker's settings.

Every push to the production branch then updates the website.

## Later updates

Run `npm run cf:deploy` again. The database and uploaded images are kept.

Do not rename the `HospitalServer` class, the Worker, or the `'main'` object name in
`server/worker/index.js`. The database belongs to them, so the site would start empty.

A new file in `server/db/migrations` must also be added to `server/platform/cloudflare.js`.
`npm test` fails if it is missing.

## Custom domain

In the Cloudflare dashboard, open the Worker, then **Settings > Domains & Routes > Add >
Custom domain**. The domain must use Cloudflare DNS.

## Password reset emails

The app sends email only through an HTTP webhook. Set `SMTP_HOST`, `SMTP_PORT`, `EMAIL_FROM`,
`EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_TOKEN` and `ADMIN_PORTAL_URL` (for example
`https://your-domain/admin`) as secrets. The two SMTP values only mark email as configured.

## Run and test locally

`npm run cf:dev` runs the site on Cloudflare's local runtime. To create a local admin account,
put `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in a `.dev.vars` file (ignored by Git).

`npm test` tests the Node.js version. `npm run build` followed by `npm run test:worker` tests
the Cloudflare version.

## Website photos

After adding or replacing a photo in `client/public/assets`, run
`python3 scripts/optimize-images.py` (needs `pip install pillow`). It makes the small copies
that phones download. Photos uploaded in the admin portal are shrunk automatically.

## Appointments through Sastho

The booking page can send requests to the hospital's reception software through the Sastho
Website API. Until it is switched on, and whenever Sastho does not answer or has online
requests turned off, the page uses the website's own form and the admin portal.

1. Ask the Sasthotech team to activate the hospital's portal, to register the origins
   `https://royalcarebd.com` and `https://www.royalcarebd.com`, and for the Turnstile site key.
2. In the Worker's **Settings > Builds**, add these build variables:

   | Name | Value |
   |---|---|
   | `VITE_SASTHO_TURNSTILE_SITE_KEY` | The site key (public) |
   | `VITE_SASTHO_API_URL` | Only for another host. Default: `https://royal.sastho.app/api/v1` |

3. Start a new build. Remove the site key and build again to switch it off.

Requests sent through Sastho are handled in Sastho. The admin portal lists and counts them too, but
cannot change them. Their status is read again every minute, 5 requests at a time.

Every minute the Worker also reads the chamber days and hours of 4 doctors from Sastho, so 16
doctors take about 4 minutes. Saving a doctor in the admin portal reads that doctor's times at once. The website shows these in place of the times in the
admin portal. This part needs no site key. For another host, set the runtime variable
`SASTHO_API_URL`.
