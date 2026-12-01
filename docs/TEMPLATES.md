# Writing an industry template

A template is **one JSON file** in the `templates/` folder. It turns the Sahaya CRM engine into a CRM for one kind of business: a clinic, a gym, a real estate agency, and so on.

When a business picks a template during setup, the template becomes their **workspace config**. After that they can change anything in **Settings** (fields, stages, workflows, dashboard). The template file itself is never changed.

> Best example to copy: [`templates/real-estate.json`](../templates/real-estate.json)
>
> Check your work: `npm run validate-templates` (or `npm run validate-templates your-template-id`)

---

## 1. Top level

```json
{
  "id": "dental-clinic",            // must equal the file name (dental-clinic.json). lowercase-and-dashes
  "name": "Dental Clinic",          // shown on the template picker
  "description": "One or two short sentences about what it helps with.",
  "category": "Healthcare",         // groups templates in the picker
  "icon": "🦷",                     // one emoji
  "version": 1,
  "currency": "INR",                // optional default currency
  "objects":   [ ... ],             // the "tables" of the CRM
  "workflows": [ ... ],             // automations
  "dashboard": [ ... ],             // home screen widgets
  "sampleData": { ... }             // optional demo records
}
```

Categories in use: `General`, `Property`, `Healthcare`, `Education`, `Fitness & Wellness`, `Beauty`, `Food & Hospitality`, `Travel`, `Professional Services`, `Marketing & Agencies`, `Finance & Insurance`, `Automotive`, `Home Services`, `Events`, `Retail & Distribution`, `Manufacturing`, `Energy`, `Non-profit`, `Technology`.

## 2. Objects

An object is a list of records, like **Leads**, **Patients**, **Appointments**, **Properties**.

```json
{
  "key": "patients",              // lowercase letters, numbers, _ . Starts with a letter.
  "label": "Patient",             // singular
  "pluralLabel": "Patients",
  "icon": "🧑",
  "primaryField": "name",         // the field used as the record's title
  "fields": [ ... ],
  "pipeline": { "stages": [ ... ] },   // only if a field has type "stage"
  "listColumns": ["name", "phone", "stage"],  // columns in the list view (optional)
  "cardFields": ["phone", "doctor"],          // extra lines on kanban cards (optional)
  "defaultView": "kanban"                     // "list" or "kanban" (kanban needs a pipeline)
}
```

Good templates usually have **2 to 4 objects**. One main object with a pipeline (the sales or service flow), plus supporting objects linked to it.

## 3. Fields

```json
{ "key": "phone", "label": "Phone", "type": "phone", "required": true }
```

| type          | stores                          | notes |
|---------------|---------------------------------|-------|
| `text`        | short text                      | |
| `textarea`    | long text                       | not shown in list by default |
| `number`      | number                          | |
| `currency`    | number shown as money           | uses the workspace currency |
| `percent`     | number shown with %             | |
| `date`        | `YYYY-MM-DD`                    | can drive `date.reached` workflows |
| `datetime`    | ISO date and time               | can drive `date.reached` workflows |
| `email`       | email                           | validated |
| `phone`       | phone                           | shows Call and WhatsApp buttons |
| `url`         | link                            | |
| `select`      | one option                      | needs `"options": ["A", "B"]` |
| `multiselect` | list of options                 | needs `"options"` |
| `checkbox`    | true / false                    | |
| `relation`    | id of a record in another object| needs `"object": "patients"` |
| `user`        | id of a team member             | e.g. "Doctor", "Trainer" |
| `stage`       | key of a pipeline stage         | max one per object, needs `pipeline` |

Optional field properties: `"required": true`, `"default": "Scheduled"`, `"help": "Shown under the input"`.

Reserved field keys (do not use): `id`, `created_at`, `updated_at`, `owner_id`, `created_by`.

Every record also has an **owner** (a team member) automatically. You do not need an "Assigned to" field unless you want a second person.

## 4. Pipeline

```json
"pipeline": {
  "stages": [
    { "key": "new", "label": "New", "color": "blue" },
    { "key": "contacted", "label": "Contacted", "color": "teal" },
    { "key": "won", "label": "Won", "color": "green", "type": "won" },
    { "key": "lost", "label": "Lost", "color": "red", "type": "lost" }
  ]
}
```

Colors: `gray blue green yellow orange red purple pink teal indigo`. Mark final stages with `"type": "won"` or `"type": "lost"`. Use 4 to 7 stages.

## 5. Workflows (automations)

```json
{
  "id": "new-lead-call",                       // unique inside the template
  "name": "Call every new lead within 1 hour", // plain English
  "enabled": true,                             // optional, default true
  "trigger": { "type": "record.created", "object": "leads" },
  "conditions": [ { "field": "source", "op": "eq", "value": "Website" } ],   // optional, all must match
  "actions": [
    { "type": "create_task", "title": "Call {{name}}", "dueIn": "1h", "assignTo": "owner" }
  ]
}
```

### Triggers

| type | extra keys | fires when |
|------|-----------|------------|
| `record.created` | – | a record is added |
| `record.updated` | `field` (optional), `to` (optional value) | a record changes (or that field changes / changes to `to`) |
| `stage.changed`  | `to`, `from` (optional stage keys) | the record moves to a stage |
| `date.reached`   | `field` (date field), `offsetDays`, `yearly` | the date + offsetDays is today. `offsetDays: -1` = one day **before**. `yearly: true` = every year (birthdays) |

### Conditions

`{ "field": "...", "op": "...", "value": ... }`

Ops: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains`, `empty`, `not_empty`, `in`, `not_in` (value is a list), `changed` (only for update triggers). For stage fields, compare with **stage keys**. Values can use `{{today}}`.

### Actions

| type | keys | what it does |
|------|------|--------------|
| `create_task` | `title`, `description`, `dueIn` (`30m`, `2h`, `1d`, `1w`) or `dueAt` (`"{{visit_date}}"`), `assignTo` (`owner`, `actor`, or a user email) | adds a task linked to the record |
| `update_field` | `field`, `value` | changes a field on the same record |
| `add_note` | `text` | adds a note on the record |
| `create_record` | `object`, `values` (`{field: value}`), `linkField` (relation field in the new record that should point back) | creates a record in another object |
| `send_email` | `to`, `subject`, `body` | queues an email (sent if SMTP is set up) |
| `send_webhook` | `url` | POSTs the record as JSON (connect WhatsApp tools, Zapier, n8n…) |

### Placeholders

Use `{{field_key}}` in any text. Also: `{{title}}`, `{{stage}}`, `{{id}}`, `{{today}}`, `{{today+7}}`, `{{today-1}}`, `{{now}}`, `{{owner.name}}`, `{{owner.email}}`, `{{user.name}}`, `{{record.url}}`.

Aim for **4 to 8 workflows** that save real time for that business: first response, reminders before appointments, follow-ups, renewals, birthdays, feedback requests, payment reminders.

## 6. Dashboard

```json
"dashboard": [
  { "type": "count", "label": "Open leads", "object": "leads", "filter": [ { "field": "stage", "op": "not_in", "value": ["won", "lost"] } ] },
  { "type": "sum", "label": "Revenue", "object": "invoices", "field": "amount" },
  { "type": "avg", "label": "Average bill", "object": "invoices", "field": "amount" },
  { "type": "by_stage", "label": "Leads by stage", "object": "leads", "field": "value" },
  { "type": "group", "label": "Leads by source", "object": "leads", "field": "source" }
]
```

`sum`/`avg` need a number or currency field. `by_stage` needs a pipeline (`field` is optional, a currency field to total per stage). `group` works on select, multiselect, user, checkbox or text fields. Use 4 to 6 widgets: put the count/sum cards first, charts after.

## 7. Sample data

Optional, but it makes the demo look alive. Objects that others link to are created first automatically, so the order does not matter.

```json
"sampleData": {
  "doctors_or_parent_object": [ { "_ref": "d1", "name": "Dr. Rao" } ],
  "patients": [ { "name": "Anil", "doctor": "@d1", "stage": "new" } ]
}
```

`_ref` gives a record a nickname, and `"@d1"` links to it. Use 3 to 6 records per object, realistic Indian names and +91 phone numbers are fine. Use stage **keys** and exact select **options**.

## 8. Checklist before you open a pull request

- [ ] File name = `id` + `.json`
- [ ] `npm run validate-templates your-id` passes
- [ ] Field labels and workflow names are plain, easy English
- [ ] The main object has a pipeline and kanban view
- [ ] At least one reminder workflow (`date.reached`)
- [ ] Sample data covers every object
- [ ] Add your template to the table in `docs/ROADMAP-365.md` (mark it ✅)
