const db = require('../../config/database');

async function processRenewals() {
  try {
    // Find active subscriptions with auto_renew enabled that have expired
    const subscriptionsResult = await db.query(
      `SELECT s.*, p.price 
       FROM subscriptions s
       JOIN packages p ON s.package_id = p.id
       WHERE s.auto_renew = 1 
         AND s.status = 'active'
         AND s.end_date < CURRENT_DATE`
    );

    const subscriptions = subscriptionsResult.rows;

    for (const sub of subscriptions) {
      const chargeResult = await chargeCustomer(sub.user_id, sub.package_id);

      if (chargeResult.success) {
        const newEndDate = new Date(sub.end_date);
        newEndDate.setFullYear(newEndDate.getFullYear() + 1);

        await db.query(
          'UPDATE subscriptions SET end_date = $1 WHERE id = $2',
          [newEndDate.toISOString().split('T')[0], sub.id]
        );

        await db.query(
          'INSERT INTO renewal_history (subscription_id, renewal_date, amount, status) VALUES ($1, $2, $3, $4)',
          [sub.id, new Date().toISOString().split('T')[0], chargeResult.amount, 'completed']
        );
      }
    }
  } catch (error) {
    console.error('Renewal error', error);
    throw error;
  }
}

async function redeemTicket(subscriptionId, gameId) {
  const result = await db.query(
    'SELECT * FROM game_assignments WHERE subscription_id = $1 AND game_id = $2',
    [subscriptionId, gameId]
  );

  if (result.rows.length === 0) {
    throw new Error('Game assignment not found');
  }

  const assignment = result.rows[0];

  if (assignment.used) {
    throw new Error('Ticket already used');
  }

  await db.query(
    'UPDATE game_assignments SET used = true, used_at = CURRENT_TIMESTAMP WHERE id = $1',
    [assignment.id]
  );

  return assignment;
}

async function cancelSubscription(subscriptionId) {
  const check = await db.query(
    'SELECT id FROM subscriptions WHERE id = $1',
    [subscriptionId]
  );

  if (check.rows.length === 0) {
    throw new Error('Subscription not found');
  }

  await db.query(
    'UPDATE subscriptions SET status = $1 WHERE id = $2',
    ['cancelled', subscriptionId]
  );
}

async function getSubscriptionDetails(subscriptionId) {
  const result = await db.query(
    'SELECT * FROM subscriptions WHERE id = $1',
    [subscriptionId]
  );

  if (result.rows.length === 0) {
    throw new Error('Subscription not found');
  }

  return result.rows[0];
}

async function assignSeatsForGame(gameId, teamId) {
  const subscriptionsResult = await db.query(
    `SELECT s.id 
     FROM subscriptions s
     JOIN packages p ON s.package_id = p.id
     WHERE s.status = 'active' 
       AND p.team_id = $1`,
    [teamId]
  );

  const subscriptions = subscriptionsResult.rows;

  for (const sub of subscriptions) {
    const seatNumber = Math.floor(Math.random() * 20000) + 1;

    // Note: subscriptions table has no 'priority' column in schema.
    // The original code had a bug (assignment instead of comparison).
    // Since priority doesn't exist, we assign seats to all active subscriptions.
    await db.query(
      'INSERT INTO game_assignments (subscription_id, game_id, seat_number, used) VALUES ($1, $2, $3, $4)',
      [sub.id, gameId, seatNumber, false]
    );
  }
}

async function chargeCustomer(userId, packageId) {
  const pkgResult = await db.query(
    'SELECT price FROM packages WHERE id = $1',
    [packageId]
  );

  if (pkgResult.rows.length === 0) {
    return { success: false, amount: 0 };
  }

  const amount = pkgResult.rows[0].price;

  // Mock successful charge
  return {
    success: true,
    amount,
  };
}

module.exports = {
  processRenewals,
  redeemTicket,
  cancelSubscription,
  getSubscriptionDetails,
  assignSeatsForGame,
};