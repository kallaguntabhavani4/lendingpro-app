import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/money_lending_db',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  localPersistentMongo: process.env.LOCAL_PERSISTENT_MONGO === 'true',
  localMongoPath: process.env.LOCAL_MONGO_PATH || path.resolve(__dirname, '../../data/db'),
  jwtSecret: process.env.JWT_SECRET || 'dev_only_change_this_jwt_secret_key',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminName: process.env.ADMIN_NAME || 'Admin User',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@lendingpro.in',
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@123456',
  dueCheckCron: process.env.DUE_CHECK_CRON || '0 * * * *',
  runDueCheckOnBoot: process.env.RUN_DUE_CHECK_ON_BOOT !== 'false',
  demoEmailPreview: process.env.DEMO_EMAIL_PREVIEW === 'true',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || 'LendingPro Alerts <alerts@lendingpro.in>',
  },
  emailApi: {
    brevoKey: process.env.BREVO_API_KEY || '',
    resendKey: process.env.RESEND_API_KEY || '',
    webhookUrl: process.env.EMAIL_WEBHOOK_URL || '',
    webhookToken: process.env.EMAIL_WEBHOOK_TOKEN || '',
  },
  adminAlertEmail: process.env.ADMIN_ALERT_EMAIL || process.env.ADMIN_EMAIL || '',
  adminAlertPhone: process.env.ADMIN_ALERT_PHONE || '',
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    smsFrom: process.env.TWILIO_SMS_FROM || '',
    whatsappFrom: process.env.TWILIO_WHATSAPP_FROM || '',
  },
  whatsappCloud: {
    token: process.env.WHATSAPP_CLOUD_TOKEN || '',
    phoneId: process.env.WHATSAPP_CLOUD_PHONE_ID || '',
    template: process.env.WHATSAPP_CLOUD_TEMPLATE || '',
  },
  webhook: {
    url: process.env.REMINDER_WEBHOOK_URL || '',
    token: process.env.REMINDER_WEBHOOK_TOKEN || '',
  },
};

export default env;
