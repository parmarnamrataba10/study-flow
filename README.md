# StudyFlow – Student Life Organizer

StudyFlow is a full-stack student workspace that brings tasks, a daily study
timetable, quick notes and a Pomodoro focus timer into one calm dashboard.

It is built with plain **HTML5, CSS3, Bootstrap 5 and modern vanilla JavaScript**
on the frontend, and **Node.js, Express, MongoDB and Mongoose** on the backend.
Authentication uses **bcrypt-hashed passwords** and a **JWT stored in a secure,
HttpOnly cookie**.

---

## 1. What you get

| Area | Features |
| --- | --- |
| **Accounts** | Register, log in, log out, protected pages, per-user data isolation |
| **Dashboard** | Total / completed / pending tasks, study time today, today's progress ring, overdue count, notes count, upcoming deadlines, today's timetable |
| **Tasks** | Create, edit, delete, complete / un-complete, filter by all / pending / completed, sort by due date or priority, overdue highlighting |
| **Study planner** | Create, edit and delete sessions, browse days, daily timetable, total planned duration, end-time validation, overlap prevention |
| **Quick notes** | Create, edit, delete, live search by title or content, character counter, empty states |
| **Focus timer** | 25-minute Pomodoro, 5-minute short break, 15-minute long break, start / pause / resume / reset, progress ring, daily focus count |
| **UX** | Responsive SaaS-style layout, sidebar and mobile navigation, loading skeletons, toasts, confirmation modals, inline validation, empty states |
| **Security** | Helmet headers, rate limiting, CORS allow-list, HttpOnly + SameSite cookies, guarded REST API, password hashing |

---

## 2. Requirements

- **Node.js 18 or newer** (Node 20/22/24 recommended) – <https://nodejs.org>
- **MongoDB** – one of:
  - Local [MongoDB Community Server](https://www.mongodb.com/try/download/community), or
  - A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) cluster
- npm (installed with Node.js)

> **No MongoDB installed?** Use the built-in preview mode in section 6. It starts
> a temporary in-memory database so you can try every feature immediately.

---

## 3. Installation

Open a terminal in the project folder:

```powershell
cd C:\Users\namrataba\OneDrive\Desktop\StudyFlow
npm install
```

### Create your environment file

```powershell
Copy-Item .env.example .env
```

Open `.env` and set at least:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/studyflow
JWT_SECRET=replace_with_a_long_random_value
JWT_EXPIRES_IN=7d
COOKIE_DAYS=7
```

Generate a strong JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Paste the output into `JWT_SECRET`.

> `.env` is listed in `.gitignore` and is never sent to the browser. Only
> `.env.example` should be committed.

---

## 4. MongoDB setup

### Option A – Local MongoDB (Windows)

1. Install **MongoDB Community Server** and, optionally, **MongoDB Compass**.
2. Start the MongoDB service. On Windows it usually runs automatically after
   installation. If not, open **Services** and start **MongoDB Server**.
3. Keep the default connection string:

   ```env
   MONGODB_URI=mongodb://127.0.0.1:27017/studyflow
   ```

4. No manual database creation is needed. MongoDB creates the `studyflow`
   database and collections the first time data is saved.

**macOS (Homebrew):**

```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

**Linux (Ubuntu example):** follow the official MongoDB install guide, then:

```bash
sudo systemctl start mongod
sudo systemctl enable mongod
```

### Option B – MongoDB Atlas (cloud, free tier)

1. Create a free cluster at <https://www.mongodb.com/cloud/atlas>.
2. Create a database user with a username and password.
3. Under **Network Access**, allow your IP address (or `0.0.0.0/0` for local
   development only).
4. Copy the connection string and add the database name:

   ```env
   MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@cluster0.xxxxx.mongodb.net/studyflow?retryWrites=true&w=majority
   ```

   URL-encode special characters in the password (for example `@` becomes `%40`).

---

## 5. Run the app

```powershell
npm start
```

You should see:

```text
MongoDB connected: 127.0.0.1
StudyFlow is running at http://localhost:5000
```

Open **<http://localhost:5000>** and create an account.

For automatic restarts while editing files:

```powershell
npm run dev
```

### Change the port

Edit `PORT` in `.env`, then visit the matching URL, for example
`http://localhost:8000`.

---

## 6. Quick preview without MongoDB

If MongoDB is not installed, run:

```powershell
npm run preview
```

This starts a temporary in-memory MongoDB, seeds sample tasks, sessions and
notes, and serves the real app at **<http://localhost:5000>**.

Use the demo account:

```text
Email:    demo@studyflow.app
Password: StudyFlow123
```

Everything you change disappears when you press `Ctrl+C`; your real database is
never touched. The first preview run may download a MongoDB binary, which can
take a minute.

---

## 7. Tests

```powershell
npm test
```

The test suite uses `mongodb-memory-server` and `supertest`, so it does not need
a running MongoDB and does not write to your real database.

### Tested features (57 automated checks)

- Health endpoint and all security headers
- Private API returns `401` without authentication
- Protected dashboard redirects guests to `/login`
- Login and register pages render
- Unknown URLs show the custom 404 page
- Bundled Bootstrap CSS and Icons are served locally (works offline)
- Registration validation, password hashing and HttpOnly cookie creation
- Duplicate email blocked, case-insensitively
- `GET /api/auth/me` returns the signed-in user
- Signed-in users are redirected away from login/register
- Task create, read, update, delete
- Task filter by all / pending / completed
- Task sort by due date and priority
- Task complete / un-complete toggle
- Invalid task IDs and invalid dates are rejected
- Study session create, read, update, delete
- Automatic duration calculation
- End time must be later than start time
- Overlapping sessions are rejected
- Daily timetable total duration
- Note create, read, update, delete
- Note search by title and content
- Empty notes are rejected
- Dashboard statistics, upcoming tasks, today's sessions, today's progress
- Per-user data isolation for tasks, sessions, notes and dashboard
- Cross-user edit / delete attempts return `404`
- Logout clears the cookie and protects pages again
- Wrong password rejected; valid login succeeds

A browser smoke test was also run against the running app: login, dashboard
widgets, task create / complete / filter / delete, planner create / invalid time /
overlap / delete, note create / search, timer start / pause / resume / reset /
persistence across sections, and logout.

---

## 8. API overview

All data routes require a valid HttpOnly auth cookie. Records always belong to
the signed-in user.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/register` | Create an account |
| `POST` | `/api/auth/login` | Sign in and set the cookie |
| `POST` | `/api/auth/logout` | Clear the cookie |
| `GET` | `/api/auth/me` | Current user |
| `GET` | `/api/tasks?status=all&sort=dueDate` | List tasks |
| `POST` | `/api/tasks` | Create a task |
| `GET` | `/api/tasks/:id` | Read one task |
| `PUT` | `/api/tasks/:id` | Update a task |
| `PATCH` | `/api/tasks/:id/toggle` | Complete / un-complete |
| `DELETE` | `/api/tasks/:id` | Delete a task |
| `GET` | `/api/sessions?date=YYYY-MM-DD` | Daily study sessions |
| `POST` | `/api/sessions` | Create a session |
| `GET` | `/api/sessions/:id` | Read one session |
| `PUT` | `/api/sessions/:id` | Update a session |
| `DELETE` | `/api/sessions/:id` | Delete a session |
| `GET` | `/api/notes?search=term` | List / search notes |
| `POST` | `/api/notes` | Create a note |
| `GET` | `/api/notes/:id` | Read one note |
| `PUT` | `/api/notes/:id` | Update a note |
| `DELETE` | `/api/notes/:id` | Delete a note |
| `GET` | `/api/dashboard?date=YYYY-MM-DD` | Dashboard statistics and widgets |

Dates are stored as `YYYY-MM-DD` strings and times as `HH:mm` strings, which
keeps tasks and the timetable on the intended day without timezone surprises.

---

## 9. Project structure

```text
StudyFlow/
├── client/                     # Static frontend
│   ├── index.html              # Signed-in single-page workspace
│   ├── login.html
│   ├── register.html
│   ├── 404.html
│   ├── assets/favicon.svg
│   ├── css/style.css           # Full responsive design system
│   └── js/
│       ├── api.js              # Fetch wrapper
│       ├── ui.js               # Toasts, modals, formatting, validation
│       ├── auth.js             # Login / register pages
│       ├── main.js             # App shell, navigation, logout
│       ├── dashboard.js
│       ├── tasks.js
│       ├── planner.js
│       ├── notes.js
│       └── timer.js
├── server/
│   ├── server.js               # Starts the server
│   ├── app.js                  # Express app, security, routes, static files
│   ├── config/db.js
│   ├── controllers/            # auth, task, planner, note, dashboard
│   ├── middleware/             # auth guard, error handling
│   ├── models/                 # User, Task, StudySession, Note
│   ├── routes/
│   └── utils/                  # JWT cookie helpers, validation
├── tests/
│   ├── api.test.js             # 57 API checks
│   └── preview.js              # In-memory preview server
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

Bootstrap and Bootstrap Icons are served from `node_modules` through
`/vendor/...`, so the app works without a CDN or internet connection.

---

## 10. Security notes

- Passwords are hashed with **bcrypt** (`bcryptjs`, 12 salt rounds) and never
  returned by the API.
- The JWT is stored in an **HttpOnly, SameSite=Lax cookie**, not in
  `localStorage`, so page scripts cannot read it.
- In production (`NODE_ENV=production`) the cookie is also `Secure`, which
  requires HTTPS.
- Helmet sets a Content Security Policy and other protective headers.
- Login and registration are rate-limited; the API has a general rate limit.
- Every task, note and session query includes the signed-in user's ID.
- Mongo search input is escaped before being used in a regular expression.
- Validation runs on both the client and the server.

For deployment, set `NODE_ENV=production`, serve over HTTPS, use a long random
`JWT_SECRET`, and restrict `CLIENT_ORIGIN` to your real domain.

---

## 11. Troubleshooting

**`MongoDB connected` never appears / connection refused**

- Make sure MongoDB is running (`mongod` or the Windows service).
- Check `MONGODB_URI` in `.env`.
- For Atlas, confirm your IP is allowed and the password is URL-encoded.

**`EADDRINUSE: address already in use :::5000`**

- Another app is using port 5000. Change `PORT=5001` in `.env`, or stop the other
  process.

**I forgot my password / want a clean database**

- Development only: drop the `studyflow` database in Compass or with
  `mongosh studyflow --eval "db.dropDatabase()"`, then register again.

**Preview says it is downloading MongoDB**

- `mongodb-memory-server` downloads a private MongoDB binary on first use.
  Wait for the download to finish; later runs reuse the cache in
  `tests/.mongo-cache`.

**Styles or icons look broken**

- Make sure `npm install` completed; Bootstrap files are served from
  `node_modules`.

---

## 12. Useful commands

```powershell
npm install        # Install dependencies
npm start          # Run with your MongoDB
npm run dev        # Run and restart on file changes
npm run preview    # Temporary database + demo data
npm test           # 57 automated API checks
```

---

Built for focused students. Plan less, learn more.
