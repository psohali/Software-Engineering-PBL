// routes/public.js - blood stock (anyone can view)
const express = require('express');
const { pool, BLOOD_GROUPS } = require('../db');
const router = express.Router();

// All blood groups with available units
router.get('/inventory', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT blood_group, units FROM blood_inventory');
    rows.sort((a, b) => BLOOD_GROUPS.indexOf(a.blood_group) - BLOOD_GROUPS.indexOf(b.blood_group));
    res.json({ inventory: rows });
  } catch (e) { next(e); }
});

// Quick check used by the request form: is this much blood available?
router.get('/inventory/check', async (req, res, next) => {
  try {
    const group = req.query.blood_group;
    const units = Number(req.query.units || 1);
    if (!BLOOD_GROUPS.includes(group)) return res.status(400).json({ message: 'Invalid blood group.' });
    const [rows] = await pool.query('SELECT units FROM blood_inventory WHERE blood_group = ?', [group]);
    const available = rows.length ? rows[0].units : 0;
    res.json({ blood_group: group, available, enough: available >= units });
  } catch (e) { next(e); }
});

module.exports = router;
