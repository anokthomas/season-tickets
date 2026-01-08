const express = require('express');
const db = require('../../config/database'); // Fixed relative path (assuming src/api/routes/subscriptions.js → src/config/database.js)

const router = express.Router();

// GET /api/subscriptions/user/:userId - List all subscriptions for a user
router.get('/user/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    const result = await db.query(
      'SELECT * FROM subscriptions WHERE user_id = $1 ORDER BY start_date DESC',
      [userId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/subscriptions/:id - Get subscription details
router.get('/:id', async (req, res) => {
  try {
    const subscriptionId = req.params.id;

    const result = await db.query(
      'SELECT * FROM subscriptions WHERE id = $1',
      [subscriptionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions - Create new subscription
router.post('/', async (req, res) => {
  try {
    const { userId, packageId, startDate, endDate } = req.body;

    // Fix for Bug #13: Reject start dates that are in the past
    // We compare the startDate against the current time.
    if (new Date(startDate) < new Date()) {
      return res.status(400).json({ error: 'Start date cannot be in the past' });
    }

    // Fix for Bug #12: Prevent duplicate active subscription
    const existing = await db.query(
      'SELECT id FROM subscriptions WHERE user_id = $1 AND package_id = $2 AND status = $3',
      [userId, packageId, 'active']
    );

    if (existing.rows.length > 0) {
      // Fixed "error is not defined" crash by providing a specific string
      return res.status(400).json({ error: 'Active subscription already exists for this package' });
    }

    const result = await db.query(
      'INSERT INTO subscriptions (user_id, package_id, start_date, end_date, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [userId, packageId, startDate, endDate, 'active']
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PUT /api/subscriptions/:id/renew - Renew subscription
router.put('/:id/renew', async (req, res) => {
  try {
    const subscriptionId = req.params.id;

    const result = await db.query(
      'SELECT * FROM subscriptions WHERE id = $1',
      [subscriptionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    const subscription = result.rows[0];
    const newEndDate = new Date(subscription.end_date);
    newEndDate.setFullYear(newEndDate.getFullYear() + 1);

    await db.query(
      'UPDATE subscriptions SET end_date = $1 WHERE id = $2',
      [newEndDate.toISOString().split('T')[0], subscriptionId] // Store as YYYY-MM-DD
    );

    res.json({ renewed: true, newEndDate: newEndDate.toISOString().split('T')[0] });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions/:id/cancel - Cancel subscription
router.post('/:id/cancel', async (req, res) => {
  try {
    const subscriptionId = req.params.id;

    const check = await db.query(
      'SELECT id FROM subscriptions WHERE id = $1',
      [subscriptionId]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    await db.query(
      'UPDATE subscriptions SET status = $1 WHERE id = $2',
      ['cancelled', subscriptionId]
    );

    res.json({ cancelled: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions/:id/use-ticket - Redeem a ticket
router.post('/:id/use-ticket', async (req, res) => {
  try {
    const { gameId } = req.body;
    const subscriptionId = req.params.id;

    const assignmentResult = await db.query(
      'SELECT * FROM game_assignments WHERE subscription_id = $1 AND game_id = $2',
      [subscriptionId, gameId]
    );

    if (assignmentResult.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const assignment = assignmentResult.rows[0];

    if (assignment.used) {
      return res.status(400).json({ error: 'Ticket already used' });
    }

    await db.query(
      'UPDATE game_assignments SET used = true, used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [assignment.id]
    );

    res.json({ redeemed: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions/:id/assign-ticket - Assign a ticket (testing helper)
router.post('/:id/assign-ticket', async (req, res) => {
  try {
    const subscriptionId = req.params.id;
    const { gameId, seatNumber } = req.body;

    const sub = await db.query(
      'SELECT id FROM subscriptions WHERE id = $1',
      [subscriptionId]
    );

    if (sub.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    const seat = typeof seatNumber === 'number' ? seatNumber : Math.floor(Math.random() * 20000) + 1;

    const result = await db.query(
      'INSERT INTO game_assignments (subscription_id, game_id, seat_number, used) VALUES ($1, $2, $3, $4) RETURNING *',
      [subscriptionId, gameId, seat, false]
    );

    res.status(201).json({ assigned: true, assignmentId: result.rows[0].id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/subscriptions/:id/settings - Update subscription settings (e.g., auto_renew)
router.put('/:id/settings', async (req, res) => {
  try {
    const { autoRenew } = req.body;
    const subscriptionId = req.params.id;

    const result = await db.query(
      'UPDATE subscriptions SET auto_renew = $1 WHERE id = $2 RETURNING *',
      [autoRenew, subscriptionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions/:id/calculate-price - Calculate pro-rated price
router.post('/:id/calculate-price', async (req, res) => {
  try {
    const { newEndDate } = req.body;
    const subscriptionId = req.params.id;

    const sub = await db.query(
      'SELECT * FROM subscriptions WHERE id = $1',
      [subscriptionId]
    );

    if (sub.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    const pkg = await db.query(
      'SELECT price FROM packages WHERE id = $1',
      [sub.rows[0].package_id]
    );

    if (pkg.rows.length === 0) {
      return res.status(404).json({ error: 'Package not found' });
    }

    const daysRemaining = Math.floor(
      (new Date(newEndDate) - new Date(sub.rows[0].end_date)) / (1000 * 60 * 60 * 24)
    );

    const proRatedPrice = (daysRemaining / 365) * pkg.rows[0].price;

    res.json({ price: Math.round(proRatedPrice * 100) / 100 }); // Rounded to 2 decimal places
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/subscriptions/process-renewals - Trigger renewal processing (admin)
router.post('/process-renewals', async (req, res) => {
  try {
    const subscriptionManager = require('../../services/subscription_manager');
    await subscriptionManager.processRenewals();

    res.json({ processed: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;