# Deploying DigiMarket from GitHub to a Hostinger Subdirectory

This guide covers deploying DigiMarket (Next.js frontend + Node.js/Express backend + MySQL) from GitHub into a subdirectory such as `https://yourdomain.com/shop` (or `/digimarket`).

---

## 1. Push Code Safely to GitHub
A root `.gitignore` is already configured so `.env`, `node_modules/`, `dist/`, and `.next/` are **never** pushed to GitHub.

```bash
git init
git add .
git commit -m "Initial DigiMarket production release"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO.git
git push -u origin main
```

---

## 2. Create MySQL Database in Hostinger hPanel
1. Open **Hostinger hPanel → Databases → Management**.
2. Create a database (e.g., `u123456_digimarket`), user, and password.
3. Build your connection string:
   ```env
   DATABASE_URL="mysql://DB_USER:DB_PASS@127.0.0.1:3306/DB_NAME"
   ```

---

## 3. Deploy to a Hostinger Subdirectory

### Option A: Hostinger Cloud / VPS / Node.js Hosting (Recommended for Full-Stack Next.js + Express)
1. **Connect GitHub via hPanel → Git** (or SSH into your server on port `65002`):
   - Set **Repository**: your GitHub repo (`main` branch)
   - Set **Install Path**: `public_html/shop` (for `https://yourdomain.com/shop`)
2. **Configure Backend (`backend/.env` on the server)**:
   - Set `PORT=5000`, `DATABASE_URL`, `FRONTEND_URL=https://yourdomain.com`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GOOGLE_CLIENT_ID`, `GEMINI_API_KEY`, `OPENAI_API_KEY`.
   - Run:
     ```bash
     cd backend
     npm ci
     npx prisma generate
     npx prisma db push
     npx prisma db seed
     npm run build
     pm2 start dist/server.js --name digimarket-backend
     ```
3. **Configure Frontend (`web/.env.local` on the server)**:
   ```env
   NEXT_PUBLIC_BASE_PATH=/shop
   NEXT_PUBLIC_SITE_URL=https://yourdomain.com/shop
   NEXT_PUBLIC_API_URL=https://yourdomain.com/shop/api/v1
   NEXT_PUBLIC_RAZORPAY_KEY_ID=rzp_live_xxxxx
   NEXT_PUBLIC_GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
   ```
   - Build and start Next.js:
     ```bash
     cd ../web
     npm ci
     npm run build
     pm2 start npm --name digimarket-web -- start -- -p 3000
     ```
4. **Configure Subdirectory Proxy & LiteSpeed Cache (`public_html/shop/.htaccess`)**:
   - Copy `deploy/litespeed.htaccess` into `public_html/shop/.htaccess` and add the proxy rules for your subdirectory:
     ```apache
     RewriteEngine On
     RewriteRule ^api/v1/(.*)$ http://127.0.0.1:5000/api/v1/$1 [P,L]
     RewriteRule ^(.*)$ http://127.0.0.1:3000/shop/$1 [P,L]
     ```

### Option B: Automatic Deploys on Every GitHub Push
Add these **GitHub Repository Secrets** (`Settings → Secrets and variables → Actions`) to use `.github/workflows/deploy-hostinger.yml`:
- `HOSTINGER_SSH_HOST`, `HOSTINGER_SSH_PORT` (`65002`), `HOSTINGER_SSH_USER`, `HOSTINGER_SSH_KEY`, `HOSTINGER_APP_DIR`
- `NEXT_PUBLIC_BASE_PATH` (e.g. `/shop`), `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
