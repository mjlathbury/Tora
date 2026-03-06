import { neon } from '@neondatabase/serverless';

export default async (req, context) => {
  try {
    const sql = neon(process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL || '');
    const requests = await sql`SELECT * FROM requests ORDER BY created_at DESC`;
    
    const mapped = requests.map(r => ({
      ...r,
      id: Number(r.id),
      user_id: Number(r.user_id),
      total_hours: Number(r.total_hours)
    }));

    return new Response(JSON.stringify(mapped), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};
