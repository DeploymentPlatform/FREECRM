# Contributing

Thank you for helping! The easiest and most useful way to help is to **add an industry template**.

## Add a template (no coding needed)

1. Pick an open industry from [docs/ROADMAP-365.md](docs/ROADMAP-365.md).
2. Read [docs/TEMPLATES.md](docs/TEMPLATES.md) (10 minutes).
3. Copy a similar file in `templates/` and save it as `templates/<id>.json` (use the id from the roadmap).
4. Change the lists, fields, stages, automations and sample data so they fit that business.
5. Check it:
   ```bash
   npm install
   npm run validate-templates <id>
   ```
6. Update the roadmap: `node scripts/build-roadmap.js`
7. Open a pull request. Tell us if you work in that industry, real experience makes templates better.

Good templates:
- use plain, easy English
- track what that business really tracks (ask someone who runs one!)
- have automations that save real time: first response, reminders, renewals, follow-ups, feedback

### First pull request? Do it in your browser

You don't need to install anything to add a template:

1. Click **Fork** at the top of this repository.
2. In your fork, open the `templates/` folder, open a similar template, and copy its text.
3. Click **Add file → Create new file**, name it `templates/<id>.json`, paste, and change it for your industry.
4. Click **Commit changes**, then **Contribute → Open pull request**.
5. Our automatic checks test your template within a few minutes. If something is wrong, the check tells you which line to fix. A maintainer will also help you.

Not sure which industry to pick? Look for issues labelled [good first issue](../../issues?q=is%3Aopen+label%3A%22good+first+issue%22) and comment "I'm working on this" so nobody else picks the same one.

## Change the code

```bash
npm install
npm run dev      # API on :3000, web app on :5173 with live reload
npm test         # API tests
```

- Server code is in `server/`. The template format is checked in `server/schema.js`. The automation engine is `server/workflows.js`.
- Web app code is in `client/src/`. Plain React and CSS, no UI library.
- Please add a test in `server/tests/` when you change server behaviour.
- Keep it simple. This CRM is for small businesses and people who host it themselves.

## Ideas we would love help with

- More templates (see the roadmap)
- Translations (Telugu, Hindi, Tamil, Kannada, Marathi, Bengali…)
- WhatsApp Business API action
- Public web forms for lead capture
- Calendar view for appointments
- Invoices and payments
- Multiple workspaces in one install

## Code of conduct

Be kind and respectful. Everyone is welcome. Read the [code of conduct](CODE_OF_CONDUCT.md).

## Security

Found a security problem? Please don't open a public issue. See [SECURITY.md](SECURITY.md).
