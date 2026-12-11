const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function date(s){
 const m=String(s).match(/^(\d{1,2})[- /](\w{3})[- /](\d{4})$/)
 if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s
 if(!m||!months.includes(m[2].toLowerCase())) throw Error()
 return [m[3],String(months.indexOf(m[2].toLowerCase())+1).padStart(2,'0'),m[1].padStart(2,'0')].join('-')
}
module.exports=async function handler(req,res){
 res.setHeader('Content-Type','application/json')
 try{
 const r=await fetch('https://www.nseindia.com/api/ipo-current-issue',{signal:AbortSignal.timeout(6500),headers:{accept:'application/json'}})
 const a=await r.json()
 if(!r.ok||!Array.isArray(a)||!a.length) throw Error()
 const rows=a.filter(x=>!/rights|debt|NCD|buyback|FPO|OFS|tender/i.test(x.issueType||'')).map(x=>{
 if(!x.companyName)throw Error()
 return {name:x.companyName,open:date(x.issueStartDate),close:date(x.issueEndDate),band:[x.issueType,x.priceRange].filter(Boolean).join(' · ')}
 })
 res.end(JSON.stringify(rows))
 }catch{res.statusCode=503;res.end('[]')}
}

