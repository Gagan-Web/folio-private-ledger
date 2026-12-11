const fs=require('fs')
const read=name=>fs.readFileSync('public/'+name,'utf8')
fs.writeFileSync('Folio.html',read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>').replace('<script src="app.js"></script>',()=>'<script>'+read('app.js')+'</script>'))
