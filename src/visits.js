(()=>{
 const get=id=>document.getElementById(id), box=get('visit-choice'), pref='ao-analytics', prior='ao-return', state='ao-session';
 let enabled=false,s,active=0,mark=performance.now(),last=mark,visible=new Set(),timer;
 const blocked= navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 function show(){box.hidden=false;get('yes-visits').disabled=blocked;if(blocked)get('yes-visits').textContent='Privacy signal on'}
 get('privacy-settings').onclick=show;
 get('privacy-more').onclick=e=>{const info=get('privacy-info');info.hidden=!info.hidden;e.target.setAttribute('aria-expanded',String(!info.hidden))};
 function source(){
   let host='';try{host=new URL(document.referrer).hostname}catch{}
   if(!host||host===location.hostname)return 'Direct / unknown';
   for(const h of ['linkedin.com','lnkd.in','github.com','google.com','google.ca','bing.com','tryhackme.com'])if(host===h||host.endsWith('.'+h))return h;
   return 'Other';
 }
 function fresh(){
   s={sid:crypto.randomUUID(),source:source(),is_returning:!!localStorage.getItem(prior),sections:[],clicks:[],start:Date.now()};
   active=0;localStorage.setItem(prior,'1')
 }
 function send(){
   if(!enabled||localStorage.getItem(pref)!=='yes')return;
   if(Date.now()-s.start>1800000)fresh();
   for(const id of visible)if(!s.sections.includes(id))s.sections.push(id);
   s.seconds=Math.floor(active/1000);
   sessionStorage.setItem(state,JSON.stringify(s));
   fetch('/api/visit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(s),keepalive:true,credentials:'omit'}).catch(()=>{});
 }
 function tick(){
   const t=performance.now();
   if(!document.hidden&&t-last<60000)active+=Math.min(t-mark,20000);
   mark=t
 }
 const observer=new IntersectionObserver(entries=>{for(const e of entries)e.isIntersecting?visible.add(e.target.id):visible.delete(e.target.id)},{rootMargin:'-15% 0px -15% 0px'});
 function start(){
   if(enabled||blocked||navigator.webdriver)return;
   enabled=true;mark=last=performance.now();
   try{s=JSON.parse(sessionStorage.getItem(state))}catch{}
   if(!s||Date.now()-s.start>1800000)fresh();else active=s.seconds*1000;
   document.querySelectorAll('section[id]').forEach(el=>observer.observe(el));
   setTimeout(()=>{if(!document.hidden)send()},1800);
   timer=setInterval(()=>{if(!document.hidden&&performance.now()-last<60000){tick();send()}},15000)
 }
 for(const e of ['pointerdown','scroll','keydown'])addEventListener(e,()=>{if(enabled)last=performance.now()},{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!enabled)return;if(document.hidden)send();else mark=last=performance.now()});
 document.addEventListener('click',e=>{
   if(!enabled)return;
   let a=e.target.closest('a');if(!a)return;
   const el=a.closest('.project-card,.cert,.medical-card,#professional-development li,.education>div,.community a');
   if(!el)return;
   const title=(el.querySelector('h3,strong')||a).textContent.replace(/↗/g,'').trim().slice(0,95);
   if(!s.clicks.includes(title)&&s.clicks.length<24)s.clicks.push(title);tick();send()
 },true);
 get('yes-visits').onclick=()=>{box.hidden=true;localStorage.setItem(pref,'yes');start()};
 get('no-visits').onclick=()=>{enabled=false;clearInterval(timer);observer.disconnect();visible.clear();box.hidden=true;localStorage.setItem(pref,'no');localStorage.removeItem(prior);sessionStorage.removeItem(state)};
 try{const value=localStorage.getItem(pref);if(!blocked&&!value)show();else if(value==='yes')start()}catch{}
})();
