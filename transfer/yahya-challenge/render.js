const {chromium}=require('playwright');
(async()=>{const [,,v,out]=process.argv;const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto('file://'+__dirname+'/web/index.html#'+v);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500);
const D=await p.evaluate(()=>window.DUR);const N=Math.ceil((D+0.6)*30);
for(let f=0;f<N;f++){await p.evaluate(t=>setT(t),f/30);await p.screenshot({path:`${out}/${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:92});}
await b.close();console.log(N)})();
