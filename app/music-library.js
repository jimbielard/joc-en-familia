'use client';
import {useEffect,useState} from 'react';

const STORE='jef-music-catalog-v1';
const MAX=300;
const keyOf=t=>[t.artist,t.title].map(s=>String(s||'').trim().toLowerCase()).join('|');
function fallbackMetadata(file){
  const name=file.name.replace(/\.[^.]+$/,'').replace(/^\d{1,3}[. _-]+/,'').trim();
  const split=name.indexOf(' - ');
  return split>0?{artist:name.slice(0,split),title:name.slice(split+3)}:{artist:'',title:name};
}
async function metadata(file){
  const fallback=fallbackMetadata(file);
  let title='',artist='';
  try{
    const head=new Uint8Array(await file.slice(0,262144).arrayBuffer());
    if(head.length>=10&&String.fromCharCode(...head.slice(0,3))==='ID3'&&[3,4].includes(head[3])&&!(head[5]&192)){
      const v=head[3], sync=(b,o)=>((b[o]&127)<<21)|((b[o+1]&127)<<14)|((b[o+2]&127)<<7)|(b[o+3]&127);
      const end=Math.min(head.length,10+sync(head,6));
      for(let pos=10;pos+10<=end;){
        const id=String.fromCharCode(...head.slice(pos,pos+4));
        const size=v===4?sync(head,pos+4):new DataView(head.buffer).getUint32(pos+4);
        if(!size||!/^\w{4}$/.test(id)||pos+10+size>end)break;
        if((id==='TIT2'||id==='TPE1')&&head[pos+8]===0&&head[pos+9]===0){
          const bytes=head.slice(pos+10,pos+10+size), enc=bytes[0], body=bytes.slice(1);
          let value='';
          if(enc===0)value=new TextDecoder('windows-1252').decode(body);
          if(enc===3)value=new TextDecoder('utf-8').decode(body);
          if(enc===1)value=new TextDecoder(body[0]===254&&body[1]===255?'utf-16be':'utf-16le').decode(body);
          if(enc===2)value=new TextDecoder('utf-16be').decode(body);
          value=value.replace(/\u0000/g,'').trim();
          if(id==='TIT2')title=value;else artist=value;
        }
        pos+=10+size;
      }
    }
    if(!title||!artist){
      const tail=new Uint8Array(await file.slice(Math.max(0,file.size-128)).arrayBuffer());
      if(tail.length===128&&String.fromCharCode(...tail.slice(0,3))==='TAG'){
        const dec=new TextDecoder('windows-1252');
        title=title||dec.decode(tail.slice(3,33)).replace(/\u0000/g,'').trim();
        artist=artist||dec.decode(tail.slice(33,63)).replace(/\u0000/g,'').trim();
      }
    }
  }catch{}
  return {title:(title||fallback.title||file.name).slice(0,200),artist:(artist||fallback.artist).slice(0,200)};
}

export default function MusicLibrary({trackPut,hostToken,usedIds,onGenerate}){
  const [catalog,setCatalog]=useState([]),[working,setWorking]=useState(false),[count,setCount]=useState(12),[status,setStatus]=useState(''),[filter,setFilter]=useState('');
  useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(STORE)||'[]');if(Array.isArray(saved))setCatalog(saved)}catch{}},[]);
  const eligible=catalog.filter(t=>!usedIds.includes(t.id));
  const shown=catalog.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(filter.toLowerCase()));
  function persist(next){localStorage.setItem(STORE,JSON.stringify(next));setCatalog(next)}
  async function upload(files){
    setWorking(true);let next=[...catalog],added=0,skipped=0,failed=0;
    try{
      for(const file of files){
        if(!/\.mp3$/i.test(file.name)||next.length>=MAX){skipped++;continue}
        try{
          const info=await metadata(file);
          if(next.some(t=>keyOf(t)===keyOf(info))){skipped++;continue}
          const id='music-'+crypto.randomUUID();
          await trackPut(id,file);
          next.push({id,...info});added++;
          persist([...next]);
          setStatus('Desant cançons: '+added+'…');
        }catch{failed++}
      }
      setStatus(added+' cançons afegides · '+skipped+' omeses · '+failed+' errors.');
    }finally{setWorking(false)}
  }
  async function generate(useAI){
    if(working||!eligible.length)return;
    const n=Math.min(count,eligible.length);
    let picks=[];
    setWorking(true);setStatus(useAI?'La IA està triant els èxits…':'Preparant la selecció aleatòria…');
    try{
      if(useAI){
        const r=await fetch('/api/music-select',{method:'POST',headers:{'Content-Type':'application/json','x-host-token':hostToken},body:JSON.stringify({count:n,tracks:eligible.map(({id,title,artist})=>({id,title,artist}))})});
        const data=await r.json();if(!r.ok)throw Error(data.error||'No s’ha pogut fer la selecció');
        picks=data.ids.map(id=>eligible.find(x=>x.id===id)).filter(Boolean);
        if(picks.length!==n||new Set(picks.map(x=>x.id)).size!==n)throw Error('Selecció incompleta');
      }else{
        const shuffled=[...eligible];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]}
        picks=shuffled.slice(0,n);
      }
      onGenerate(picks);
      setStatus(picks.length+' cançons afegides al concurs. '+(useAI?'Selecció de la IA.':'Selecció aleatòria.'));
    }catch(e){setStatus('No s’ha pogut completar: '+e.message+'. Pots fer servir la selecció aleatòria.')}
    finally{setWorking(false)}
  }
  return <section className="questionedit">
    <h3>Biblioteca musical</h3>
    <p>Carrega els MP3 que tinguis autorització per utilitzar. La música queda en aquest navegador: fes-ho al portàtil que reproduirà el so.</p>
    <label>Carregar cançons (fins a {MAX})<input type="file" accept=".mp3,audio/mpeg" multiple disabled={working} onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)upload(files)}}/></label>
    <p>{catalog.length} cançons a la biblioteca · {eligible.length} disponibles per afegir</p>
    <label>Nombre de cançons per ronda<input type="number" min="1" max="40" value={count} disabled={working} onChange={e=>setCount(Math.min(40,Math.max(1,Math.floor(+e.target.value||1))))}/></label>
    <div className="actions"><button disabled={working||!eligible.length} onClick={()=>generate(true)}>Triar èxits amb IA</button><button disabled={working||!eligible.length} onClick={()=>generate(false)}>Selecció aleatòria</button></div>
    {status&&<p role="status">{status}</p>}
    {catalog.length>0&&<details><summary>Revisar títols i intèrprets</summary>
      <p>Si el MP3 no té etiquetes, es fa servir el nom del fitxer (Intèrpret - Títol). Revisa les dades abans de preparar la ronda.</p>
      <input placeholder="Cercar cançó" value={filter} onChange={e=>setFilter(e.target.value)}/>
      {shown.map(t=><div className="questionedit" key={t.id}><label>Títol<input value={t.title} disabled={working||usedIds.includes(t.id)} onChange={e=>persist(catalog.map(x=>x.id===t.id?{...x,title:e.target.value}:x))}/></label><label>Intèrpret<input value={t.artist} disabled={working||usedIds.includes(t.id)} onChange={e=>persist(catalog.map(x=>x.id===t.id?{...x,artist:e.target.value}:x))}/></label>{usedIds.includes(t.id)&&<small>Ja és al concurs</small>}</div>)}
    </details>}
  </section>;
}
