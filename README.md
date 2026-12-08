# Search Human Rights Society Bangladesh — website

Multi-page, bilingual (English + বাংলা) website with an admin panel.

- **Live site:** https://search-human-rights-society-banglad-two.vercel.app
- **Admin panel:** `/admin/` on the live site

## How it works

| Part | Tool |
| --- | --- |
| Pages | [Eleventy](https://www.11ty.dev/) builds static HTML from `src/` |
| Content | JSON files in `src/_data/` (each holds `en` and `bn` text) |
| Admin panel | Own panel at `/admin/` (`src/admin/`) with email + password login, backed by Vercel Functions in `api/` |
| Hosting | Vercel, auto-deploys every commit to `defaultbranch` |

English pages live at `/about/`, `/our-work/`… and Bengali pages at `/bn/about/`, `/bn/our-work/`….

## Admin panel (অ্যাডমিন প্যানেল)

Open `https://<site>/admin/` and log in with the admin email and password. Choose a page, edit the English or বাংলা tab, and press **Save & publish**. Each save is committed to GitHub and Vercel republishes the site in about a minute. Images can be uploaded from the panel.

### One-time setup (Vercel → Project → Settings → Environment Variables)

| Name | Value |
| --- | --- |
| `GITHUB_TOKEN` | Fine-grained GitHub token for this repository with **Contents: Read and write** |
| `ADMIN_EMAIL` | The admin login email |
| `ADMIN_PASSWORD` | The first admin password (or `ADMIN_PASSWORD_HASH` from `node scripts/hash-password.js "…"`) |

Redeploy after adding them. Then log in and use **Change password**: the new password is stored encrypted in `.admin/auth.json` (only readable with the server's secrets) and replaces the environment password. Passwords and tokens are never stored in this repository in readable form.

## Forms

The Report and Contact forms send to the **Form endpoint** set in the admin panel (for example a Formspree form URL). While it is empty the forms tell visitors they are not connected and send nothing.

## Local development

```bash
npm install
npm start        # http://localhost:8080
npm run build    # output in _site/
```

Logos: `src/assets/img/logo-en.png` (English) and `logo-bn.png` (Bengali).

Designed & developed by [Fanrmer Limited](https://www.fanrmer.com.bd/).

## Member portal (`/member/`)

Members register, log in with their mobile number (or email), keep their profile up to date and
download their ID card (front and back PNG, or print/PDF). Admins approve and manage members in the
admin panel under **Members**. Anyone can check a card at `/member/verify/` with the member ID and the
code printed on the back.

Member data is personal, so it is **not** stored in this repository. It lives in a free Upstash Redis
database connected to the Vercel project: Vercel → Project → Storage → Create Database →
"Upstash for Redis" → connect to the project, then redeploy. This adds `KV_REST_API_URL` and
`KV_REST_API_TOKEN`. Optional: `MEMBER_ID_PREFIX` (default `SHRSB`, giving IDs like `SHRSB-0001`).
