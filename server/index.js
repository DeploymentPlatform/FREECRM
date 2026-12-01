import { openDb } from './db.js';
import { createApp } from './app.js';
import { startScheduler } from './workflows.js';

// A failed background job (for example a webhook) must never stop the CRM for everyone.
process.on('unhandledRejection', (err) => console.error('Unhandled background error:', err));

openDb();
const app = createApp();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

app.listen(port, host, () => {
  console.log(`Sahaya CRM is running on http://localhost:${port}`);
});
startScheduler();
