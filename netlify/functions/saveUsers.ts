import { neon } from '@neondatabase/serverless';

export default async (req, context) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  try {
    const users = await req.json();
    const sql = neon(process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '');
    
    if (!users || users.length === 0) {
      await sql`DELETE FROM users`;
      return new Response(JSON.stringify({ success: true }));
    }

    const ids = users.map(u => u.id);
    await sql`DELETE FROM users WHERE id != ALL(${ids})`;

    for (const u of users) {
      await sql`
        INSERT INTO users (id, name, email, employee_number, role, contract_hours_per_week, entitlement_weeks, carry_over_hours, balances)
        VALUES (${u.id}, ${u.name}, ${u.email}, ${u.employee_number}, ${u.role}, ${u.contract_hours_per_week}, ${u.entitlement_weeks}, ${u.carry_over_hours}, ${JSON.stringify(u.balances)})
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          email = EXCLUDED.email,
          employee_number = EXCLUDED.employee_number,
          role = EXCLUDED.role,
          contract_hours_per_week = EXCLUDED.contract_hours_per_week,
          entitlement_weeks = EXCLUDED.entitlement_weeks,
          carry_over_hours = EXCLUDED.carry_over_hours,
          balances = EXCLUDED.balances
      `;
    }
    
    return new Response(JSON.stringify({ success: true }));
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
