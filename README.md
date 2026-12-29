# DigiMarket — Multi-Vendor Digital Product Marketplace

Full-stack digital product marketplace with an attractive Next.js landing page, Buyer/Seller/Admin dashboards, Node.js + Prisma (MySQL) API with Razorpay checkout & creator payout ledger, and a Flutter Android app with production Gradle files for Google Play Console.

## Structure
- `backend/` — Express + TypeScript + Prisma (MySQL) + Razorpay + S3/Local signed downloads
- `web/` — Next.js App Router + Tailwind CSS (Landing Page, Product Storefront, Library, Seller Studio, Admin Panel)
- `mobile/` — Flutter Android app with R8/ProGuard & `.aab` Play Console Gradle configuration
- `docs/DEPLOYMENT.md` — Hostinger, multi-host, Razorpay, and Google Play Console release guide

## Quick Start (Local)
1. **Backend:** Copy `backend/.env.example` to `backend/.env`, set MySQL `DATABASE_URL`, then run:
   ```bash
   cd backend
   npx prisma db push
   npm run prisma:seed
   npm run dev
   ```
   Seeded Platform Owner Admin login: `freetubeyoyo@gmail.com` / `Admin@9862`
2. **Web:** Copy `web/.env.example` to `web/.env.local`, then run:
   ```bash
   cd web
   npm run dev
   ```
3. **Mobile:**
   ```bash
   cd mobile
   flutter pub get
   flutter run
   ```
