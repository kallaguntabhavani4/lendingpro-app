import cron from 'node-cron';
import app from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import env from './config/env.js';
import { bootstrapDefaultAdmin } from './controllers/authController.js';
import { seedSampleData } from './seed/seedData.js';
import { runDueDateChecks } from './services/notificationService.js';

let scheduledTask = null;

async function startServer() {
  await connectDatabase();
  await bootstrapDefaultAdmin();

  if (process.env.SEED_ON_EMPTY === 'true') {
    await seedSampleData({ reset: false });
  }

  if (env.runDueCheckOnBoot) {
    const checkSummary = await runDueDateChecks();
    console.log(
      `[Scheduler] Initial due-date check complete: ${checkSummary.checkedCount} unpaid loans scanned, ${checkSummary.createdCount} alerts created.`
    );
  }

  if (cron.validate(env.dueCheckCron)) {
    scheduledTask = cron.schedule(env.dueCheckCron, async () => {
      try {
        const result = await runDueDateChecks();
        console.log(
          `[Cron] Daily due-date check complete: ${result.createdCount} new alerts created.`
        );
      } catch (err) {
        console.error('[Cron] Due-date check failed:', err);
      }
    });
    console.log(`[Scheduler] Daily due-date cron active (${env.dueCheckCron})`);
  }

  const server = app.listen(env.port, () => {
    console.log(`[Server] LendingPro API running at http://localhost:${env.port}`);
  });

  const shutdown = async () => {
    console.log('[Server] Shutting down...');
    if (scheduledTask) scheduledTask.stop();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
