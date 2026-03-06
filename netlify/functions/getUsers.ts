import { neon } from '@neondatabase/serverless';

export default async (req, context) => {
  try {
    const sql = neon(process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '');
    const users = await sql`SELECT * FROM users ORDER BY id ASC`;
    
    const mapped = users.map(u => ({
      ...u,
      id: Number(u.id),
      contract_hours_per_week: Number(u.contract_hours_per_week),
      entitlement_weeks: Number(u.entitlement_weeks),
      carry_over_hours: Number(u.carry_over_hours)
    }));

    return new Response(JSON.stringify(mapped), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
