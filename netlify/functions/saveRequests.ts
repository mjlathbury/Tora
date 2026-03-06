import { neon } from '@neondatabase/serverless';

export default async (req, context) => {
  if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
  try {
    const requests = await req.json();
    const sql = neon(process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '');
    
    if (!requests || requests.length === 0) {
      await sql`DELETE FROM requests`;
      return new Response(JSON.stringify({ success: true }));
    }

    const ids = requests.map(r => r.id);
    await sql`DELETE FROM requests WHERE id != ALL(${ids})`;

    for (const r of requests) {
      const createdAt = r.created_at || new Date().toISOString();
      await sql`
        INSERT INTO requests (id, user_id, user_name, user_employee_number, start_date, end_date, type, status, total_hours, reason, created_at)
        VALUES (${r.id}, ${r.user_id}, ${r.user_name}, ${r.user_employee_number}, ${r.start_date}, ${r.end_date}, ${r.type}, ${r.status}, ${r.total_hours}, ${r.reason || ''}, ${createdAt})
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status,
          user_name = EXCLUDED.user_name,
          user_employee_number = EXCLUDED.user_employee_number,
          start_date = EXCLUDED.start_date,
          end_date = EXCLUDED.end_date,
          type = EXCLUDED.type,
          total_hours = EXCLUDED.total_hours,
          reason = EXCLUDED.reason
      `;
    }
    
    return new Response(JSON.stringify({ success: true }));
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
