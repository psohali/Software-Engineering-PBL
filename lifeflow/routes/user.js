// routes/user.js - things a logged-in user can do: donate, request blood, see own history
const express = require('express');
const { pool, BLOOD_GROUPS } = require('../db');
const { auth } = require('../middleware/auth');
const router = express.Router();

const phoneOk = (p) => /^[0-9+\-\s]{7,15}$/.test(p || '');

// ---------- DONATE ----------
// Saves donor details + the donation, and INCREASES the available units.
router.post('/donations', auth, async (req, res, next) => {
  const { blood_group, phone, city } = req.body;
  const age = Number(req.body.age);
  const units = Number(req.body.units);

  if (!BLOOD_GROUPS.includes(blood_group)) return res.status(400).json({ message: 'Choose a valid blood group.' });
  if (!Number.isInteger(age) || age < 18 || age > 65) return res.status(400).json({ message: 'Donor age must be between 18 and 65.' });
  if (!phoneOk(phone)) return res.status(400).json({ message: 'Enter a valid phone number.' });
  if (!city || city.trim().length < 2) return res.status(400).json({ message: 'Enter your city.' });
  if (!Number.isInteger(units) || units < 1 || units > 3) return res.status(400).json({ message: 'You can donate 1 to 3 units at a time.' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // create the donor profile, or update it if this user donated before
    await conn.query(
      `INSERT INTO donors (user_id, age, blood_group, phone, city) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE age = VALUES(age), blood_group = VALUES(blood_group), phone = VALUES(phone), city = VALUES(city)`,
      [req.user.id, age, blood_group, phone.trim(), city.trim()]);
    await conn.query('INSERT INTO donations (user_id, blood_group, units) VALUES (?, ?, ?)', [req.user.id, blood_group, units]);
    // units go UP
    await conn.query('UPDATE blood_inventory SET units = units + ? WHERE blood_group = ?', [units, blood_group]);
    await conn.commit();

    const [[row]] = await pool.query('SELECT units FROM blood_inventory WHERE blood_group = ?', [blood_group]);
    res.json({ message: `Thank you! ${units} unit(s) of ${blood_group} added to the blood bank.`, available: row.units });
  } catch (e) {
    await conn.rollback();
    next(e);
  } finally {
    conn.release();
  }
});

// ---------- REQUEST BLOOD ----------
// Saves a PENDING request. Units are only reduced when the admin approves it.
router.post('/requests', auth, async (req, res, next) => {
  try {
    const { patient_name, blood_group, hospital, city, phone } = req.body;
    const units = Number(req.body.units);

    if (!patient_name || patient_name.trim().length < 2) return res.status(400).json({ message: 'Enter the patient name.' });
    if (!BLOOD_GROUPS.includes(blood_group)) return res.status(400).json({ message: 'Choose a valid blood group.' });
    if (!Number.isInteger(units) || units < 1 || units > 10) return res.status(400).json({ message: 'Units must be between 1 and 10.' });
    if (!hospital || hospital.trim().length < 2) return res.status(400).json({ message: 'Enter the hospital name.' });
    if (!city || city.trim().length < 2) return res.status(400).json({ message: 'Enter the city.' });
    if (!phoneOk(phone)) return res.status(400).json({ message: 'Enter a valid contact number.' });

    // Not enough blood? Tell the user (the website shows this as a popup)
    const [rows] = await pool.query('SELECT units FROM blood_inventory WHERE blood_group = ?', [blood_group]);
    const available = rows.length ? rows[0].units : 0;
    if (available < units) {
      return res.status(409).json({
        notAvailable: true,
        available,
        message: available === 0
          ? `Sorry, ${blood_group} blood is not available right now.`
          : `Only ${available} unit(s) of ${blood_group} are available, but you asked for ${units}.`
      });
    }

    await pool.query(
      `INSERT INTO blood_requests (user_id, patient_name, blood_group, units, hospital, city, phone)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, patient_name.trim(), blood_group, units, hospital.trim(), city.trim(), phone.trim()]);
    res.json({ message: 'Your request was submitted. You will see the status in your dashboard once the admin reviews it.' });
  } catch (e) { next(e); }
});

// ---------- MY HISTORY ----------
router.get('/my/donations', auth, async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, blood_group, units, donated_at FROM donations WHERE user_id = ? ORDER BY id DESC', [req.user.id]);
    res.json({ donations: rows });
  } catch (e) { next(e); }
});

router.get('/my/requests', auth, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, patient_name, blood_group, units, hospital, city, status, created_at FROM blood_requests WHERE user_id = ? ORDER BY id DESC',
      [req.user.id]);
    res.json({ requests: rows });
  } catch (e) { next(e); }
});

// ---------- FIND DONORS (logged-in users) ----------
router.get('/donors/search', auth, async (req, res, next) => {
  try {
    const { blood_group, city } = req.query;
    let sql = `SELECT u.name, d.blood_group, d.city FROM donors d JOIN users u ON u.id = d.user_id WHERE 1=1`;
    const params = [];
    if (blood_group) { sql += ' AND d.blood_group = ?'; params.push(blood_group); }
    if (city) { sql += ' AND d.city LIKE ?'; params.push(`%${city.trim()}%`); }
    sql += ' ORDER BY d.id DESC LIMIT 50';
    const [rows] = await pool.query(sql, params);
    res.json({ donors: rows });
  } catch (e) { next(e); }
});

module.exports = router;
