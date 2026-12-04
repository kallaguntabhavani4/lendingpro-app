# LendingPro — Money Lending Management System

A complete full-stack web application for tracking personal and business loans, repayment schedules, partial/full payments, automated due-date notifications, and financial reports.

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Lucide Icons, Axios
- **Backend:** Node.js, Express.js, JWT Auth, bcryptjs, node-cron, Nodemailer, ExcelJS, PDFKit
- **Database:** MongoDB with Mongoose (`Borrowers`, `Payments`, `Notifications`, `Admins`)

## Project Structure

```text
money-lending-management-system/
├── package.json
├── .env.example
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/ (env.js, db.js)
│   │   ├── models/ (Admin.js, Borrower.js, Payment.js, Notification.js)
│   │   ├── utils/ (loanCalculator.js, validators.js, idGenerator.js)
│   │   ├── middleware/ (auth.js, errorHandler.js)
│   │   ├── services/ (notificationService.js, reportService.js)
│   │   ├── controllers/
│   │   ├── routes/
│   │   └── seed/seedData.js
│   └── tests/api.test.js
└── client/
    ├── .env.example
    ├── package.json
    ├── index.html
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── App.jsx
        ├── context/AuthContext.jsx
        ├── services/api.js
        ├── utils/formatters.js
        ├── components/ (Layout, StatCard, StatusBadge, BorrowerFormModal, PaymentModal, ConfirmModal)
        └── pages/ (LoginPage, DashboardPage, BorrowersPage, BorrowerDetailPage, NotificationsPage, ReportsPage)
```

## Setup & Installation

### 1. Prerequisites
- Node.js 18+ (tested on Node v26.9.0)
- MongoDB (Local MongoDB Community Server or MongoDB Atlas URI)

### 2. Install Dependencies
```bash
npm --prefix server install
npm --prefix client install
```

### 3. Configure Environment Variables
Create `server/.env` from `server/.env.example`:
```bash
cp server/.env.example server/.env
```
Update `MONGODB_URI`, `JWT_SECRET`, and `ADMIN_PASSWORD` in `server/.env`.
> **Tip for local preview without MongoDB installed:** Set `USE_IN_MEMORY_DB=true` in `server/.env` to run against an ephemeral in-memory MongoDB instance.

Optionally create `client/.env` from `client/.env.example` if your API runs on a custom host.

### 4. Seed Sample Data (Optional)
```bash
npm --prefix server run seed
```

### 5. Run in Development
Start both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
```bash
npm run dev
```
Default admin credentials (configurable via `server/.env`):
- **Email:** `admin@lendingpro.in`
- **Password:** `Admin@123456`

### 6. Run Automated Tests
```bash
npm --prefix server test
```

## Notification & Reminder Channels
- **In-App Alerts:** Automatically generated daily by `node-cron` (`DUE_CHECK_CRON`) and on boot for 7-day, 3-day, due-today, and overdue milestones. Deduplicated using a unique `reminderKey` index in MongoDB.
- **Email Alerts:** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `ADMIN_ALERT_EMAIL` in `server/.env`.
- **SMS / WhatsApp:** Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM`, or `REMINDER_WEBHOOK_URL` in `server/.env`.

## Deployment Instructions

### Installing as a Desktop & Mobile App (PWA)
LendingPro is configured as an installable **Progressive Web App (PWA)** with:
- `client/public/manifest.webmanifest` (`display: standalone`, app shortcuts, maskable & standard PNG icons in `client/public/icons/`)
- `client/public/sw.js` (Service Worker caching the app shell for fast launch and offline fallback while keeping `/api/*` live)
- In-app **Install App** button, mobile bottom tab navigation bar, offline status banner, and browser notification support

**To install on Desktop (Windows/macOS via Chrome or Edge):**
1. Build and serve the production app (or open it over HTTPS / `http://localhost:5000`).
2. Click the **Install App** button in the top bar (or the install icon in the browser address bar).

**To install on Mobile (Android Chrome / iOS Safari):**
- **Android:** Open the deployed HTTPS URL in Chrome and tap **Install App** (or menu → *Add to Home screen*).
- **iOS:** Open in Safari → tap **Share** → **Add to Home Screen**.

### Option A: Free Public Cloud Deployment (MongoDB Atlas + Render)
The repository includes a ready-to-use `render.yaml` blueprint so anyone can access and install the PWA over HTTPS:
1. **Create a free MongoDB Atlas database** (`cloud.mongodb.com`):
   - Create a free M0 cluster, create a database user, allow network access (`0.0.0.0/0` for Render), and copy your `MONGODB_URI` connection string.
2. **Push this project folder to GitHub**.
3. **Deploy on Render** (`render.com`):
   - Click **New + → Blueprint** (or **Web Service**) and connect your GitHub repository.
   - Set environment variables:
     - `MONGODB_URI`: your MongoDB Atlas URI
     - `CLIENT_URL`: your Render URL (e.g. `https://lendingpro-app.onrender.com`)
     - `ADMIN_PASSWORD`: a strong admin password
   - Render builds `client/dist` and starts `server/src/server.js` over HTTPS automatically.
4. **Share the URL:** Anyone can open `https://your-app.onrender.com`, click **Create Account** to get their own private ledger, and install it as a desktop or mobile PWA.

### Option B: Single-Service Production Build (VPS)
1. Build the React frontend:
   ```bash
   npm --prefix client run build
   ```
2. Set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `CLIENT_URL` in your production environment.
3. Start the Express server (which automatically serves `client/dist` in production):
   ```bash
   npm --prefix server start
   ```

### Option B: Split Deployment (Vercel Frontend + Render/Railway Backend)
1. Deploy `server/` as a Node web service with `npm install` and `npm start`, setting `CLIENT_URL` to your frontend domain.
2. Deploy `client/` to Vercel/Netlify with `npm run build`, setting `VITE_API_URL=https://your-api-domain.com/api`.
