import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseHealth, closePool } from './config/database.js';
import { logger } from './utils/logger.js';
import {
  isOrderEmailConfigured,
  processOrderNotificationQueue,
} from './services/orderNotification.service.js';

const app = createApp();

const server = app.listen(env.PORT, env.HOST, async () => {
  logger.info('Arz Accessories API server started', {
    host: env.HOST,
    port: env.PORT,
    env: env.NODE_ENV,
  });

  const dbHealth = await checkDatabaseHealth();
  if (dbHealth.status === 'connected') {
    logger.info('MySQL database connected', { latencyMs: dbHealth.latencyMs });
  } else {
    logger.warn('MySQL database not connected at startup (expected if DB is not yet configured)', {
      errorCode: dbHealth.errorCode,
    });
  }

  if (isOrderEmailConfigured()) {
    const processQueue = () => {
      processOrderNotificationQueue().catch((error) => {
        logger.error('Order notification queue run failed', {
          errorCode: error?.code || 'ORDER_NOTIFICATION_QUEUE_ERROR',
        });
      });
    };
    processQueue();
    setInterval(processQueue, 30000).unref();
  } else {
    logger.warn('Order email notifications are queued until SMTP is configured');
  }
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  logger.info(`Received ${signal}, starting graceful shutdown`);

  server.close(async () => {
    try {
      await closePool();
    } catch (error) {
      logger.error('Error closing database pool during shutdown', { error });
    }
    logger.info('HTTP server closed');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { error: reason });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error });
  shutdown('uncaughtException');
});
