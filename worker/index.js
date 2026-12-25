// Aggregate-only analytics; never read, log, or persist visitor IPs or other identifiers.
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
    env.DB.prepare("DELETE FROM daily_stats WHERE day < date('now','-29 days')")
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
      if(!body||typeof body.sessionStart!=="boolean")return json({error:"Invalid request"},400,env);
      const day=new Date().toISOString().slice(0,10);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO daily_stats(day,pv,sessions) VALUES (?,1,?) ON CONFLICT(day) DO UPDATE SET pv=pv+1,sessions=sessions+excluded.sessions").bind(day,body.sessionStart?1:0)
      ]);
      return json({ok:true},200,env);
    }
    if(path==="/stats"&&req.method==="GET"){
      const auth=req.headers.get("Authorization")||"";
      if(!await sameSecret(auth.startsWith("Bearer ")?auth.slice(7):"",env.ADMIN_TOKEN))return json({error:"Unauthorized"},401,env);
      await purge(env);
      const [a]=await env.DB.batch([
        env.DB.prepare("SELECT day,pv,sessions FROM daily_stats ORDER BY day ASC")
      ]);
      return json({daily:a.results||[]},200,env);
    }
    return json({error:"Not found"},404,env);
  },
  async scheduled(_event, env){await purge(env)}
};
