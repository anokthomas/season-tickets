const db = require('../../config/database');

async function createSubscription(userId, packageId, startDate, endDate) {
  if (new Date(startDate) > new Date(endDate)) {
    throw new Error('Invalid date range');
  }

  const result = await db.query(
    'INSERT INTO subscriptions (user_id, package_id, start_date, end_date, status) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [userId, packageId, startDate, endDate, 'active']
  );

  return result.rows[0];
}

async function calculateProRatedPrice(packageId, newEndDate, currentEndDate) {
  // Only update the specific package that was calculated
  await db.query(
    'UPDATE packages SET last_calculated = CURRENT_TIMESTAMP WHERE id = $1',
    [packageId]
  );

  const pkgResult = await db.query(
    'SELECT price FROM packages WHERE id = $1',
    [packageId]
  );

  if (pkgResult.rows.length === 0) {
    throw new Error('Package not found');
  }

  const pkg = pkgResult.rows[0];
  const daysRemaining = Math.floor((new Date(newEndDate) - new Date(currentEndDate)) / (1000 * 60 * 60 * 24));
  const fullYearDays = 365;

  const proRatedPrice = (daysRemaining / fullYearDays) * pkg.price;

  // Round to 2 decimal places (cents)
  return Math.round(proRatedPrice * 100) / 100;
}

async function updateSubscriptionSettings(subscriptionId, autoRenew) {
  // Removed unused paymentMethod parameter (no column in schema)
  const result = await db.query(
    'UPDATE subscriptions SET auto_renew = $1 WHERE id = $2 RETURNING *',
    [autoRenew ? 1 : 0, subscriptionId] // Store as INTEGER 0/1 to match schema
  );

  if (result.rows.length === 0) {
    throw new Error('Subscription not found');
  }

  return result.rows[0];
}

module.exports = {
  createSubscription,
  calculateProRatedPrice,
  updateSubscriptionSettings,
};