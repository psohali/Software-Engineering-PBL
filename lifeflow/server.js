// server.js - starts the website
require('dotenv').config();
const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');
const { initDb } = require('./db');

const app = express();
app.use(express.json());
app.use(cookieParser());

// API routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/public'));
app.use('/api', require('./routes/user'));
app.use('/api/admin', require('./routes/admin'));

// Website files (HTML, CSS, JS)
app.use(express.static(path.join(__dirname, 'public')));

// Unknown API address
app.use('/api', (req, res) => res.status(404).json({ message: 'Not found.' }));

// Any unexpected error ends up here
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: 'Server error. Please try again.' });
});

const PORT = process.env.PORT || 3000;
initDb()
  .then(() => app.listen(PORT, () => console.log(`LifeFlow running at http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('Could not connect to MySQL. Check your .env file and make sure MySQL is running.');
    console.error(err.message);
    process.exit(1);
  });
