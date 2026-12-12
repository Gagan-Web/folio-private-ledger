'use strict'
const $=s=>document.querySelector(s),app=$('#app'),modal=$('#modal')
let vault='folio.v1'
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const money=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0,maximumFractionDigits:2}).format(n)
const day=(offset=0)=>new Date(Date.now()+19800000+offset*86400000).toISOString().slice(0,10)
const pretty=d=>d?new Date(d+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}):'—'
const round=n=>Math.round(n*100)/100
let items=[],key,salt,version,demo=false,page=0,filter='',query='',timer,notice,feed=null,busy=false
const paths=['M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','M3 19V5M3 19h18M6 14l5-6 4 3 6-7M16 4h5v5','M3 21h18M5 21V7l10-4v18M15 10h4v11M9 10h2M9 14h2','M3 8h17l-4-4M21 16H4l4 4','M3 6h18v13H3zM3 10h18M7 15h3','M12 3l3 6 6 1-4.5 4.5L18 21l-6-3-6 3 1.5-6.5L3 10l6-1z','M4 4h16v16H4zM8 8h8M8 12h8M8 16h5','M5 11h14v10H5zM8 11V7a4 4 0 018 0v4M12 15v2','M12 5v14M5 12h14','M5 12h14m-6-6 6 6-6 6','M3 12Q12 -2 21 12Q12 26 3 12M15 12a3 3 0 11-6 0 3 3 0 016 0']
const icon=i=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[i]}"/></svg>`
const brand='<strong class="brand"><i></i>Folio</strong>'
const pages=['Overview','Investments','IPO tracker','Loans & dues','Payments','Watchlist','All activity','Vault & backup','Savings']
const groups=[[],['Buy','Sell','Investment','Withdrawal'],['IPO'],['Lent','Borrowed'],['Expense','Income'],['Watch']]
const savingsPage = 8
groups[savingsPage] = ['Savings']
const pageForType = new Map()
groups.forEach((group,pageIndex) => {
  for (const type of group) pageForType.set(type,pageIndex)
})
const types = Array.from(pageForType.keys())
const btn=(s,a,c='')=>`<button type="button" class="${c}" aria-label="${a==="lock"?(s==="Exit demo"?s:"Lock vault"):a==="show"?"Show or hide password":a==="close"?"Close":esc(s.replace(/<[^>]*>/g,""))}" data-a="${esc(a)}">${s}</button>`
function toast(msg){$('#toast').textContent=msg;clearTimeout(notice);notice=setTimeout(()=>$('#toast').textContent='',3600)}
function reset(){stopCloud();vault='folio.v1';clearTimeout(timer);items=[];key=salt=version=null;demo=false;page=0;query=filter='';modal.close();modal.innerHTML='';login()}
function idle(){if(key){clearTimeout(timer);timer=setTimeout(reset,600000)}}
for(let e of ['keydown','pointerdown','wheel'])document.addEventListener(e,idle)
window.addEventListener('storage',event=>{
 if(demo || (event.key && event.key!==vault))return
 if(cloudSession && event.newValue)refreshCloud(false)
 else reset()
})
modal.addEventListener('cancel',event=>{if(busy)event.preventDefault()})
window.addEventListener('pagehide',reset)
const enc=new TextEncoder()
async function derive(password,s){
 const base=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(s),iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(data,k,s){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,enc.encode(JSON.stringify(data)))
 return JSON.stringify({v:1,salt:s,iv:[...iv],data:[...new Uint8Array(bytes)]})
}
async function unseal(raw,password){
 const obj=JSON.parse(raw),k=await derive(password,obj.salt)
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(obj.iv)},k,new Uint8Array(obj.data))
 const rows=JSON.parse(new TextDecoder().decode(bytes))
 if(obj.v!==1||!Array.isArray(rows)||rows.some(r=>!types.includes(r.type)||!/^[-a-f0-9]+$/.test(r.id)))throw Error()
 return [k,obj.salt,rows]
}
const linkedVault = 'folio.cloud.id.v1'
let cloudSession = null
let cloudPoll = null
let reading = false
function stopCloud() {
  clearInterval(cloudPoll)
  cloudSession = null
}
async function cloudProof(id, password) {
  const source = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bytes = await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode('Folio/cloud/v1/'+id),iterations:600000,hash:'SHA-256'},source,256)
  return Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('')
}
async function cloudRequest(session, action, raw) {
  const response = await fetch('/api/vault', {
    method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({id:session.id,proof:session.proof,revision:session.revision,action,raw}),
    signal:AbortSignal.timeout(20000)
  })
  if (!response.ok) {
    const messages = {403:'Check your Folio ID and vault password.',404:'Cloud vault is empty. Enable sync on your original device first.',409:'Another device updated this vault. Close the form, refresh from cloud, then reapply your edit.',413:'Vault exceeds the cloud size limit.'}
    if(session.id.startsWith('user:')){
      if(action==='register' && response.status===409)throw Error('Username already in use. Choose another or sign in.')
      if([403,404].includes(response.status))throw Error('Check your username and password.')
    }
    throw Object.assign(Error(messages[response.status] || 'Cloud unavailable. Try again when online.'), {status:response.status})
  }
  const value = await response.json()
  if (!value.revision) throw Error('Missing cloud version. Refresh before editing.')
  return value
}
function startCloud(session) {
  stopCloud()
  cloudSession = session
  cloudPoll = setInterval(()=>{if(!document.hidden)refreshCloud(false)},30000)
}
async function refreshCloud(manual) {
  const session = cloudSession, activeKey = key
  if (!session || !key || busy || reading || modal.open) return
  reading = true
  const atRevision = session.revision
  function stillCurrent() { return session === cloudSession && activeKey === key && atRevision === session.revision && !busy && !modal.open }
  try {
    const result = await cloudRequest(session,'read')
    if (!stillCurrent()) return
    if (result.raw) {
      const sealed = JSON.parse(result.raw)
      const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(sealed.iv)},key,new Uint8Array(sealed.data))
      const fresh = JSON.parse(new TextDecoder().decode(bytes))
      calculate(fresh)
      if (!stillCurrent()) return
      localStorage.setItem(vault,result.raw)
      items=fresh;version=result.raw;session.revision=result.revision;render();toast('Updated from cloud')
    } else if (manual) toast('Up to date')
  } catch(error) {if(manual)toast(error.message)}
  finally {reading=false}
}
window.addEventListener('focus',()=>refreshCloud(false))
function cloudPanel() {
  if(demo) return ''
  const migration=btn('Use a username for this ledger','account-import','wide')
  if(cloudSession) return '<article><h3>Cloud sync is on</h3><p>Edits save to your personal vault. Other open devices refresh within 30 seconds.</p><small>'+(cloudSession.id.startsWith('user:')?'Username':'Your Folio ID')+'</small><code style="overflow-wrap:anywhere">'+esc(cloudSession.id.replace(/^user:/,''))+'</code>'+btn('Refresh from cloud','cloud-refresh','wide')+(cloudSession.id.startsWith('user:')?'':migration)+'</article>'
  return '<article><h3>Use Folio on another device</h3><p>Upload this vault once. Then use your Folio ID and current vault password on your phone or a new laptop.</p>'+btn('Enable cloud sync','cloud-enable','primary')+migration+'</article>'
}
function cloudForm(enable) {
  const bound=localStorage.getItem(linkedVault)
  const original=key
  modal.innerHTML='<form id="cloudForm"><header><h3>'+(enable?'Enable cloud sync':'Open cloud vault')+'</h3>'+btn('×','close')+'</header><label>Folio ID<input name="id" required autocomplete="username" autocapitalize="none" spellcheck="false" value="'+esc(bound||'')+'"></label><label>Vault password<input name="password" required type="password" autocomplete="current-password" minlength="12"></label><p>'+(enable?'Your existing records will be encrypted with your current password and saved to your private cloud vault.':'Sign in with the ID and password from your original device.')+'</p><output role="alert"></output><button class="primary wide">'+(enable?'Enable and sync':'Open vault')+'</button></form>'
  if(!modal.open)modal.showModal()
  const form=$('#cloudForm')
  form.onsubmit=async event=>{
    event.preventDefault()
    if(busy)return
    busy=true
    const output=form.querySelector('output')
    try {
      const id=form.elements.id.value.trim().toLowerCase().replace(/[-\s]/g,'')
      const password=form.elements.password.value
      if(!/^[a-f0-9]{32}$/.test(id)) throw Error('Enter your full 32-character Folio ID.')
      const session={id,proof:await cloudProof(id,password)}
      const local=localStorage.getItem(vault)
      if(enable) {
        if(!original || original!==key || local!==version)throw Error('Unlock your vault and try again.')
        try {await unseal(local,password)} catch {throw Error('Enter the password for this local vault.')}
      }
      const result=await cloudRequest(session,enable?'create':'read',enable?local:undefined)
      const raw=enable?local:result.raw
      const [newKey,newSalt,rows]=await unseal(raw,password)
      calculate(rows)
      if(!form.isConnected || !modal.open || localStorage.getItem(vault)!==local || (enable && original!==key))return
      if(!enable && local && !bound && local!==raw && !confirm('Opening this vault replaces the local copy on this browser. Cancel to unlock and back up your local records first.'))return
      localStorage.setItem(vault,raw)
      localStorage.setItem(linkedVault,id)
      session.revision=result.revision
      key=newKey;salt=newSalt;items=rows;version=raw;startCloud(session);idle();modal.close();modal.innerHTML='';render();toast('Cloud vault connected')
    }catch(error){output.textContent=error.message||'Could not open cloud vault.'}
    finally{busy=false}
  }
}

function mergeEntryChanges(base, edited, latest) {
  const byId = rows => new Map(rows.map(row => [row.id,row]))
  const before = byId(base), after = byId(edited), merged = byId(latest)
  const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b)
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const old = before.get(id), proposed = after.get(id), remote = merged.get(id)
    if (equal(old,proposed) || equal(remote,proposed)) continue
    if (!equal(old,remote)) throw Error('This specific entry also changed elsewhere. Copy your pending edits, then reopen the latest entry before saving.')
    if (proposed) merged.set(id,proposed)
    else merged.delete(id)
  }
  const rows = [...merged.values()]
  calculate(rows)
  return rows
}

async function writeCloudChanges(session, activeKey, base, edited, initialRaw) {
  let rows = edited, raw = initialRaw, revision = session.revision
  for (let attempt = 0; attempt < 4; attempt++) {
    if (cloudSession !== session || key !== activeKey) throw Error('Vault locked.')
    try {
      const saved = await cloudRequest({...session,revision},'write',raw)
      return {rows,raw,revision:saved.revision}
    } catch (error) {
      if (error.status !== 409) throw error
      const latest = await cloudRequest({...session,revision:null},'read')
      const sealed = JSON.parse(latest.raw)
      const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(sealed.iv)},activeKey,new Uint8Array(sealed.data))
      const remote = JSON.parse(new TextDecoder().decode(bytes))
      rows = mergeEntryChanges(base,edited,remote)
      revision = latest.revision
      if (JSON.stringify(rows) === JSON.stringify(remote)) return {rows,raw:latest.raw,revision}
      raw = await seal(rows,activeKey,sealed.salt)
    }
  }
  throw Error('Cloud is busy. Your form is still open. Tap Save entry again.')
}
function showEntrySaved() {
  const explanation = demo ? 'Demo entry hai. Ye temporary rahegi.' :
    cloudSession ? 'Cloud mein save ho gayi hai.' : 'Is device par save ho gayi hai.'
  const popup = document.createElement('dialog')
  popup.className = 'saved-popup'
  const title = demo ? 'Demo entry added' : 'Entry saved'
  popup.setAttribute('aria-label', title)
  popup.innerHTML = '<div class="saved-check" aria-hidden="true">✓</div><h3>'+title+'</h3><p></p><button class="primary wide" autofocus>OK</button>'
  popup.querySelector('p').textContent = explanation
  document.body.append(popup)
  const dismiss = () => popup.close()
  const timeout = setTimeout(dismiss, 4000)
  popup.querySelector('button').onclick = dismiss
  popup.addEventListener('close', () => {clearTimeout(timeout);popup.remove()}, {once:true})
  popup.showModal()
}
async function save(rows, deleted=false){
 if(busy)return
 busy=true
 const form=modal.querySelector('#entry')
 const controls=form ? [...form.elements].filter(control=>control.matches('input,select,button') && !control.disabled) : []
 const submit=form?.querySelector('[type=submit]')
 const output=modal.querySelector('output')
 for(const control of controls)control.disabled=true
 if(submit)submit.textContent='Saving…'
 if(output)output.textContent=''
 let cacheWarning=false
 try{
   calculate(rows)
   if(!demo){
     const k=key, session=cloudSession
     let raw=await seal(rows,k,salt)
     if(!k || key!==k || cloudSession!==session)throw Error('Vault locked. Sign in again.')
     if(session){
       const result=await writeCloudChanges(session,k,items,rows,raw)
       if(session!==cloudSession || key!==k)return
       session.revision=result.revision
       rows=result.rows
       raw=result.raw
       // A confirmed cloud write remains successful if this device cannot cache it.
       try{localStorage.setItem(vault,raw)}catch{cacheWarning=true}
     }else{
       if(version!==localStorage.getItem(vault))throw Error('The local vault changed. Reopen it before editing.')
       localStorage.setItem(vault,raw)
     }
     version=raw
   }
   items=rows;modal.close();modal.innerHTML='';filter=query='';render()
   if(deleted)toast('Entry deleted')
   else showEntrySaved()
   if(cacheWarning)toast('Saved to cloud. This device could not keep an offline copy.')
 }catch(error){
   const message=error.name==='QuotaExceededError' ? 'Device storage is full. Free up space and retry.' :
     error instanceof TypeError || ['TimeoutError','AbortError'].includes(error.name) ?
       'Save could not be confirmed. Check your connection and retry with this form.' : error.message
   if(modal.open && output)output.textContent=message
   toast(message)
 }finally{
   for(const control of controls)control.disabled=false
   if(submit)submit.textContent='Save entry'
   busy=false
 }
}
function login(restore=false,legacy=false){
 const existing=!!localStorage.getItem(vault),create=!existing&&!restore
 app.innerHTML=`<div class="login"><section>${brand}<div class="hero"><small>PERSONAL FINANCE</small><h1>Your money,<br><em>in one place.</em></h1><p>From your first IPO to the last rupee repaid.</p><div class="art"><div><b>₹</b><span>FOLIO &nbsp; / &nbsp; PRIVATE</span><i></i></div></div></div><footer>Investments &nbsp; / &nbsp; IPOs &nbsp; / &nbsp; Everyday money</footer></section><main><form id="login"><div class="badge">${icon(7)}</div><h2>${restore?'Restore backup':create?'Create your vault':'Welcome back'}</h2><p>${restore?'Use the password from your backup. Restoring replaces this browser’s vault.':create?'Choose a password to protect your records on this browser.':'Sign in to your private finance dashboard.'}</p>
 ${restore?'<label>Encrypted backup<input required type="file" name="file" accept=".json"></label>':''}
 <label>Password<div class="pass"><input required name="pw" type="password" minlength="12" autocomplete="${create?'new':'current'}-password" placeholder="At least 12 characters">${btn(icon(10),'show','eye')}</div></label>
 ${create?'<label>Confirm password<input required name="confirm" type="password" autocomplete="new-password" placeholder="Repeat password"></label>':''}
 <output></output><button class="primary wide">${restore?'Restore':create?'Create vault':'Sign in'} ${icon(9)}</button>
 ${restore?btn('Back','login','wide'):btn('Explore demo','demo','wide')}
 ${restore?'':btn('Open cloud vault','cloud-open','wide')}<p class="hint">Already use Folio on another device? Open your cloud vault with your Folio ID and password. Keep both somewhere safe.</p>
 ${restore?'':btn('Restore from backup','restore','link')} ${btn('Username sign-in','login','link')}</form></main></div>`
 if(!restore && !legacy){accountForm('signin');return}
 $('#login').onsubmit=async e=>{
 e.preventDefault();if(busy)return
 const f=e.target,d=new FormData(f),pw=d.get('pw'),old=localStorage.getItem(vault)
 if(!restore&&localStorage.getItem(linkedVault)){cloudForm(false);$('#cloudForm').elements.password.value=pw;$('#cloudForm').requestSubmit();return}
 if(create&&pw!==d.get('confirm'))return $('output').textContent='Passwords do not match.'
 if(restore&&old&&!confirm('Replace this vault with your backup? Existing entries will be lost.'))return
 busy=true
 try{
 let raw=old,k,s,rows=[]
 if(create){if(old)throw Error();s=[...crypto.getRandomValues(new Uint8Array(16))];k=await derive(pw,s);raw=await seal(rows,k,s)}
 else{if(restore)raw=await d.get('file').text();[k,s,rows]=await unseal(raw,pw)}
 if(!f.isConnected||localStorage.getItem(vault)!==old)throw Error()
 if(restore)localStorage.removeItem(linkedVault);if(create||restore)localStorage.setItem(vault,raw)
 key=k;salt=s;items=rows;version=raw;idle();render()
 }catch{if(f.isConnected)f.querySelector('output').textContent='Could not open vault. Check password, backup and storage access.'}finally{busy=false}
 }
}
function accountForm(mode) {
  const importing = mode === 'import'
  const creating = mode !== 'signin'
  const previousKey = key
  const previousVersion = version
  const host = importing ? modal : $('#login')
  host.innerHTML = (importing ? '<form id="importAccount">' : '') +
    '<div class="badge">'+icon(7)+'</div><h2>'+ (importing ? 'Move to a username' : creating ? 'Create an account' : 'Sign in to Folio')+'</h2>' +
    '<p>'+ (importing ? 'Create a username and password for a cloud copy of the open ledger. Use this username on all devices from now on.' : creating ? 'Start a private ledger and use it on any device.' : 'Open your private finance ledger.') +'</p>'+
    '<label>Username<input required name="username" autocomplete="username" autocapitalize="none" spellcheck="false" minlength="3" maxlength="32" pattern="[a-zA-Z0-9_]{3,32}" title="Use 3–32 letters, numbers or underscores"></label>'+
    '<label>Password<input required name="password" type="password" minlength="12" autocomplete="'+(creating?'new-password':'current-password')+'"></label>'+
    (creating ? '<label>Confirm password<input required name="repeat" type="password" autocomplete="new-password"></label><small>Use at least 12 characters. Save your password for future devices.</small>' : '')+
    '<output role="alert"></output><button class="primary wide">'+(creating?'Create account':'Sign in')+'</button>'+
    (importing ? btn('Cancel','close','wide')+'</form>' :
      (creating ? btn('Already have an account? Sign in','login','wide') : btn('Create account','account-create','wide'))+
      btn('Existing vault / Folio ID','legacy-login','link')+btn('Explore demo','demo','link'))
  if(importing && !modal.open)modal.showModal()
  const form=importing?$('#importAccount'):host
  form.onsubmit=async event=>{
    event.preventDefault()
    if(busy)return
    const username=form.elements.username.value.trim().toLowerCase()
    const password=form.elements.password.value
    const output=form.querySelector('output')
    if(creating && password!==form.elements.repeat.value){output.textContent='Passwords do not match.';return}
    busy=true
    try {
      const id='user:'+username
      const session={id,proof:await cloudProof(id,password)}
      let raw
      if(creating){
        if(importing && (!previousKey || previousKey!==key || previousVersion!==version))throw Error('Reopen your vault and try again.')
        const newSalt=Array.from(crypto.getRandomValues(new Uint8Array(16)))
        const newKey=await derive(password,newSalt)
        raw=await seal(importing?items:[],newKey,newSalt)
      }
      const result=await cloudRequest(session,creating?'register':'read',raw)
      if(!creating)raw=result.raw
      const [newKey,newSalt,rows]=await unseal(raw,password)
      calculate(rows)
      if(!form.isConnected || (importing && (!modal.open || previousKey!==key)))return
      const storageKey='folio.account.'+username
      localStorage.setItem(storageKey,raw)
      vault=storageKey;key=newKey;salt=newSalt;items=rows;version=raw
      session.revision=result.revision;startCloud(session)
      page=0;filter=query='';demo=false;idle();modal.close();modal.innerHTML='';render()
    }catch(error){output.textContent=error.message||'Could not open account.'}
    finally{busy=false}
  }
}

function sample(){
 demo=true
 items=[['Buy','TATA MOTORS',50,680],['Buy','INFY',20,1530],['Investment','Index fund',18000],['Lent','Aarav',12000,12],['Borrowed','Neha',3500,0],['IPO','Orchid Solar',14600],['IPO','Cedar Tech',0],['Expense','Weekend dinner',850],['Watch','RELIANCE',1400],['Income','Freelance work',8500],['Sell','INFY',5,1620]].map(([type,name,n,p],i)=>({type,name,id:crypto.randomUUID(),date:day(i-11),amount:n,qty:n,price:p||0,rate:p||0,period:'Yearly',due:day(i===3?2:7),open:day(-2),close:day(2),status:n?'Applied':'Tracking',payments:[],note:''}))
 render()
}
function loan(r){
 let principal=r.amount,interest=0,last=r.date
 function accrue(d){interest+=principal*r.rate*(r.period==='Monthly'?12:1)/100*((Date.parse(d)-Date.parse(last))/86400000)/365;last=d}
 for(const p of [...r.payments].sort((a,b)=>a.date.localeCompare(b.date))){
 if(p.date<r.date||p.date>day())throw Error('Check repayment dates.')
 accrue(p.date);interest=round(interest)
 if(p.amount>round(principal+interest))throw Error('Payment exceeds balance on that date.')
 principal=round(principal-Math.max(0,p.amount-interest));interest=Math.max(0,round(interest-p.amount))
 }
 accrue(day());return {principal,interest:round(interest),balance:round(principal+interest)}
}
function savingsSummary(rows) {
 const accounts = new Map()
 for (const entry of rows) {
   if (entry.type !== 'Savings') continue
   const account = entry.name.trim().replace(/\s+/g,' ').toLowerCase()
   if (!accounts.has(account)) accounts.set(account,[])
   accounts.get(account).push(entry)
 }
 const latest = [], changes = new Map()
 for (const history of accounts.values()) {
   history.sort((a,b)=>a.date.localeCompare(b.date))
   for (let index=1; index<history.length; index++) {
     if (history[index].date === history[index-1].date) throw Error('A balance already exists for this account on this date. Open that entry to edit it.')
     changes.set(history[index].id,round(history[index].amount-history[index-1].amount))
   }
   latest.push(history[history.length-1])
 }
 latest.sort((a,b)=>a.name.localeCompare(b.name))
 return {latest,changes,total:round(latest.reduce((sum,entry)=>sum+entry.amount,0))}
}
function savingsOverview(summary,compact=false) {
 if(!summary.latest.length)return compact ? btn('Record balance','add:Savings','record-balance') : ''
 const accounts = summary.latest.map(entry=>btn(
   '<span><b>'+esc(entry.name)+'</b><small>As of '+pretty(entry.date)+'</small></span><b>'+money(entry.amount)+'</b>',
   'edit:'+entry.id,'row')).join('')
 return '<article class="savings-card">'+head('Savings',compact?savingsPage:0)+
   '<strong class="savings-total">'+money(summary.total)+'</strong><small>Latest recorded balance across '+summary.latest.length+' account'+(summary.latest.length===1?'':'s')+'</small><div class="savings-accounts">' +accounts+'</div>'+
   (compact?btn('+ Record balance','add:Savings','wide'):'')+'</article>'
}
function savingsHistory() {
 const summary=savingsSummary(items)
 const history=items.filter(entry=>entry.type==='Savings' && [entry.name,entry.note].join(' ').toLowerCase().includes(query.toLowerCase()))
   .sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name))
 return history.map(entry=>{
   const change=summary.changes.get(entry.id)
   const changeText=change===undefined?'First record':change===0?'No change':(change>0?'+':'−')+money(Math.abs(change))+' since previous'
   return btn('<span><b>'+esc(entry.name)+'</b><small>'+pretty(entry.date)+(entry.note?' · '+esc(entry.note):'')+'</small></span><span><b>'+money(entry.amount)+'</b><small>'+changeText+'</small></span>','edit:'+entry.id,'row')
 }).join('') || empty('No matching balances.')
}
function calculate(rows){
 const savings=savingsSummary(rows)
 let holdings=new Map(),realized=0,lent=0,owed=0,blocked=0,other=0,income=0,expense=0
 for(let r of [...rows].sort((a,b)=>a.date.localeCompare(b.date))){
 let a=r.amount,n=r.name.toUpperCase()
 if(['Buy','Sell'].includes(r.type)||(r.type==='IPO'&&r.status==='Allotted')){
 let h=holdings.get(n)||{qty:0,cost:0}
 if(r.type==='Sell'){
 if(h.qty<r.qty)throw Error('Sell quantity exceeds shares held on this date. Check symbol and date.')
 let cost=h.cost*r.qty/h.qty;h.cost-=cost;h.qty-=r.qty;realized+=r.qty*r.price-cost
 }else{h.cost+=r.qty*r.price;h.qty+=r.qty}
 holdings.set(n,h)
 }
 if(r.type==='Investment')other+=a
 if(r.type==='Withdrawal')other-=a
 if(r.type==='IPO'&&r.status==='Applied')blocked+=a
 if(r.type==='Lent')lent+=loan(r).balance
 if(r.type==='Borrowed')owed+=loan(r).balance
 if(r.type==='Expense')expense+=a
 if(r.type==='Income')income+=a
 }
 let stocks=[...holdings.values()].reduce((s,h)=>s+h.cost,0)
 return {savings,holdings,realized,lent,owed,blocked,other,stocks,income,expense}
}

function category(r){return pageForType.get(r.type) ?? 3}
const isLoan=r=>category(r)===3
const active=r=>r.open<=day()&&r.close>=day()
function amount(r){return ['Buy','Sell'].includes(r.type)||r.type==='IPO'&&r.status==='Allotted'?r.qty*r.price:isLoan(r)?loan(r).balance:r.amount}
function desc(r){
 if(isLoan(r))return r.type+' · '+r.rate+'% '+r.period+' · '+(amount(r)?'Due '+pretty(r.due):'Settled')
 if(r.type==='IPO')return r.status+' · '+(active(r)?'Open now':r.open>day()?'Upcoming':'Closed')
 if(['Buy','Sell'].includes(r.type))return r.type+' · '+r.qty+' × '+money(r.price)
 return (r.type==='Watch'?'Target':r.type)+(r.note?' · '+r.note:'')
}
function row(r){return btn(`<i class="chip c${category(r)}">${icon(r.type==='Savings'?4:category(r))}</i><span><b>${esc(r.name)}</b><small>${esc(desc(r))}</small></span><span><b>${amount(r)?money(amount(r)):isLoan(r)||r.type==='Savings'?'₹0':'—'}</b><small>${pretty(r.date)}</small></span>`,'edit:'+r.id,'row')}
const empty=s=>'<p class="empty">'+s+'</p>'
const head=(s,p)=>`<header><h3>${s}</h3>${p?btn('View all '+icon(9),'page:'+p,'link'):''}</header>`
const card=(s,n,i,p)=>btn(`<span>${icon(i)}${s}</span><strong>${money(n)}</strong>`,'page:'+p,'metric')
function dashboard(c,sorted){
 const data=[['Stocks',c.stocks,'#7054eb'],['Other investments',Math.max(c.other,0),'#52c8b1'],['IPO blocked',c.blocked,'#ffb461'],['To collect',c.lent,'#c0adff'],['Savings',c.savings.total,'#2184bd']]
 const total=data.reduce((s,a)=>s+a[1],0);let acc=0
 const stops=data.map(([,v,color])=>color+' '+acc+'% '+(acc+=total?v*100/total:0)+'%')
 const due=items.filter(r=>isLoan(r)&&amount(r)||r.type==='IPO'&&r.close>=day()&&r.status==='Tracking').sort((a,b)=>(isLoan(a)?a.due:a.close).localeCompare(isLoan(b)?b.due:b.close))
 return `<div class="metrics">${card('Invested at cost',c.stocks+c.other,1,1)+card('IPO blocked',c.blocked,2,2)+card('To collect',c.lent,3,3)+card('To repay',c.owed,4,3)}</div>
 <div class="grid"><article class="coming-up">${head('Coming up')}<div class="scroll">${due.map(r=>{let d=isLoan(r)?r.due:r.close;return btn(`<span class="date">${d.slice(8)}<small>${pretty(d).split(' ')[1]}</small></span><span><b>${esc(r.name)}</b><small>${d<day()?'Overdue · ':''}${r.type==='IPO'?'IPO closes':r.type==='Lent'?'Collect':'Repay'}</small></span><b>${isLoan(r)?money(amount(r)):icon(9)}</b>`,'edit:'+r.id,'row')}).join('')||empty('Loan dates and IPO deadlines will appear here.')}</div></article>
 ${savingsOverview(c.savings,true)}<article class="allocation-card">${head('Money allocation')}<div class="allocation"><div class="ring" style="background:conic-gradient(${total?stops.join(','):'#eeeef5'})"><div><small>Allocated</small><b>${money(total)}</b></div></div><div class="legend">${data.map(([s,n,color])=>`<div><i style="background:${color}"></i>${s}<b>${money(n)}</b></div>`).join('')}</div></div><small>Investments at cost, blocked IPO funds, receivables and latest savings balances.</small></article>
 <article>${head('Recent activity',6)}${sorted.slice(0,5).map(row).join('')||empty('Start with a purchase, payment or loan.')}</article>
 <article>${head('Watchlist',5)}${items.filter(r=>r.type==='Watch').slice(0,4).map(row).join('')}${btn('+ Add stock','add:Watch','wide')}</article></div>`
}
function panel(c){
 if(page===savingsPage)return savingsOverview(c.savings)
 if(page===1)return `<article>${head('Holdings at cost')}<p>Realised P&L ${money(c.realized)} · Other net contributions ${money(c.other)}</p>${[...c.holdings].filter(([,h])=>h.qty).map(([n,h])=>`<div class="row"><span><b>${esc(n)}</b><small>${h.qty} shares · Avg ${money(h.cost/h.qty)}</small></span><b>${money(h.cost)}</b></div>`).join('')||empty('Add a buy or allotted IPO to see holdings.')}</article>`
 if(page===2)return `<article>${head('Open IPOs · India')}<p>${feed===null?'Refresh to check NSE for current public issues.':feed===false?'NSE feed unavailable. Check the exchange and add issues manually.':feed.some(active)?'NSE public issues • verify issue type and dates before applying.':'No matching rows returned. Check NSE for updates.'}</p>${btn('Refresh NSE','refresh')} <a href="https://www.nseindia.com/market-data/all-upcoming-issues-ipo" target="_blank" rel="noreferrer">Check NSE ↗</a> ${(feed||[]).filter(active).map(r=>btn(esc(r.name)+' · closes '+pretty(r.close)+' · '+esc(r.band)+' +','issue:'+feed.indexOf(r),'wide')).join('')}</article>`
 if(page===3)return '<div class="metrics">'+card('Collect',c.lent,3,3)+card('Repay',c.owed,4,3)+'</div>'
 if(page===4)return '<div class="metrics">'+card('Income',c.income,4,4)+card('Expenses',c.expense,4,4)+'</div>'
 return ''
}
function list(){
 if(page===savingsPage)return savingsHistory()
 let rows=items.flatMap(r=>[r,...(page===6&&isLoan(r)?r.payments.map(p=>({...r,type:r.type==='Lent'?'Received':'Repaid',date:p.date,amount:p.amount,note:p.note})):[])]).reverse().sort((a,b)=>b.date.localeCompare(a.date))
 if(!page)return dashboard(calculate(items),rows)
 return rows.filter(r=>(page===6||category(r)===page)&&(!filter||filter===r.type||filter===r.status||filter==='Open'&&active(r))&&[r.name,r.note,r.type].join(' ').toLowerCase().includes(query.toLowerCase())).map(row).join('')||empty('No matching entries. Use + Add entry to get started.')
}
function render(){
 const c=calculate(items),opts=page===2?['Open','Tracking','Applied','Allotted','Not allotted','Withdrawn']:groups[page]||types
 app.innerHTML=`<div class="shell"><aside>${brand}<nav>${[0,savingsPage,1,2,3,4,5,6,7].map(i=>btn(icon(i===savingsPage?4:i)+pages[i],'page:'+i,i===page?'selected':'')).join('')}</nav><footer><i>₹</i><span>${cloudSession?.id.startsWith('user:')?esc(cloudSession.id.slice(5)):'My finances'}<small>${demo?'Demo':'Private vault'}</small></span>${btn(icon(7),'lock','lock')}</footer></aside><main>
 ${demo?'<div class="banner">Sample data · Changes are temporary '+btn('Exit demo','lock','link')+'</div>':''}
 <header><div><small>${page?'PERSONAL FINANCE':'WELCOME BACK'}</small><h2>${pages[page]}</h2></div><div class="actions">${btn(icon(7),'lock','mobile')}${page!==7?btn(icon(8)+(page===savingsPage?'Record balance':'Add entry'),'add','primary'):''}</div></header>
 ${page===7?cloudPanel()+`<article><h3>Encrypted backups</h3><p>Auto-lock after 10 minutes of inactivity. Download a separate copy and keep your vault password safe.</p>${demo?'Backups are disabled in demo mode.':btn('Download encrypted backup','backup','primary')} ${btn('Lock vault','lock')}</article>`:page===savingsPage && !c.savings.latest.length ? '' : page?panel(c)+`<article><header><h3>${page===2?'My IPOs':page===savingsPage?'Balance history':'Entries'}</h3></header><div class="tools"><input id="search" placeholder="Search name or note" value="${esc(query)}">${opts.length>1?'<select aria-label="Filter" id="filter"><option value="">All</option>'+opts.map(t=>'<option '+(filter===t?'selected':'')+'>'+t+'</option>').join('')+'</select>':''}</div><div id="rows">${list()}</div></article>`:list()}
 </main></div>`
 if($('#search'))$('#search').oninput=e=>{query=e.target.value;$('#rows').innerHTML=list()}
 if($('#filter'))$('#filter').onchange=e=>{filter=e.target.value;$('#rows').innerHTML=list()}
}

function edit(old={},kind=old.type||groups[page]?.[0]||'Buy'){
 const draftId=old.id||crypto.randomUUID()
 const t=kind,l=['Lent','Borrowed'].includes(t),ipo=t==='IPO',trade=['Buy','Sell'].includes(t)
 const field=(k,s,type='text',v=old[k]??'',extra='required')=>`<label>${s}<input name="${k}" type="${type}" value="${esc(v)}" ${extra} ${type==='number'?'step="'+(k==='qty'?'1':'0.01')+'" min="'+(k==='rate'||k==='amount'&&(ipo||t==='Watch'||t==='Savings')?0:k==='qty'?1:0.01)+'" max="9999999999"':type==='date'?'':'maxlength="150"'}></label>`
 const select=(k,s,values,v)=>`<label>${s}<select name="${k}">${values.map(x=>'<option '+(x===v?'selected':'')+'>'+x+'</option>').join('')}</select></label>`
 const date=(k,s,v,past=false)=>field(k,s,'date',old[k]||v,'required '+(past?'max="'+day()+'"':''))
 const shares=field('qty','Shares','number')+field('price','Price per share ₹','number')
 modal.innerHTML=`<form id="entry"><header><h3>${old.id?'Edit entry':'New entry'}</h3>${btn('×','close')}</header>
 ${old.id?'<p>'+t+'</p>':select('type','Entry type',types,t)}
 ${t==='Savings'?field('name','Account name','text',old.name||'','required list="known-accounts" placeholder="e.g. SBI Savings"')+'<datalist id="known-accounts">'+savingsSummary(items).latest.map(entry=>'<option value="'+esc(entry.name)+'"></option>').join('')+'</datalist>':field('name',l?'Person':trade||t==='Watch'?'Stock symbol':ipo?'IPO name / symbol':'Name or category')}
 <div class="pair">${date('date',ipo?'Entry / allotment date':'Date',day(),true)}
 ${trade?shares:field('amount',t==='Savings'?'Balance on this date ₹':l?'Principal ₹':ipo?'Bid amount ₹':t==='Watch'?'Target ₹ (optional)':'Amount ₹','number',old.amount??(ipo?0:''),t==='Watch'?'':'required')}
 ${l?field('rate','Interest %','number',old.rate??0)+select('period','Rate period',['Monthly','Yearly'],old.period||'Yearly')+date('due','Due date',day(30)):''}
 ${ipo?date('open','Opens',day())+date('close','Closes',day(2))+select('status','Application status',['Tracking','Applied','Allotted','Not allotted','Withdrawn'],old.status):''}</div>
 ${ipo?'<div id="shares" class="pair">'+shares+'</div><small>For allotment, use the trading symbol and actual shares received.</small>':''}
 ${field('note','Note / account / payment method','text',old.note,'')}
 ${l?'<small>Simple interest on outstanding principal, actual days / 365. Monthly rate × 12. Payments cover interest first.</small>':''}
 ${l&&old.id?`<p>Due ${money(loan(old).balance)} including ${money(loan(old).interest)} interest</p>${old.payments.map((p,i)=>'<div class="row">'+pretty(p.date)+' · '+money(p.amount)+' '+esc(p.note)+btn('Remove','remove:'+i)+'</div>').join('')}<h4>Record repayment</h4><div class="pair">${field('paid','Amount ₹','number','','')+date('when','Paid on',day(),true)}</div>${field('memo','Repayment note','text','','')}`:''}
 <output role="alert"></output><header>${old.id?btn('Delete','delete','danger'):btn('Cancel','close')}<button type="submit" class="primary">Save entry</button></header></form>`
 if(!modal.open)modal.showModal()
 const f=$('#entry'),el=f.elements
 if(!old.id)el.type.onchange=()=>edit({},el.type.value)
 if(ipo){const toggle=()=>{const hide=el.status.value!=='Allotted';$('#shares').hidden=hide;el.qty.disabled=el.price.disabled=hide};el.status.onchange=toggle;toggle()}
 f.onclick=e=>{
 const a=e.target.closest('button')?.dataset.a||''
 if(a==='delete'&&confirm('Delete this entry and its repayment history?'))save(items.filter(x=>x.id!==old.id),true)
 if(a.startsWith('remove:')&&confirm('Remove repayment?'))edit({...old,payments:old.payments.filter((_,i)=>i!==+a.split(':')[1])})
 }
 f.onsubmit=e=>{
 e.preventDefault()
 const r=Object.fromEntries(new FormData(f));r.type=t;r.id=draftId;r.name=r.name.trim()
 const fail=m=>f.querySelector('output').textContent=m
 if(!r.name)return fail('Enter a name.')
 for(let k of ['amount','price','qty','rate','paid'])if(k in r)r[k]=Number(r[k])
 if(r.qty&&r.qty*r.price>1e12)return fail('Check trade value.')
 if(l){
 if(r.due<r.date)return fail('Due date must follow start date.')
 r.payments=[...(old.payments||[])]
 if(r.paid)r.payments.push({date:r.when,amount:r.paid,note:r.memo})
 delete r.paid;delete r.when;delete r.memo
 }
 if(ipo&&r.open>r.close)return fail('Check IPO dates.')
 if(ipo&&r.status==='Applied'&&!r.amount)return fail('Enter the blocked bid amount.')
 const next=old.id?items.map(x=>x.id===old.id?r:x):[...items,r]
 try{calculate(next)}catch(err){return fail(err.message)}
 save(next)
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-a]');if(!b||busy)return
 const [a,v]=b.dataset.a.split(':')
 switch(a){
 case 'demo':sample();break
 case 'login':login();break
 case 'restore':login(true);break
 case 'show':{let pw=$('[name=pw]');pw.type=pw.type==='text'?'password':'text';break}
 case 'account-create':accountForm('signup');break
 case 'account-import':if(key&&!demo)accountForm('import');break
 case 'legacy-login':login(false,true);break
 case 'cloud-refresh':await refreshCloud(true);break
 case 'cloud-open':cloudForm(false);break
 case 'cloud-enable':if(key&&!demo)cloudForm(true);break
 case 'lock':reset();break
 case 'page':page=+v;query=filter='';render();window.scrollTo(0,0);break
 case 'add':edit({},v);break
 case 'edit':edit(items.find(r=>r.id===v));break
 case 'close':modal.close();modal.innerHTML='';break
 case 'issue':edit({...feed[v],note:String(feed[v].band)},'IPO');break
 case 'refresh':
 b.disabled=true;b.textContent='Checking…'
 try{if(location.protocol==='file:')throw Error();const res=await fetch('/api/issues',{cache:'no-store'});if(!res.ok)throw Error();feed=await res.json();if(!Array.isArray(feed))throw Error()}catch{feed=false}
 if(page===2)render();break
 case 'backup':if(key&&version){const link=document.createElement('a');link.download='Folio-'+day()+'.json';link.href=URL.createObjectURL(new Blob([version],{type:'application/json'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),3000)}break
 }
})
try{login()}catch{app.textContent='Enable browser storage to open Folio.'}



