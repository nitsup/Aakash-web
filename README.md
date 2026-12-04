# Aakash Dixit Web App

A full-stack web application with login functionality using Node.js, Express, and MongoDB.

## Features
- Login page with username and password validation
- Default admin user (always works): username: `admin`, password: `12345`
- Additional users stored in MongoDB with bcrypt password hashing
- Redirect to welcome page upon successful login
- Clean, centered UI
- Production-ready with Vercel and GitHub

## Technologies Used
- HTML, CSS, JavaScript (Frontend)
- Node.js, Express.js (Backend)
- MongoDB + Mongoose (Database)
- bcrypt (Password hashing)

## Local Setup

1. **Clone/Setup Project**:
   ```bash
   cd "your-project-folder"
   npm install
   ```

2. **Configure MongoDB** (Optional but recommended):
   - Go to [mongodb.com/atlas](https://www.mongodb.com/atlas)
   - Create a free account and free cluster
   - Get your connection string
   - Create `.env` file in project root:
     ```
     MONGODB_URI=mongodb+srv://USERNAME:PASSWORD@cluster.mongodb.net/aakash_dixit_db?retryWrites=true&w=majority
     NODE_ENV=development
     ```
   - Replace `USERNAME`, `PASSWORD`, and `cluster` with your MongoDB credentials

3. **Run Locally**:
   ```bash
   npm start
   ```
   - Open browser to `http://localhost:3000`
   - Test with: username: `admin`, password: `12345`

## Default Test Credentials
- **Username**: admin
- **Password**: 12345

## Deployment Guide (GitHub + Vercel)

### Step 1: Prepare for GitHub

1. Open PowerShell in your project folder:
   ```powershell
   cd "c:\Users\LATTITUTE\OneDrive\Desktop\Aakash dixit web"
   ```

2. Initialize Git:
   ```powershell
   git init
   ```

3. Add all files:
   ```powershell
   git add .
   ```

4. Create first commit:
   ```powershell
   git commit -m "Initial commit - Aakash Dixit login app"
   ```

### Step 2: Create GitHub Repository

1. Go to [github.com](https://github.com) and login
2. Click **"+" icon** → **"New repository"**
3. Name: `aakash-dixit-web` (or your choice)
4. Click **"Create repository"**
5. Copy the repository URL (looks like: `https://github.com/yourusername/aakash-dixit-web.git`)

### Step 3: Push Code to GitHub

1. In PowerShell, add GitHub as remote:
   ```powershell
   git remote add origin https://github.com/yourusername/aakash-dixit-web.git
   ```
   (Replace with YOUR repository URL)

2. Push code:
   ```powershell
   git branch -M main
   git push -u origin main
   ```

3. Verify: Go to your GitHub repo URL → You should see all your files!

### Step 4: Deploy to Vercel

1. Go to [vercel.com](https://vercel.com) and click **"Sign Up"** → Use GitHub
2. Authorize Vercel to access your GitHub account
3. Click **"Import Project"** → Select your repo `aakash-dixit-web`
4. Click **"Import"**
5. **Configure Environment Variables**:
   - Click **"Environment Variables"**
   - Add new variable:
     - **Name**: `MONGODB_URI`
     - **Value**: Your MongoDB connection string (from Step 1 of Local Setup)
   - Click **"Add"**
6. Click **"Deploy"**
7. Wait for deployment (usually 2-3 minutes)
8. You'll get a live URL like: `aakash-dixit-web.vercel.app`

### Step 5: Test Production

- Visit your Vercel URL
- Test login with: username: `admin`, password: `12345`
- Should redirect to welcome page ✓

## How It Works

### Password Security
- **Admin User**: Hardcoded hash stored in server (always works, even if no MongoDB)
- **Other Users**: Stored in MongoDB with bcrypt hashing
- Passwords are NEVER stored plain-text
- Even if database is hacked, passwords are hashencrypted

### Login Flow
1. User submits username + password
2. Server checks if it's admin → validates against hardcoded hash
3. If not admin → checks MongoDB for user → validates password
4. If valid → redirect to welcome page
5. If invalid → shows error message

## File Structure
```
├── index.html          (Login page)
├── welcome.html        (Success page)
├── style.css           (UI styling)
├── script.js           (Frontend logic)
├── server.js           (Backend + MongoDB)
├── package.json        (Dependencies)
├── vercel.json         (Vercel config)
├── .env                (MongoDB connection - NOT in GitHub)
├── .env.example        (Template for .env)
├── .gitignore          (Prevents .env from GitHub)
└── README.md           (This file)
```

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Login doesn't work locally | Ensure Node.js is installed, run `npm install`, check `.env` if using MongoDB |
| Vercel deployment error | Check Environment Variables in Vercel dashboard, ensure `MONGODB_URI` is set |
| MongoDB connection fails | Verify connection string in .env, check MongoDB Atlas whitelist your IP |
| Changes not updating on Vercel | Push to GitHub: `git add .` → `git commit -m "message"` → `git push` |

## Future Enhancements

- Add user registration page
- Implement JWT tokens for session management
- Add "Forgot Password" feature
- Create admin panel to manage users
- Add email verification
- Implement rate limiting for security

## Security Notes

✓ Passwords are bcrypt hashed  
✓ MongoDB URI stored as environment variable (not in code)  
✓ .env file not pushed to GitHub  
⚠️ For real production app:
- Add HTTPS everywhere
- Implement rate limiting
- Use proper session management
- Add email verification
- Regular security audits

---

**Questions?** Check the troubleshooting section or feel free to ask!