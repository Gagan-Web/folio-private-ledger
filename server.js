const http=require('node:http'),fs=require('node:fs'),path=require('node:path')
http.createServer((req,res)=>{
 if(req.url==='/api/issues')return require('./api/issues')(req,res)
 const mime=new Map([['/','text/html'],['/style.css','text/css'],['/app.js','text/javascript']])
 if(!mime.has(req.url)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',mime.get(req.url)+'; charset=utf-8')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.end(fs.readFileSync(path.join(__dirname,'public',req.url==='/'?'index.html':req.url)))
}).listen(4173,'127.0.0.1',()=>console.log('Folio ready at http://127.0.0.1:4173'))
