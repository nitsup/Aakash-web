# Deployment Guide

## 1. Files to push to GitHub

Include these files and folders from your project root:
- `index.html`
- `welcome.html`
- `server.js`
- `style.css`
- `script.js`
- `package.json`
- `package-lock.json`
- `vercel.json`
- `.gitignore`
- `.env.example`
- `README.md`
- `users.json`

Do not push these:
- `node_modules/`
- `.env`

> Keep `.gitignore` in the repo so `node_modules/` and `.env` stay excluded.

## 2. GitHub setup

1. Create a new repository on GitHub.
2. From your project folder, run:
   ```powershell
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/yourusername/your-repo.git
   git push -u origin main
   ```
3. Confirm your repository has the root files listed above.

## 3. Vercel setup

1. Go to vercel.com and login with GitHub.
2. Import your GitHub repository.
3. Use the default settings.
4. Add this environment variable:
   - `MONGODB_URI` = your MongoDB connection string
5. Deploy.

### Notes for Vercel
- `vercel.json` is already configured for your Express server.
- If you do not have MongoDB, the app still works with the built-in admin login:
  - `admin` / `12345`

## 4. Render setup

1. Go to render.com and create a new **Web Service**.
2. Connect the same GitHub repository.
3. Set the root folder to your project root.
4. Build command:
   ```bash
   npm install
   ```
5. Start command:
   ```bash
   npm start
   ```
6. Add this environment variable:
   - `MONGODB_URI` = your MongoDB connection string
7. Deploy.

### Notes for Render
- Render will run your Express app from `server.js`.
- `package.json` already defines `start: "node server.js"`.

## 5. Quick compatibility check

- Keep `server.js`, `package.json`, and `vercel.json` at the repository root.
- Keep both root and `public/` static files because your app serves from both.
- Use `.env` only locally; do not upload it.
- `users.json` may be included in the repo if you want, but the app uses MongoDB for user login.

## 6. Test after deployment

- Visit the deployed URL.
- Login with:
  - Username: `admin`
  - Password: `12345`

If this works, the deployment is correct.
