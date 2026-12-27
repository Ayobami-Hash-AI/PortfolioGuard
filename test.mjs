import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import worker from './src/worker.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('schema.sql','utf8'))
const env={ALERT_WRAP_KEY:btoa('x'.repeat(32)),REPORT_OWNER:'alerts@example.com',DASHBOARD_OWNER:'owner@example.com',DB:{prepare(sql){let q=db.prepare(sql),params=[];return {bind(...values){params=values;return this},first(){return q.get(...params)},run(){return {meta:q.run(...params)}},all(){return {results:q.all(...params)}}}},batch(queries){return queries.map(q=>q.run())}}}
const pending=[],ctx={waitUntil(p){pending.push(p)}}
const owner={'oai-authenticated-user-email':env.DASHBOARD_OWNER,'oai-authenticated-user-id':'owner'},origin='https://portfolio.example'
const run=(p,headers={},body)=>worker.fetch(new Request(origin+p,{headers,method:body?'POST':'GET',body}),env,ctx)
assert.equal((await run('/insights')).status,401)
assert.equal((await run('/insights',{...owner,'oai-authenticated-user-email':env.REPORT_OWNER})).status,403)
const dashboard=await run('/insights',owner)
assert.equal(dashboard.status,200)
assert.equal(dashboard.headers.get('Referrer-Policy'),'same-origin')
let emails=0;globalThis.fetch=async(u,args)=>{assert.equal(u,'https://api.resend.com/emails');assert.equal(args.headers.Authorization,'Bearer re_mock_value_only');assert.deepEqual(JSON.parse(args.body).to,[env.REPORT_OWNER]);emails++;return new Response('ok')}
for(const bad of ['null','https://another.example','']){
 const result=await run('/insights',{...owner,origin:bad},new URLSearchParams({key:'re_mock_value_only'}))
 assert.equal(result.status,403)
 assert.match(await result.text(),/Reopen Portfolio insights/)
}
assert.equal(emails,0)
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM mail_config').get().n,0)
assert.equal((await run('/insights',{...owner,origin},new URLSearchParams({key:'re_mock_value_only'}))).status,303)
const input={sid:crypto.randomUUID(),sections:['credentials','fake'],clicks:['CompTIA Security Analytics Professional (CSAP)','bad title'],seconds:5}
const visit=(b,h)=>run('/api/visit',{origin,'content-type':'application/json','user-agent':'Chrome',...h},JSON.stringify(b))
assert.equal((await visit(input,{origin:'https://example.org'})).status,403)
await visit(input,{'user-agent':'Googlebot'})
assert.equal(db.prepare('SELECT count(*) n FROM visits').get().n,0)
await visit(input);await Promise.all(pending);await visit({...input,seconds:20});await visit({...input,sid:crypto.randomUUID()});await Promise.all(pending)
assert.equal(emails,2);assert.equal(db.prepare('SELECT count(*) n FROM visits').get().n,2)
let html=await (await run('/insights',owner)).text()
assert(html.includes('CSAP')&&html.includes('20s')&&!html.includes('bad title')&&!html.includes('re_mock_value_only'))
console.log('Owner checks, event filtering, duplicate handling, mock mail, throttling and dashboard passed')

for (const header of ['Sec-GPC','DNT']) {
  await visit({...input, sid: crypto.randomUUID()}, {[header]:'1'})
}
assert.equal(db.prepare('SELECT count(*) n FROM visits').get().n, 2)
assert(!db.prepare('SELECT sealed FROM mail_config').get().sealed.includes('re_mock_value_only'))
assert.equal(db.prepare("SELECT count(*) n FROM visits WHERE alert='accepted'").get().n, 1)
assert.equal((await visit({...input,sid:'invalid'})).status,400)
if (process.argv.includes('--preview')) {
  const {writeFileSync} = await import('node:fs')
  const sample = html.replace(/<form[\s\S]*?<\/form>/g,'')
    .replace(/<a [^>]*>/g,'<span>').replaceAll('</a>','</span>')
    .replace('Portfolio insights</h1>', 'Portfolio insights</h1><p>Offline preview · Synthetic sessions only</p>')
  writeFileSync('docs/dashboard.html',sample)
}
