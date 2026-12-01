# Tailor Sahaya CRM to any business

Every business is a little different. Two dental clinics track different things, and a builder sells flats differently from a rental broker. Sahaya CRM is built so that **one engine** can become the right CRM for each of them.

There are three levels. Most businesses only need the first two.

---

## Level 1: pick an industry template (1 minute)

During setup, search the gallery for your industry ("clinic", "gym", "solar"…) and pick the closest one. Tick **Add sample data** to try it with demo records first.

You can switch template later in **Settings → Templates**. Your records are kept.

No template for your business? Pick **Blank** or the closest industry and go to level 2. You can also [request your industry](https://github.com/DeploymentPlatform/FREECRM/issues/new?template=template-request.yml) so the community builds it.

## Level 2: customize without code (an afternoon)

Admins can change everything in **Settings**. Nothing here needs a developer.

| What | Where | Examples |
|---|---|---|
| Lists and fields | Settings → Customize fields | Add "Insurance provider" to Patients, rename "Leads" to "Enquiries", add a "Batch timing" dropdown |
| Stages | Settings → Customize fields | New → Demo class → Joined, or New → Site visit → Booked |
| Automations | Settings → Automations | "When a lead comes from Facebook, create a call task in 30 minutes", "On the membership end date minus 7 days, remind the member" |
| Home dashboard | Settings → Home dashboard | "Fees due this month", "Bookings by source" |
| Team | Settings → Team | Give the front desk the Member role |

Field types you can use: text, long text, number, money, percent, date, date and time, dropdown, multi-select, checkbox, phone (with Call and WhatsApp buttons), email, link, team member, link to another list, and stage.

### How automations work

Every automation is **When → Only if → Do this**:

- **When:** a record is created, a record is changed, the stage changes, or a date is reached (for example "3 days before the appointment", or "every year on the birthday").
- **Only if:** optional checks, for example "Source is Facebook" or "Budget is more than 50,00,000".
- **Do this:** create a task, change a field, add a note, create a linked record, send an email, or call a webhook.

Use `{{field_key}}` in texts to insert values, for example `Call {{name}} on {{phone}}`.

## Level 3: go further (developers, agencies, the community)

### Turn your setup into a new niche template

When your customized CRM works well for one niche, share it so others in that niche start from it:

1. **Settings → Advanced (JSON) → Download** saves your whole setup as one file.
2. Add `id`, `name`, `description`, `category` and `icon` at the top, and some sample data (no real customers!). See [TEMPLATES.md](TEMPLATES.md).
3. Save it as `templates/<id>.json`, run `npm run validate-templates <id>`, and open a pull request.

This is how one template grows into many niches:

| Starting template | Niche templates you can make from it |
|---|---|
| Real Estate Agency | Builder project sales, rentals & PG, plot layouts, channel partners, commercial leasing |
| Clinic | Dental, eye, physiotherapy, skin, IVF, veterinary, Ayurveda |
| Coaching Institute | IELTS, competitive exams, music school, dance academy, coding for kids |
| Gym | Yoga, martial arts, CrossFit, personal trainer, sports academy |
| Event Management | Wedding venue, photography studio, decorator, DJ & sound |

### Connect other tools

- **REST API:** create, update and search any record. See [API.md](API.md).
- **Webhooks:** add a "Call a webhook" action to any automation to send the record to WhatsApp Business providers, Slack, Zapier, Make or n8n.
- **Lead forms:** point your website or Facebook lead form (through Zapier, Make or n8n) at `POST /api/records/<list>`. Automations run on every new record.

### Run it for many clients

Agencies and freelancers: run **one copy per client**. Each copy has its own database, users and setup, so clients never see each other's data.

With Docker, make one folder per client with its own `docker-compose.yml`, a different port (`3001:3000`, `3002:3000`…) and its own `data/` folder. Put each on its own subdomain, like `clinic.youragency.com`.

### Change the code

The engine is small and readable. Server code is in `server/`, the web app in `client/src/`. See [CONTRIBUTING.md](../CONTRIBUTING.md). If your change helps many businesses, please send it back as a pull request so everyone benefits.

---

## Need help tailoring it?

Open an issue with the **Request an industry template** form and describe how your business works. Someone from the community, often a person who works in that industry, can help you set it up.
