import { createSmtpTransport, isOrderEmailConfigured } from '../services/orderNotification.service.js';

if (!isOrderEmailConfigured()) {
  console.error(
    'SMTP is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD, and SMTP_FROM in backend/.env.'
  );
  process.exitCode = 1;
} else {
  const transport = createSmtpTransport();
  try {
    await transport.verify();
    console.log('SMTP connection and authentication verified. No email was sent.');
  } catch (error) {
    console.error(`SMTP verification failed (${error?.code || 'SMTP_VERIFY_FAILED'}). No email was sent.`);
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}
