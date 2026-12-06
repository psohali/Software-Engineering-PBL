# LifeFlow - Blood Bank Management System

Node.js + Express + MySQL + plain HTML/CSS/JS.

## How to run (Windows / Mac / Linux)
1. Install **Node.js** (nodejs.org) and **MySQL** (make sure MySQL is running).
2. Open this folder in a terminal.
3. Copy `.env.example` to `.env` and put your MySQL password in `DB_PASSWORD`.
   (On Windows: `copy .env.example .env`)
4. Run:
       npm install
       npm start
5. Open http://localhost:3000

The database `lifeflow`, all tables, sample blood stock and the admin account are created automatically on first start.
Your data stays in MySQL, so it is still there after you restart the server.

## Admin login
Email and password come from `.env` (default: admin@lifeflow.com / Admin@12345). Change them before the first start.
(If you change them later, the admin already in the database is not changed.)

## How the stock rules work
| What happens | Stock |
|---|---|
| Donor submits the Donate form | units **increase** (routes/user.js -> POST /api/donations) |
| Admin clicks Approve on a request | units **decrease** (routes/admin.js -> PUT /api/admin/requests/:id/approve) |
| Admin types a number and clicks Add on the Blood stock tab | units **increase** (POST /api/admin/inventory/add) |
| User asks for more blood than is available, or admin approves with too little stock | **popup**: "Blood not available" |

## Folder guide
- `server.js` - starts the app
- `db.js` - MySQL connection, creates tables, sample stock, admin account
- `routes/` - the backend logic (auth, public, user, admin)
- `middleware/auth.js` - login cookie checks (admin pages are protected on the server)
- `public/` - the website pages, `css/style.css`, `js/common.js` (navbar + popup)
- `schema.sql` - optional manual copy of the table definitions
