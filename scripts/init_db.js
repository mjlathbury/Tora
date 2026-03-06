import { neon } from '@neondatabase/serverless';

async function initDB() {
  const sql = neon(process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '');
  
  console.log("Dropping old tables...");
  await sql`DROP TABLE IF EXISTS requests CASCADE`;
  await sql`DROP TABLE IF EXISTS users CASCADE`;

  console.log("Creating users table...");
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      employee_number VARCHAR(50) NOT NULL UNIQUE,
      role VARCHAR(50) NOT NULL DEFAULT 'employee',
      contract_hours_per_week NUMERIC NOT NULL,
      entitlement_weeks NUMERIC NOT NULL DEFAULT 5.6,
      carry_over_hours NUMERIC NOT NULL DEFAULT 0,
      balances JSONB NOT NULL DEFAULT '{}'
    );
  `;

  console.log("Creating requests table...");
  await sql`
    CREATE TABLE IF NOT EXISTS requests (
      id BIGINT PRIMARY KEY,
      user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      user_name VARCHAR(255) NOT NULL,
      user_employee_number VARCHAR(50) NOT NULL,
      start_date VARCHAR(50) NOT NULL,
      end_date VARCHAR(50) NOT NULL,
      type VARCHAR(50) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      total_hours NUMERIC NOT NULL,
      reason TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `;

  console.log("Database initialized successfully with BIGINT!");
}

initDB().catch(console.error);
