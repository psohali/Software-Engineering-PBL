// routes/admin.js - admin only
const express = require('express');
const { pool, BLOOD_GROUPS } = require('../db');
const { auth, adminOnly } = require('../middleware/auth');
const router = express.Router();

router.use(auth, adminOnly); // every route below needs an admin login

// ---------- DASHBOARD NUMBERS ----------
router.get('/stats', async (req, res, next) => {
  try {
    const [[u]] = await pool.query("SELECT COUNT(*) AS c FROM users WHERE role = 'user'");
    const [[d]] = await pool.query('SELECT COUNT(*) AS c FROM donors');
    const [[p]] = await pool.query("SELECT COUNT(*) AS c FROM blood_requests WHERE status = 'pending'");
    const [[t]] = await pool.query('SELECT COALESCE(SUM(units),0) AS c FROM blood_inventory');
    res.json({ users: u.c, donors: d.c, pendingRequests: p.c, totalUnits: Number(t.c) });
  } catch (e) { next(e); }
});

// ---------- LISTS ----------
router.get('/requests', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, u.email FROM blood_requests r JOIN users u ON u.id = r.user_id ORDER BY (r.status = 'pending') DESC, r.id DESC`);
    res.json({ requests: rows });
  } catch (e) { next(e); }
});

router.get('/donors', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT d.id, u.name, u.email, d.age, d.blood_group, d.phone, d.city, d.created_at
       FROM donors d JOIN users u ON u.id = d.user_id ORDER BY d.id DESC`);
    res.json({ donors: rows });
  } catch (e) { next(e); }
});

router.get('/donations', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT n.id, u.name, n.blood_group, n.units, n.donated_at
       FROM donations n JOIN users u ON u.id = n.user_id ORDER BY n.id DESC LIMIT 100`);
    res.json({ donations: rows });
  } catch (e) { next(e); }
});

// ---------- ADD UNITS MANUALLY ----------
router.post('/inventory/add', async (req, res, next) => {
  try {
    const { blood_group } = req.body;
    const units = Number(req.body.units);
    if (!BLOOD_GROUPS.includes(blood_group)) return res.status(400).json({ message: 'Invalid blood group.' });
    if (!Number.isInteger(units) || units < 1 || units > 1000) return res.status(400).json({ message: 'Enter units between 1 and 1000.' });
    await pool.query('UPDATE blood_inventory SET units = units + ? WHERE blood_group = ?', [units, blood_group]);
    const [[row]] = await pool.query('SELECT units FROM blood_inventory WHERE blood_group = ?', [blood_group]);
    res.json({ message: `Added ${units} unit(s) to ${blood_group}. Now available: ${row.units}.`, available: row.units });
  } catch (e) { next(e); }
});

// ---------- APPROVE REQUEST (units go DOWN) ----------
router.put('/requests/:id/approve', async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // lock the request row so it cannot be approved twice at the same time
    const [reqRows] = await conn.query('SELECT * FROM blood_requests WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!reqRows.length) { await conn.rollback(); return res.status(404).json({ message: 'Request not found.' }); }
    const request = reqRows[0];
    if (request.status !== 'pending') { await conn.rollback(); return res.status(400).json({ message: `This request is already ${request.status}.` }); }

    const [inv] = await conn.query('SELECT units FROM blood_inventory WHERE blood_group = ? FOR UPDATE', [request.blood_group]);
    const available = inv.length ? inv[0].units : 0;
    if (available < request.units) {
      await conn.rollback();
      return res.status(409).json({
        notAvailable: true,
        available,
        message: `Cannot approve: only ${available} unit(s) of ${request.blood_group} available, but ${request.units} requested.`
      });
    }

    await conn.query('UPDATE blood_inventory SET units = units - ? WHERE blood_group = ?', [request.units, request.blood_group]);
    await conn.query("UPDATE blood_requests SET status = 'approved' WHERE id = ?", [request.id]);
    await conn.commit();
    res.json({ message: `Request approved. ${request.units} unit(s) of ${request.blood_group} deducted. Remaining: ${available - request.units}.` });
  } catch (e) {
    await conn.rollback();
    next(e);
  } finally {
    conn.release();
  }
});

router.put('/requests/:id/reject', async (req, res, next) => {
  try {
    const [result] = await pool.query("UPDATE blood_requests SET status = 'rejected' WHERE id = ? AND status = 'pending'", [req.params.id]);
    if (!result.affectedRows) return res.status(400).json({ message: 'Only pending requests can be rejected.' });
    res.json({ message: 'Request rejected.' });
  } catch (e) { next(e); }
});

module.exports = router;
