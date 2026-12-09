import {neon} from '@neondatabase/serverless';
export const dynamic='force-dynamic';
async function db(){const sql=neon(process.env.DATABASE_URL);await sql`CREATE TABLE IF NOT EXISTS jef_game (room text PRIMARY KEY, state jsonb NOT NULL)`;return sql}
export async function GET(){const sql=await db();const rows=await sql`SELECT state FROM jef_game WHERE room='main'`;return Response.json({state:rows[0]?.state||null},{headers:{'Cache-Control':'no-store'}})}
export async function POST(req){const {state}=await req.json();if(!state||!Array.isArray(state.teams)||!Array.isArray(state.bank))return Response.json({error:'Invalid state'},{status:400});const sql=await db();await sql`INSERT INTO jef_game(room,state) VALUES('main',${JSON.stringify(state)}::jsonb) ON CONFLICT(room) DO UPDATE SET state=EXCLUDED.state`;return Response.json({ok:true})}
