// Aggregate-only visitor analytics for the owner's disclosed, opt-in site.
// Do not log requests or forwarding headers. No exact addresses are persisted.
function coarsePrefix(address) {
  if (typeof address !== "string") return "unknown";
  const v4 = address.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4 && v4.slice(1).every(x=>Number(x)<=255)) {
    return Number(v4[1])+"."+Number(v4[2])+".0.0/16";
  }
  const ipv6 = address.toLowerCase();
  if (ipv6.includes(":") && /^[0-9a-f:]+$/.test(ipv6)) {
    const pieces=ipv6.split("::");
    if(pieces.length>2)return "unknown";
    const left=pieces[0]?pieces[0].split(":"):[];
    const right=pieces.length===2&&pieces[1]?pieces[1].split(":"):[];
    if([...left,...right].some(x=>!x||x.length>4))return "unknown";
    const missing=8-left.length-right.length;
    if((pieces.length===1&&missing!==0)||(pieces.length===2&&missing<1))return "unknown";
    const full=pieces.length===2?[...left,...Array(missing).fill("0"),...right]:left;
    return parseInt(full[0],16).toString(16)+":"+parseInt(full[1],16).toString(16)+"::/32";
  }
  return "unknown";
}
function json(body,status,env) {
  return new Response(JSON.stringify(body),{status,headers:{
    "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store",
    "Access-Control-Allow-Origin":env.ALLOWED_ORIGIN,
    "Vary":"Origin","X-Content-Type-Options":"nosniff"
  }});
}
async function sameSecret(a,b){
  if(!a||!b)return false;
  const enc=new TextEncoder();
  const x=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(a)));
  const y=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(b)));
  let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
async function purge(env){
  await env.DB.batch([
    env.DB.prepare("DELETE FROM daily_stats WHERE day < date('now','-29 days')"),
    env.DB.prepare("DELETE FROM daily_network WHERE day < date('now','-29 days')")
  ]);
}
export default {
  async fetch(req,env){
    const origin=req.headers.get("Origin");
    if(origin!==env.ALLOWED_ORIGIN)return new Response("Forbidden",{status:403,headers:{"Cache-Control":"no-store"}});
    if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":env.ALLOWED_ORIGIN,"Access-Control-Allow-Methods":"POST, GET, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Max-Age":"600","Vary":"Origin"}});
    const path=new URL(req.url).pathname;
    if(path==="/event"&&req.method==="POST"){
      if(!(req.headers.get("Content-Type")||"").toLowerCase().startsWith("application/json"))return json({error:"Invalid request"},415,env);
      let body;
      try{const raw=await req.text();if(raw.length>512)return json({error:"Invalid request"},413,env);body=JSON.parse(raw)}catch{return json({error:"Invalid request"},400,env)}
      if(!body||body.consent!==true||typeof body.sessionStart!=="boolean")return json({error:"Consent required"},400,env);
      const day=new Date().toISOString().slice(0,10);
      const prefix=coarsePrefix(req.headers.get("CF-Connecting-IP"));
      await env.DB.batch([
        env.DB.prepare("INSERT INTO daily_stats(day,pv,sessions) VALUES (?,1,?) ON CONFLICT(day) DO UPDATE SET pv=pv+1,sessions=sessions+excluded.sessions").bind(day,body.sessionStart?1:0),
        env.DB.prepare("INSERT INTO daily_network(day,prefix,pv) VALUES (?,?,1) ON CONFLICT(day,prefix) DO UPDATE SET pv=pv+1").bind(day,prefix)
      ]);
      return json({ok:true},200,env);
    }
    if(path==="/stats"&&req.method==="GET"){
      const auth=req.headers.get("Authorization")||"";
      if(!await sameSecret(auth.startsWith("Bearer ")?auth.slice(7):"",env.ADMIN_TOKEN))return json({error:"Unauthorized"},401,env);
      await purge(env);
      const [a,b]=await env.DB.batch([
        env.DB.prepare("SELECT day,pv,sessions FROM daily_stats ORDER BY day ASC"),
        env.DB.prepare("SELECT prefix,SUM(pv) AS pv FROM daily_network GROUP BY prefix HAVING SUM(pv)>=5 ORDER BY pv DESC LIMIT 25")
      ]);
      return json({daily:a.results||[],network:b.results||[]},200,env);
    }
    return json({error:"Not found"},404,env);
  },
  async scheduled(_event, env){await purge(env)}
};
