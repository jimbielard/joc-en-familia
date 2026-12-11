import {createHash,timingSafeEqual} from 'node:crypto';
export const dynamic='force-dynamic';
const HOST_HASH='d5e504582f5e5245d3a980a342b33d16c396ffd667126406918251f6c2c45f42';
function isHost(req){const token=req.headers.get('x-host-token')||'';const got=createHash('sha256').update(token).digest();const exp=Buffer.from(HOST_HASH,'hex');return got.length===exp.length&&timingSafeEqual(got,exp)}
export async function POST(req){
  if(!isHost(req))return Response.json({error:'Unauthorized'},{status:401});
  if(!process.env.OPENAI_API_KEY)return Response.json({error:'OPENAI_API_KEY missing'},{status:503});
  const body=await req.json();
  const text=String(body.text||'').trim();
  if(!text)return Response.json({error:'Empty input'},{status:400});
  const team=String(body.team||'la família');
  const question=String(body.question||'');
  const answer=String(body.correctAnswer||'');
  const scores=Array.isArray(body.scores)?body.scores:[];
  const instructions=`Ets la presentadora en català d'un concurs familiar de Cap d'Any anomenat JOC EN FAMÍLIA. Sigues àgil, divertida i càlida. Respon en català, màxim 2 frases, sense explicar regles llargues. No revelis la resposta correcta si el presentador encara no l'ha revelat. Pots fer humor lleuger amb la situació, mai humiliant. Si la intervenció sembla una resposta a una pregunta, comenta-la sense puntuar automàticament: la puntuació sempre la decideix el presentador.`;
  const input=`Equip: ${team}\nPregunta actual: ${question}\nResposta correcta (privada, no la revelis tret que ja sigui públic): ${answer}\nMarcador: ${scores.map(s=>s.name+': '+s.score).join(', ')}\nIntervenció del participant: ${text}`;
  const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-6.2-sol',instructions,input,max_output_tokens:120})});
  const j=await r.json();
  if(!r.ok)return Response.json({error:j?.error?.message||'OpenAI error'},{status:r.status});
  const output=(j.output_text||j.output?.flatMap(x=>x.content||[]).map(x=>x.text||'').join('')||'').trim();
  return Response.json({reply:output||'D’acord, família. Continuem!'});
}
