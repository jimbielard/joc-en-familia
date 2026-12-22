import {neon} from '@neondatabase/serverless';
import {createHash,timingSafeEqual} from 'node:crypto';
export const dynamic='force-dynamic';
const HOST_HASH='d5e504582f5e5245d3a980a342b33d16c396ffd667126406918251f6c2c45f42';
function isHost(req){
  const token=req.headers.get('x-host-token')||'';
  const got=createHash('sha256').update(token).digest();
  const expected=(process.env.JOC_HOST_PIN ? createHash('sha256').update(process.env.JOC_HOST_PIN).digest() : Buffer.from(HOST_HASH,'hex'));
  return got.length===expected.length&&timingSafeEqual(got,expected);
}
async function db(){const sql=neon(process.env.DATABASE_URL);await sql`CREATE TABLE IF NOT EXISTS jef_game (room text PRIMARY KEY, state jsonb NOT NULL)`;return sql}
function publicState(state){
  if(!state)return null;
  const bank=(state.bank||[]).map((q,i)=>{
    const current=i===state.index;
    const visible=current&&state.revealed;
    const {answer,song,artist,localTrack,trackId,audio,...rest}=q;
    return {...rest,answer:visible?answer:''};
  });
  return {...state,bank};
}
export async function GET(req){
  const sql=await db();
  const rows=await sql`SELECT state FROM jef_game WHERE room='main'`;
  const state=rows[0]?.state||null;
  const host=isHost(req); return Response.json({state:host?state:publicState(state),host,serverNow:Date.now()},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(req){
  if(!isHost(req))return Response.json({error:'Unauthorized'},{status:401});
  const {state,startSeconds}=await req.json();
  if(!state||!Array.isArray(state.teams)||!Array.isArray(state.bank))return Response.json({error:'Invalid state'},{status:400});
  if(startSeconds!==undefined&&(!Number.isInteger(startSeconds)||startSeconds<1||startSeconds>3600||(!state.buzzerId&&!state.answerId)))return Response.json({error:'Temps o torn no vàlid'},{status:400});
  try{const sql=await db();if(startSeconds!==undefined){state.deadline=Date.now()+startSeconds*1000;state.remaining=startSeconds;}await sql`INSERT INTO jef_game(room,state) VALUES('main',${JSON.stringify(state)}::jsonb) ON CONFLICT(room) DO UPDATE SET state=EXCLUDED.state`;return Response.json({ok:true,state,serverNow:Date.now()});}catch(e){console.error('jef game save failed',e?.code||'unknown');return Response.json({error:'No s’ha pogut desar el torn al servidor.'},{status:503});}
}
