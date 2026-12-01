# API

All endpoints are under `/api` and use JSON.

**Authentication:** create a token in **Settings → API & integrations** and send it as
`Authorization: Bearer YOUR_TOKEN`. There are two kinds of token:

| Access | Can do | Use it for |
|---|---|---|
| **Add records only** | Only `POST /api/records/{list}` (automations still run) | Website forms, landing pages, lead ads. Safe even if someone sees the token |
| **Full access** | Everything the admin who created it can do | Trusted server tools: Zapier, Make, n8n, your own backend. Never put it in website code |

`{list}` is the key of a list in your setup, for example `leads`, `patients`, `properties`.
You can see the keys in **Settings → Advanced (JSON)**.

## Records

| Method | Path | What it does |
|---|---|---|
| GET | `/api/records/{list}` | List records. Query: `q` (search), `stage`, `owner` (`me` or user id), `sort` (field key, `created_at`, `updated_at`), `dir` (`asc`/`desc`), `limit` (max 1000), `offset`, `f.{field}=value` (filter by a field) |
| POST | `/api/records/{list}` | Create a record. Body: `{ "field_key": value, ..., "owner_id": 1 }`. Automations run. |
| GET | `/api/records/{list}/{id}` | One record with notes, tasks, history and linked records |
| PATCH | `/api/records/{list}/{id}` | Change some fields. Automations run. |
| DELETE | `/api/records/{list}/{id}` | Delete a record |
| GET | `/api/records/{list}/export` | Download CSV (same filters as list) |
| POST | `/api/records/{list}/import` | Body: `{ "csv": "Name,Phone\n...", "runWorkflows": false }` |
| POST | `/api/records/{list}/{id}/notes` | Body: `{ "body": "text" }` |
| GET | `/api/lookup/{list}?q=` | Short `{id, title}` list for pickers |
| GET | `/api/search?q=` | Search all lists |

Values are checked and cleaned for you:
dropdowns match options without caring about upper/lower case, money accepts `"50,00,000"`,
dates accept `YYYY-MM-DD` or day-first `DD/MM/YYYY`, links to other records accept the exact title or an id, stages accept the key or the label.
When you send back a value that did not change, it is kept as it is, even if that option was later removed.

Example response for a record:

```json
{
  "id": 12,
  "object": "leads",
  "title": "Anil Kumar",
  "stage": "new",
  "owner_id": 1,
  "created_at": "2026-11-30T10:00:00.000Z",
  "updated_at": "2026-11-30T10:00:00.000Z",
  "data": { "name": "Anil Kumar", "phone": "+91 90000 12345", "source": "Website", "stage": "new" }
}
```

Errors look like `{ "error": "Please fill in: Phone." }` with status 400.

## Tasks

| Method | Path | What it does |
|---|---|---|
| GET | `/api/tasks` | Query: `scope` (`mine`/`all`), `status` (`open`/`done`/`all`), `record_id` |
| POST | `/api/tasks` | Body: `{ "title", "description", "due_at" (ISO), "assignee_id", "record_id" }` |
| PATCH | `/api/tasks/{id}` | Same fields plus `done: true/false` |
| DELETE | `/api/tasks/{id}` | Delete |

## Setup and admin

| Method | Path | What it does |
|---|---|---|
| GET | `/api/config` | Current setup (lists, fields, automations, dashboard) |
| PUT | `/api/config` | Replace setup. Body: `{ "config": {...} }`. Checked before saving. |
| POST | `/api/config/validate` | Check a setup without saving |
| POST | `/api/config/apply-template` | Body: `{ "templateId": "clinic", "sampleData": false }` |
| GET | `/api/templates` | List available templates |
| GET | `/api/dashboard` | Dashboard numbers |
| GET/POST/PATCH | `/api/users` | Team members |
| GET/POST/DELETE | `/api/tokens` | API tokens. POST body: `{ "name": "Website form", "scope": "create" }` (`create` or `full`) |
| GET | `/api/logs/workflows` | Automation runs |
| GET | `/api/logs/outbox` | Emails |
| POST | `/api/workflows/run-scheduled` | Run date reminders now |

## Webhooks (outgoing)

Add a **"Call a webhook"** action to any automation. Sahaya CRM sends a `POST` with:

```json
{ "workflow": "lead-call-new", "object": "leads", "record": { ... }, "sentAt": "2026-11-30T10:00:00.000Z" }
```

Use it to send WhatsApp messages through your WhatsApp Business provider, post to Slack, or start a Zapier / Make / n8n flow.
