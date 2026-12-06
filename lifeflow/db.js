// db.js - connects to MySQL, creates the database + tables the first time, seeds data.
require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

const DB_NAME = process.env.DB_NAME || 'lifeflow';
const baseConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || ''
};

// One shared pool used by every route (connects lazily on first query)
const pool = mysql.createPool({
  ...baseConfig,
  database: DB_NAME,
  waitForConnections: true,
  connectionLimit: 10
});

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
// Starting sample stock (units). Admin can change these later.
const SAMPLE_STOCK = { 'A+': 12, 'A-': 4, 'B+': 10, 'B-': 3, 'AB+': 5, 'AB-': 2, 'O+': 15, 'O-': 6 };

async function initDb() {
  // 1) create the database if it does not exist
  const conn = await mysql.createConnection(baseConfig);
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await conn.end();

  // 2) create tables
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('user','admin') NOT NULL DEFAULT 'user',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS donors (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    age INT NOT NULL,
    blood_group VARCHAR(3) NOT NULL,
    phone VARCHAR(15) NOT NULL,
    city VARCHAR(100) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS donations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    blood_group VARCHAR(3) NOT NULL,
    units INT NOT NULL,
    donated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS blood_inventory (
    blood_group VARCHAR(3) PRIMARY KEY,
    units INT NOT NULL DEFAULT 0,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS blood_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    patient_name VARCHAR(100) NOT NULL,
    blood_group VARCHAR(3) NOT NULL,
    units INT NOT NULL,
    hospital VARCHAR(150) NOT NULL,
    city VARCHAR(100) NOT NULL,
    phone VARCHAR(15) NOT NULL,
    status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  )`);

  // 3) seed sample stock (only inserts groups that do not exist yet)
  for (const g of BLOOD_GROUPS) {
    await pool.query('INSERT IGNORE INTO blood_inventory (blood_group, units) VALUES (?, ?)', [g, SAMPLE_STOCK[g]]);
  }

  // 4) seed the admin account from .env (password is stored hashed)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@lifeflow.com').toLowerCase();
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ?', [adminEmail]);
  if (rows.length === 0) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'Admin@12345', 10);
    await pool.query('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, "admin")',
      [process.env.ADMIN_NAME || 'Administrator', adminEmail, hash]);
    console.log('Admin account created:', adminEmail);
  }
}

module.exports = { pool, initDb, BLOOD_GROUPS };
