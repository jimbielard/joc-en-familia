import {neon} from '@neondatabase/serverless';
import {createHash,timingSafeEqual} from 'node:crypto';
export const dynamic='force-dynamic';
const HOST_HASH='d5e504582f5e5245d3a980a342b33d16c396ffd667126406918251f6c2c45f42';
function isHost(req){const token=req.headers.get('x-host-token')||'';const got=createHash('sha256').update(token).digest();const exp=(process.env.JOC_HOST_PIN ? createHash('sha256').update(process.env.JOC_HOST_PIN).digest() : Buffer.from(HOST_HASH,'hex'));return got.length===exp.length&&timingSafeEqual(got,exp)}
async function db(){const sql=neon(process.env.DATABASE_URL);await sql`CREATE TABLE IF NOT EXISTS jef_answers (round_id text NOT NULL, team text NOT NULL, answer text NOT NULL, wager integer NOT NULL DEFAULT 0, PRIMARY KEY(round_id,team))`;return sql}
export async function GET(req){
  if(!isHost(req))return Response.json({error:'Unauthorized'},{status:401});
  const round=new URL(req.url).searchParams.get('round');
  if(!round)return Response.json({answers:[]});
  const sql=await db();
  const rows=await sql`SELECT team,answer,wager FROM jef_answers WHERE round_id=${round}`;
  return Response.json({answers:rows},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(req){
  const {round,team,answer,wager}=await req.json();
  if(![round,team,answer].every(x=>typeof x==='string'&&x.length<=500)||!round||!team||!answer.trim()||!Number.isSafeInteger(wager)||wager<0)return Response.json({error:'Invalid input'},{status:400});
  const sql=await db();
  const rows=await sql`SELECT state FROM jef_game WHERE room='main'`;
  const s=rows[0]?.state;
  const t=s?.teams?.find(t=>String(t.id)===team&&t.active);
  if(!t||s.answerId!==round||s.revealed||s.answersClosed||s.showPodium||(s.deadline&&Date.now()>=s.deadline)||wager>Math.max(0,t.score))return Response.json({error:'Closed or invalid'},{status:409});
  await sql`INSERT INTO jef_answers(round_id,team,answer,wager) VALUES(${round},${team},${answer},${wager}) ON CONFLICT DO NOTHING`;
  return Response.json({ok:true});
}
