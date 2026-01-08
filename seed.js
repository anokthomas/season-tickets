// seed.js
const db = require('./src/config/database');

async function seed() {
  console.log('🌱 Hard Resetting Database...');

  try {
    // --- 1. DROP OLD TABLES (Force Cleanup) ---
    // We drop in specific order to avoid foreign key conflicts
    console.log('...Dropping old tables');
    await db.query('DROP TABLE IF EXISTS game_assignments');
    await db.query('DROP TABLE IF EXISTS subscriptions');
    await db.query('DROP TABLE IF EXISTS packages');
    await db.query('DROP TABLE IF EXISTS teams');
    await db.query('DROP TABLE IF EXISTS users');

    // --- 2. CREATE TABLES ---
    console.log('...Recreating Schema');
    
    // Users
    await db.query(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT DEFAULT 'user'
      )
    `);

    // Teams
    await db.query(`
      CREATE TABLE teams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        code TEXT NOT NULL
      )
    `);

    // Packages
    await db.query(`
      CREATE TABLE packages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        team_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id)
      )
    `);

    // Subscriptions
    await db.query(`
      CREATE TABLE subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        package_id INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        status TEXT DEFAULT 'active',
        auto_renew BOOLEAN DEFAULT 0,
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (package_id) REFERENCES packages(id)
      )
    `);

    // Game Assignments
    await db.query(`
      CREATE TABLE game_assignments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        subscription_id INTEGER NOT NULL,
        game_id TEXT NOT NULL,
        seat_number INTEGER,
        used BOOLEAN DEFAULT 0,
        used_at TEXT,
        FOREIGN KEY (subscription_id) REFERENCES subscriptions(id)
      )
    `);

    // --- 3. INSERT DATA ---
    console.log('...Inserting Fresh Data');

    // SQLite usually uses ? for params, but your wrapper might use $1.
    // I will use $1 syntax here based on your previous "subscription.js" code which used $1.
    
    // Teams
    const t1 = await db.query(
      `INSERT INTO teams (name, code) VALUES ($1, $2) RETURNING id`,
      ['Golden State Warriors', 'GSW']
    );
    const t2 = await db.query(
      `INSERT INTO teams (name, code) VALUES ($1, $2) RETURNING id`,
      ['LA Lakers', 'LAL']
    );

    // Packages
    // Note: Adjusting to handle if your DB wrapper returns .id directly or .rows[0].id
    const id1 = t1.rows ? t1.rows[0].id : t1.id || t1.lastID; 
    const id2 = t2.rows ? t2.rows[0].id : t2.id || t2.lastID;

    await db.query(
      `INSERT INTO packages (team_id, name, price) VALUES ($1, $2, $3)`,
      [id1, 'Gold Season Pass', 500.00]
    );
    await db.query(
      `INSERT INTO packages (team_id, name, price) VALUES ($1, $2, $3)`,
      [id1, 'Silver Monthly', 150.00]
    );
    await db.query(
      `INSERT INTO packages (team_id, name, price) VALUES ($1, $2, $3)`,
      [id2, 'VIP Access', 900.00]
    );

    // User
    await db.query(
      `INSERT INTO users (email, password, role) VALUES ($1, $2, $3)`,
      ['test@test.com', 'password123', 'user']
    );

    console.log('✅ Database rebuilt and seeded successfully!');
    process.exit(0);

  } catch (error) {
    console.error('❌ Seeding failed:', error.message);
    process.exit(1);
  }
}

seed();