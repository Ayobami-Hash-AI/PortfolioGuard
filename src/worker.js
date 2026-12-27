const base='https://portfolio.example',day=86400000
const reply=(body,status=200,html=false)=>new Response(body,{status,headers:{'Content-Type':html?'text/html;charset=utf-8':'text/plain;charset=utf-8','Cache-Control':'private, no-store','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",'Referrer-Policy':'same-origin'}})
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const time=t=>new Date(t).toLocaleString('en-CA',{timeZone:'America/Toronto',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
async function protect(env,text,encode){
 const key=await crypto.subtle.importKey('raw',bytes(env.ALERT_WRAP_KEY),'AES-GCM',false,['encrypt','decrypt'])
 if(encode){
  const iv=crypto.getRandomValues(new Uint8Array(12)), data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(text))
  return btoa(String.fromCharCode(...iv,...new Uint8Array(data)))
 }
 const buf=bytes(text)
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12)))
}
async function mail(env,key,subject,text){
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({from:'Portfolio <onboarding@resend.dev>',to:[env.REPORT_OWNER],subject,text:text+'\n\nPrivate dashboard: '+base+'/insights'}),signal:AbortSignal.timeout(9000)})
 return res.ok
}
async function notify(env,sid,summary){
 const q=env.DB.prepare.bind(env.DB)
 const config=await q('SELECT sealed FROM mail_config WHERE id=1').first()
 if(!config)return
 const now=Date.now()
 const claim=await q("UPDATE visits SET alert='queued' WHERE sid=? AND alert='off' AND (SELECT count(*) FROM visits WHERE started>? AND alert!='off')<40 AND NOT EXISTS(SELECT 1 FROM visits WHERE started>? AND alert!='off')").bind(sid,now-day,now-60000).run()
 if(!claim.meta.changes)return
 let ok=false
 try{ok=await mail(env,await protect(env,config.sealed,false),'New portfolio visit · '+time(now),summary)}catch{}
 await q('UPDATE visits SET alert=? WHERE sid=?').bind(ok?'accepted':'failed',sid).run()
}
async function record(req,env,ctx){
 const ua=req.headers.get('user-agent')||''
 if(!ua||/bot|crawl|spider|headless|preview|lighthouse|curl|wget|facebookexternalhit|monitor|slurp/i.test(ua)||req.cf?.botManagement?.verifiedBot||req.headers.get('Sec-GPC')==='1'||req.headers.get('DNT')==='1')return reply(null,204)
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply('',400)
 const b=await req.json().catch(()=>null)
 if(!b||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(b.sid)||typeof b.sid!=='string'||!Array.isArray(b.clicks)||!Array.isArray(b.sections))return reply('',400)
 const browser=/Edg/.test(ua)?'Edge':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Other'
 const device=/iPad|Tablet/.test(ua)?'Tablet':/Mobile|Android/.test(ua)?'Mobile':'Desktop'
 const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Mac/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Other'
 const code=req.cf?.country||req.headers.get('cf-ipcountry')
 const country=/^[A-Z]{2}$/.test(code||'')?code:'Unknown'
 const src=['linkedin.com','lnkd.in','github.com','google.com','google.ca','bing.com','tryhackme.com','Other'].includes(b.source)?b.source:'Direct / unknown'
 const items=(arr,list)=>JSON.stringify([...new Set(arr.filter(x=>list.includes(x)))].slice(0,24))
 const sections=items(b.sections,['top','about','explore','projects','experience','credentials','professional-development','medical-credentials','volunteering','bsides-ottawa','contact'])
 const clicks=items(b.clicks,allowed)
 const seconds=Math.min(1800,Math.max(0,parseInt(b.seconds,10)||0))
 const now=Date.now(),q=env.DB.prepare.bind(env.DB)
 const [ins]=await env.DB.batch([
 q('INSERT OR IGNORE INTO visits(sid,started,source,country,device,browser,os,is_returning,seconds,sections,clicks) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM visits WHERE started>?)<120').bind(b.sid,now,src,country,device,browser,os,b.is_returning===true?1:0,seconds,sections,clicks,now-60000),
 q('UPDATE visits SET seconds=?,sections=?,clicks=? WHERE sid=? AND seconds<=? AND started>? AND length(clicks)<=length(?)').bind(seconds,sections,clicks,b.sid,seconds,now-1800000,clicks),
 q('DELETE FROM visits WHERE started<?').bind(now-30*day)])
 if(ins.meta.changes)ctx.waitUntil(notify(env,b.sid,[time(now)+' Ottawa time',country,device,os,browser,src].join(' · ')))
 return reply(null,204)
}
export default {async fetch(req,env,ctx){
 const url=new URL(req.url),p=url.pathname
 if(!['/insights','/api/visit'].includes(p))return env.ASSETS?env.ASSETS.fetch(req):new Response('Not found',{status:404})
 if(req.method==='POST'&&(![base,'https://www.portfolio.example','https://preview.example',url.origin].includes(req.headers.get('origin'))||Number(req.headers.get('content-length')||0)>8192))return p==='/insights'?reply('<title>Visit alerts</title><p>We could not verify this form submission. No settings changed. <a href="/insights">Reopen Portfolio insights</a> and try again.</p>',403,true):reply('',403)
 if(p==='/api/visit')return req.method==='POST'?record(req,env,ctx):reply('',405)
 const uid=req.headers.get('oai-authenticated-user-id')
 if(!uid)return reply('<title>Portfolio analytics</title><p>Private dashboard. <a target="_top" href="/signin-with-chatgpt?return_to=%2Finsights">Sign in with ChatGPT</a></p>',401,true)
 if(!env.DASHBOARD_OWNER||req.headers.get('oai-authenticated-user-email')?.toLowerCase()!==env.DASHBOARD_OWNER)return reply('Owner access only.',403)
 const q=env.DB.prepare.bind(env.DB)
 if(req.method==='POST'){
  const f=await req.formData()
  if(f.get('action')==='disconnect')await q('DELETE FROM mail_config WHERE id=1').run()
  else {
   const key=String(f.get('key')||'').trim()
   let ok=false
   if(/^re_[a-zA-Z0-9_-]{10,150}$/.test(key))try{ok=await mail(env,key,'Portfolio alerts · Test','Visit alerts are connected.')}catch{}
   if(!ok)return reply('Test email failed. Check the sending key and make sure the Resend account uses the notification email. Go back to retry.',400)
   await q('INSERT OR REPLACE INTO mail_config(id,sealed) VALUES(1,?)').bind(await protect(env,key,true)).run()
  }
  return new Response(null,{status:303,headers:{Location:'/insights','Cache-Control':'no-store'}})
 }
 await q('DELETE FROM visits WHERE started<?').bind(Date.now()-30*day).run()
 const days=url.searchParams.get('days')==='30'?30:7
 const {results}=await q('SELECT started,source,country,device,browser,os,is_returning,seconds,sections,clicks,alert FROM visits WHERE started>=? ORDER BY started DESC LIMIT 5000').bind(Date.now()-days*day).all()
 return reply(page(results,days,env.REPORT_OWNER,!!await q('SELECT id FROM mail_config WHERE id=1').first()),200,true)
}}

const allowed=['CompTIA Security Analytics Professional (CSAP)','GitHub','Projects']
function page(rows,days,recipient,on){
 const count=rows.length, list=k=>rows.flatMap(r=>JSON.parse(r[k]))
 function rank(name,a){
  const counts=new Map()
  for(const x of a)counts.set(x,(counts.get(x)||0)+1)
  return '<article><h2>'+name+'</h2>'+([...counts].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([x,n])=>'<p>'+esc(x)+' <b>'+n+'</b></p><meter min="0" max="'+count+'" value="'+n+'"></meter>').join('')||'No activity yet')+'</article>'
 }
 const summary=[['Visits',count],['Returning sessions',rows.filter(r=>r.is_returning).length],['Avg. active time',count?Math.round(rows.reduce((a,r)=>a+r.seconds,0)/count)+'s':'—'],['Visits with clicks',rows.filter(r=>r.clicks!=='[]').length]]
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Portfolio insights · Ayobami Odulaja</title>
<style>*{box-sizing:border-box}body{margin:auto;padding:4vw;max-width:1180px;font:16px/1.5 system-ui;color:#153451;background:linear-gradient(120deg,#e6f5f9,#f7f8fc)}a,b{color:#066676}header,p{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font:clamp(36px,5vw,66px) Georgia;margin:30px 0 0}h2{font-size:19px;margin:0 0 12px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:14px;margin:20px 0}article,details{background:#ffffffcf;border:1px solid white;border-radius:22px;padding:22px;box-shadow:0 8px 32px #11456709;overflow-wrap:anywhere}strong{display:block;font-size:34px}meter{width:100%;height:10px}p{margin:12px 0 0}summary,button{cursor:pointer}input,button{font:inherit;padding:10px;border:1px solid #276276;border-radius:14px;max-width:100%;margin:8px 0}button{background:#145968;color:white}small{font-size:14px;color:#456173}details{margin:18px 0}li{padding:14px 0;border-top:1px solid #dbe6ed}ul{padding:0;list-style:none}details p{display:block}</style>
<header><a href="/">Ayobami Odulaja</a><a href="/signout-with-chatgpt?return_to=%2F">Sign out</a></header>
<h1>Portfolio insights</h1>
<p>Last ${days} days · Ottawa time <span><a href="/insights">7 days</a> &nbsp; <a href="/insights?days=30">30 days</a></span></p>
<section>${summary.map(([x,y])=>'<article>'+x+'<strong>'+y+'</strong></article>').join('')}</section>
<small>Opted-in sessions only · Common bots filtered · Each section or link counts once per session. A returning session means this browser previously opted in. ${count===5000?'Showing the latest 5,000 sessions.':''}</small>
<section>${rank('Traffic sources',rows.map(r=>r.source))+rank('Sections viewed',list('sections'))+rank('Links opened',list('clicks'))+rank('Countries',rows.map(r=>r.country))}</section>
<details ${on?'':'open'}><summary>Visit alerts · ${on?'Connected':'Set up email'}</summary><p>At most one alert per minute and 40 per rolling day. Alerts include time, country, device, browser and referral category.</p>
<form action="/insights" method="post">${on?'<button name="action" value="disconnect">Disconnect email alerts</button>':'<p>Use a <a href="https://resend.com/api-keys" target="_blank" rel="noreferrer">Resend sending key</a> from an account registered with '+esc(recipient)+'. The key is encrypted before storage. Connecting sends a test email to '+esc(recipient)+'.</p><label>Sending key <input type="password" name="key" required autocomplete="off" placeholder="re_…"></label> <button>Send test and enable</button>'}</form></details>
<article><h2>Recent visits</h2><ul>${rows.slice(0,50).map(r=>'<li><b>'+esc(time(r.started))+'</b> · '+esc([r.country,r.device,r.os,r.browser,r.source,r.seconds+'s'].join(' · '))+'<br><small>'+esc([...JSON.parse(r.sections),...JSON.parse(r.clicks)].join(' / ')||'No interactions yet')+' · Alert '+(r.alert==='off'?'not sent':esc(r.alert))+'</small></li>').join('')||'No opted-in visits yet.'}</ul></article></html>`
}
