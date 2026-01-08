const express = require('express');
const db = require('../../config/database'); // Added DB connection for user lookups
const authService = require('../../services/auth_service');

const router = express.Router();

// POST /api/auth/register - Create a new user (The missing endpoint)
router.post('/register', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // 1. Check if user already exists
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // 2. Insert new user (Role defaults to 'user')
    // NOTE: In a production app, you MUST hash this password (e.g., bcrypt).
    // We are storing plain text here to match your "shaky backend" setup.
    const result = await db.query(
      'INSERT INTO users (email, password, role) VALUES ($1, $2, $3) RETURNING id, email, role',
      [email, password, 'user']
    );

    res.status(201).json({ 
      message: 'User registered successfully', 
      user: result.rows[0] 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/token - Login (Updated to verify Email/Password)
router.post('/token', async (req, res) => {
  try {
    // The GUI sends email/password. The original code only accepted userId.
    const { email, password, userId } = req.body;

    let targetUserId = userId;

    // If email/password provided (GUI Login Flow), verify them
    if (email && password) {
      const userResult = await db.query('SELECT * FROM users WHERE email = $1', [email]);
      
      if (userResult.rows.length === 0) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const user = userResult.rows[0];

      // Simple password check (Replace with bcrypt.compare if you used hashing)
      if (user.password !== password) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      targetUserId = user.id;
    }

    if (!targetUserId) {
      return res.status(400).json({ error: 'User ID or Email/Password required' });
    }

    // Generate token
    const token = await authService.generateAccessToken(targetUserId);
    
    // Return token AND user info (so the GUI knows who logged in)
    res.json({ 
      token, 
      expiresIn: 86400,
      user: { id: targetUserId } 
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/auth/validate - Validate token
router.post('/validate', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'token required' });
    }

    const tokenData = await authService.validateToken(token);
    res.json({ valid: true, userId: tokenData.user_id });
  } catch (error) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// POST /api/auth/logout - Invalidate token
router.post('/logout', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      // Allow logout to proceed even if token is missing (common UX pattern)
      return res.status(200).json({ success: true });
    }

    await authService.invalidateToken(token);
    res.status(200).json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;