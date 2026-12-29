# DigiMarket Deployment & Google Play Console Guide

## 1. Deploying Backend + MySQL on Hostinger

### Option A: Hostinger Cloud / Node.js Web App
1. In **Hostinger hPanel**, create a **MySQL Database** and copy the connection string:
   ```
   mysql://DB_USER:DB_PASS@localhost:3306/DB_NAME
   ```
2. Upload the `backend/` folder (or connect your Git repo).
3. Set environment variables from `backend/.env.example` (including `DATABASE_URL`, `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`).
4. Run build & database setup:
   ```bash
   npm ci
   npx prisma generate
   npx prisma db push
   npm run prisma:seed
   npm run build
   ```
5. Start the API with `npm start` (or `pm2 start ecosystem.config.js` on VPS).

### Option B: Multi-Platform Portability (Vercel / Railway / Render / Docker)
- **Web (`web/`):** Deploy to Vercel, Hostinger Node.js, or Cloudflare Pages. Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_RAZORPAY_KEY_ID`.
- **Backend (`backend/`):** Deploy anywhere via `backend/Dockerfile` or `npm run build && npm start`.
- **Storage:** Switch `STORAGE_DRIVER=s3` in `.env` and set Cloudflare R2 / AWS S3 credentials so digital files are served via presigned URLs without consuming Hostinger disk space.

---

## 2. Razorpay Multi-Vendor & Payout Workflow
1. Buyers pay the **Platform Owner's Razorpay account**.
2. `POST /api/v1/orders/verify-payment` and `POST /api/v1/orders/webhook/razorpay` verify the HMAC-SHA256 signature.
3. The backend splits each item:
   - **Platform Owner's own seller account (`isPlatformOwner: true`):** 0% commission (100% credited).
   - **Other Creators:** `DEFAULT_COMMISSION_PERCENT` (e.g., 15%) deducted; remainder credited to `availableBalance`.
4. Creators set their UPI/Bank details in **Dashboard → Seller Studio** and submit a Payout Request.
5. Platform Owner opens **Admin Panel → Creator Payout Requests**, transfers via UPI/RazorpayX, and marks it **Completed** with the transaction reference.

---

## 3. Building for Google Play Console (`.aab`)

1. Generate your upload keystore (once):
   ```bash
   keytool -genkey -v -keystore mobile/android/app/upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
   ```
2. Copy `mobile/android/keystore.properties.example` to `mobile/android/keystore.properties` and fill in your passwords.
3. Build the production **Android App Bundle (`.aab`)**:
   ```bash
   cd mobile
   flutter pub get
   flutter build appbundle --release --dart-define=API_BASE_URL=https://api.yourdomain.com/api/v1
   ```
4. Upload `mobile/build/app/outputs/bundle/release/app-release.aab` to **Google Play Console**.
