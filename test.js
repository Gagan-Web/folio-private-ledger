const fs=require('fs'),assert=require('node:assert/strict')
const code=fs.readFileSync('public/app.js','utf8')
const run=new Function('assert','document','window','localStorage',code+`
return (async()=>{
const s=Array.from(crypto.getRandomValues(new Uint8Array(16)))
const k=await derive('testing only 123',s)
sample()
const raw=await seal(items,k,s)
assert(!raw.includes('Aarav'))
assert.deepEqual((await unseal(raw,'testing only 123'))[2],items)
await assert.rejects(unseal(raw,'wrong passphrase'))
const c=calculate(items)
assert.equal(c.stocks,56950)
assert.equal(c.realized,450)
assert.equal(c.blocked,14600)
assert.equal(c.owed,3500)
const r={amount:10000,date:day(-365),period:'Yearly',rate:12,payments:[]}
assert.equal(loan(r).balance,11200)
r.payments.push({date:day(),amount:2200})
assert.equal(loan(r).principal,9000)
assert.throws(()=>calculate([{type:'Sell',name:'X',qty:2,date:day()}]))
const first={id:'a',type:'Expense',name:'First',amount:10,date:day()}
const other={...first,id:'b',name:'Second'}
const third={id:'c',type:'Lent',name:'Sample borrower',date:day(),due:day(30),rate:0,period:'Monthly',amount:45000,payments:[]}
assert.deepEqual(mergeEntryChanges([first],[first,third],[first,other]),[first,other,third])
assert.deepEqual(mergeEntryChanges([first],[first,third],[first,other,third]),[first,other,third])
assert.throws(()=>mergeEntryChanges([first],[{...first,amount:20}],[{...first,amount:30}]),/specific entry/)
const balance=(id,name,date,amount)=>({id,type:'Savings',name,date,amount})
const balances=[balance('2','SBI','2026-12-12',3500),balance('1','sbi','2026-12-01',5000),balance('3','Other','2026-12-10',0)]
const report=calculate(balances)
assert.equal(report.savings.total,3500)
assert.equal(report.savings.changes.get('2'),-1500)
assert.equal(report.income,0)
assert.equal(report.stocks,0)
const allocationView=dashboard(calculate([...balances,{...third,amount:1000}]),[])
assert.ok(allocationView.includes('<small>Allocated</small><b>'+money(4500)+'</b>'))
assert.ok(allocationView.includes('</i>Savings<b>'+money(3500)+'</b>'))
assert.throws(()=>calculate([...balances,balance('4',' SBI ','2026-12-12',100)]),/already exists/)
items.push({...balances[0],id:crypto.randomUUID()})
const stored=await seal(items,k,s)
items=(await unseal(stored,'testing only 123'))[2]
assert.equal(category(items.at(-1)),savingsPage)
for(page=0;page<=8;page++)render()
console.log('PASS: vault round trip, bad password, cost, realised profit, IPO block, debt, interest, repayment, oversell, 8 views')
})()`)
const node={addEventListener(){},querySelector(){return this},getItem(){return null}}
run(assert,node,node,node).catch(e=>{console.error(e);process.exitCode=1})
