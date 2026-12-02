# Search Human Rights Society Bangladesh — website

Multi-page, bilingual (English + বাংলা) website with an admin panel.

- **Live site:** https://search-human-rights-society-banglad-two.vercel.app
- **Admin panel:** `/admin/` on the live site

## How it works

| Part | Tool |
| --- | --- |
| Pages | [Eleventy](https://www.11ty.dev/) builds static HTML from `src/` |
| Content | JSON files in `src/_data/` (each holds `en` and `bn` text) |
| Admin panel | [Sveltia CMS](https://github.com/sveltia/sveltia-cms) at `/admin/` (config: `src/admin/config.yml`) |
| Hosting | Vercel, auto-deploys every commit to `defaultbranch` |

English pages live at `/about/`, `/our-work/`… and Bengali pages at `/bn/about/`, `/bn/our-work/`….

## Admin panel (অ্যাডমিন প্যানেল)

1. Open `https://<site>/admin/` and choose **Sign In Using Access Token**.
2. Paste a GitHub fine-grained token for this repository with **Contents: Read and write** permission.
3. Edit any page in English and বাংলা, then **Save**. The change is committed to GitHub and the live site updates in about a minute.

From **Site settings** you can set the **News portal link** and **Legal Support Center link** (the menu items then open those websites), contact details, social links, the home page photo and the form endpoint.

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
