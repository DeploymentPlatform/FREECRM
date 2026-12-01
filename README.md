<div align="center">

# Sahaya CRM

**One open-source CRM, tailored to every kind of business.**
Pick your industry, get a ready-made CRM in one minute, and change anything without code.

[![CI](https://github.com/DeploymentPlatform/FREECRM/actions/workflows/ci.yml/badge.svg)](https://github.com/DeploymentPlatform/FREECRM/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Templates](https://img.shields.io/badge/industry_templates-17_of_365-0f766e.svg)](docs/ROADMAP-365.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Node 22+](https://img.shields.io/badge/node-22%2B-339933.svg)](https://nodejs.org)

[Quick start](#quick-start) · [Templates](#ready-made-industry-templates) · [Tailor it](#tailored-for-every-niche) · [Screenshots](#screenshots) · [Help build 365](#help-build-365-industries)

<img src="docs/screenshots/dashboard.webp" alt="Sahaya CRM home dashboard for a real estate agency" width="900">

</div>

> *Sahaya* means "help". Our goal is a ready-made CRM for **365 kinds of businesses**, one for every day of the year: clinics, gyms, schools, real estate, salons, solar installers and many more. Free for everyone, forever.

## Why Sahaya CRM

Most CRMs are built for software sales teams. A dental clinic, a coaching institute or a wedding planner has to bend them to fit, or pay for expensive custom work.

Sahaya CRM flips this around:

- **Speaks your industry's language.** A clinic sees *Patients, Appointments, Bills*. A gym sees *Leads, Members, Memberships*. Not "Accounts" and "Opportunities".
- **Works from day one.** Every template comes with the right fields, stages, a dashboard and 6 to 8 automations that save real time.
- **Change anything, no code.** Add fields, rename stages, build automations, change the dashboard.
- **Yours to keep.** Self-hosted, one small app with a built-in database. Your customer data never leaves your server.
- **Free and open source** under the MIT license, also for commercial use.

## What you get

| | |
|---|---|
| 🧩 **Industry templates** | 17 ready-made CRMs plus Blank, with a searchable gallery |
| 📋 **Board and list views** | Drag cards between stages: New → Contacted → Won |
| ⚡ **Automations** | "Call every new lead within 1 hour", "Remind the patient 1 day before", "Birthday wishes", "Renewal 30 days before expiry" |
| ✅ **Tasks and reminders** | Every team member sees overdue, today and upcoming work |
| 🛠️ **No-code customization** | Fields, dropdowns, stages, automations and dashboard |
| 📞 **Call and WhatsApp buttons** | On every phone number |
| 🗂️ **Notes, history, linked records** | The full story of every customer in one place |
| 📥 **CSV import and export** | Works with Excel and Google Sheets |
| 👥 **Team accounts** | Admin and Member roles |
| 🔌 **REST API and webhooks** | Connect websites, lead forms, WhatsApp tools, Zapier, Make, n8n |
| 🌗 **Light and dark mode** | And it works well on phones |
| 🐳 **Easy hosting** | Docker image for normal and ARM servers, or plain Node.js |

## Ready-made industry templates

| | Template | What it tracks |
|---|---|---|
| ✨ | Blank | Contacts, Deals |
| 🏠 | Real Estate Agency | Leads, Properties, Site visits |
| 🩺 | Clinic / Doctor Practice | Patients, Appointments, Bills |
| 🦷 | Dental Clinic | Treatment plans, Patients, Appointments |
| 📚 | Coaching / Tuition Institute | Enquiries, Batches, Students, Fee instalments |
| 🏫 | School Admissions | Admission enquiries, Campus visits, Applications |
| 🏋️ | Gym / Fitness Studio | Leads, Members, Memberships |
| 💇 | Salon & Spa | Appointments, Clients, Services, Packages |
| 🍽️ | Restaurant Catering & Party Orders | Catering enquiries, Events |
| 🏨 | Hotel / Homestay | Booking enquiries, Guests, Bookings |
| 📣 | Digital Marketing Agency | Leads, Clients, Projects, Deliverables |
| 🛡️ | Insurance Agent | Prospects, Customers, Policies |
| ✈️ | Travel Agency | Trip enquiries, Travellers, Bookings |
| 🚗 | Car Dealership | Vehicles in stock, Sales leads, Test drives |
| 🛋️ | Interior Design Studio | Leads, Projects, Payment milestones |
| 🎉 | Event Management & Wedding Planner | Event enquiries, Events, Vendors, Payments |
| 🧑‍💼 | Recruitment Agency | Job openings, Candidates, Interviews |
| ☀️ | Solar Rooftop Installation | Leads, Site surveys, Installations |

**348 more industries are planned** in the [365 roadmap](docs/ROADMAP-365.md). Don't see yours? [Request it](https://github.com/DeploymentPlatform/FREECRM/issues/new?template=template-request.yml), or start from the closest one and customize it.

## Tailored for every niche

One engine powers every industry, so a fix or new feature helps all of them at once. Each business gets its own CRM at three levels:

| Level | Who does it | How long |
|---|---|---|
| **1. Pick an industry template** | Anyone | 1 minute |
| **2. Customize it without code**: fields, stages, automations, dashboard | The business owner or manager | An afternoon |
| **3. Go further**: your own template, API, webhooks, custom screens | A developer, agency or the community | Days |

Examples of niches built on top of one template:

- *Real estate* → builder project sales, rentals and PG, plot layouts, channel partners
- *Clinic* → dental, eye, physiotherapy, skin, IVF, veterinary
- *Coaching* → IELTS, competitive exams, music, dance, coding for kids

Read the full guide: [docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md). Agencies and freelancers can run **one copy per client**, each with its own data and setup.

## Screenshots

| Board view | Record page |
|---|---|
| <img src="docs/screenshots/board.webp" alt="Leads board with stages"> | <img src="docs/screenshots/record.webp" alt="Lead record with stage bar, details and activity"> |
| **Automations** | **Customize fields and stages** |
| <img src="docs/screenshots/automations.webp" alt="Automation list"> | <img src="docs/screenshots/customize.webp" alt="Field and stage editor"> |
| **Template gallery** | **Dark mode** |
| <img src="docs/screenshots/templates.webp" alt="Industry template gallery with search"> | <img src="docs/screenshots/dark.webp" alt="Dashboard in dark mode"> |

<p align="center"><img src="docs/screenshots/mobile.webp" alt="Leads board on a phone" width="260"></p>

## Quick start

### With Docker (recommended)

```bash
git clone https://github.com/DeploymentPlatform/FREECRM.git sahaya-crm
cd sahaya-crm
docker compose up -d
```

Open **http://localhost:3000**, create your admin account and pick your industry. Your data is saved in the `data/` folder.

### With Node.js

You need **Node.js 22.13 or newer** ([download](https://nodejs.org)).

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3000**.

### Put it online

Any small Linux server (1 GB RAM is plenty) works:

1. Install Docker and run the commands above.
2. Point a domain to the server and put HTTPS in front, for example with [Caddy](https://caddyserver.com): `caddy reverse-proxy --from crm.yourbusiness.com --to localhost:3000`
3. In `docker-compose.yml` set `APP_URL`, `COOKIE_SECURE=true` and `TRUST_PROXY=true`, then `docker compose up -d` again.

### Settings (environment variables)

All are optional. See [.env.example](.env.example).

| Variable | What it does | Default |
|---|---|---|
| `PORT` | Port to listen on | `3000` |
| `DATABASE_PATH` | Where the SQLite database file is stored | `data/sahaya.db` |
| `APP_URL` | Public address of your CRM, used in email links | – |
| `SMTP_URL` | Send emails from automations, e.g. `smtps://user:pass@smtp.gmail.com:465` | emails stay in the log |
| `SMTP_FROM` | "From" address for emails | `Sahaya CRM <no-reply@localhost>` |
| `TZ` | Time zone for date reminders, e.g. `Asia/Kolkata` | server time zone |
| `COOKIE_SECURE` | Set `true` when you serve the CRM over HTTPS | `false` |
| `TRUST_PROXY` | Set `true` when running behind Nginx / Caddy / a load balancer | `false` |

**Backups:** everything lives in one file, `data/sahaya.db`. Copy it to back up, or to move to a new server.

## Connect other tools

Create a token in **Settings → API & integrations**, then:

```bash
curl -X POST http://localhost:3000/api/records/leads \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Anil","phone":"+91 90000 12345","source":"Website"}'
```

Add a **Call a webhook** action to any automation to send records to WhatsApp tools, Slack, Zapier, Make or n8n.
All endpoints: [docs/API.md](docs/API.md).

## Help build 365 industries

The best way to help is to **add a template for an industry you know**. It is one JSON file, no coding needed.

1. Pick an open industry from the [roadmap](docs/ROADMAP-365.md) or the [good first issues](https://github.com/DeploymentPlatform/FREECRM/issues?q=is%3Aopen+label%3A%22good+first+issue%22).
2. Follow the 10-minute guide in [docs/TEMPLATES.md](docs/TEMPLATES.md).
3. Check it with `npm run validate-templates your-id` and open a pull request.

Also welcome: translations (Telugu, Hindi, Tamil, Kannada, Marathi, Bengali…), a WhatsApp Business action, web forms for lead capture, a calendar view, invoices. See [CONTRIBUTING.md](CONTRIBUTING.md).

## How it is built

| Part | Tech |
|---|---|
| Server | Node.js + Express, built-in `node:sqlite` (no separate database server) |
| Web app | React + Vite, plain CSS, no UI library |
| Templates | JSON files checked by `server/schema.js` |
| Automations | `server/workflows.js`: events plus a 15-minute timer for date reminders |
| Quality | API tests, a checker that loads every template, and CI on every pull request |

```
server/      API, database, automations engine, tests
client/      React web app
templates/   industry templates (one JSON file each)
docs/        guides, API, 365 roadmap, screenshots
scripts/     dev server, template checker, roadmap builder
```

```bash
npm run dev                 # API on :3000, web app with live reload on :5173
npm test                    # API tests
npm run validate-templates  # check every template
```

## Community

- [Contributing guide](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md) · [Changelog](CHANGELOG.md)
- Found a problem? [Open an issue](https://github.com/DeploymentPlatform/FREECRM/issues/new/choose).

## License

[MIT](LICENSE). Free to use, change and share, also for commercial work.
