function check(ok,message){if(!ok)throw Error(message)}
function runWorker(script,data,transfer,progress){
 return new Promise((resolve,reject)=>{
 const worker=new Worker(new URL(script+'?v=2',import.meta.url),{type:script==='engine.js'?'classic':'module'})
 const timeout=setTimeout(()=>finish(null,'Processing timed out. Try a shorter file.'),1200000)
 function finish(value,error){
  clearTimeout(timeout);worker.terminate()
  if(error){console.error(error);reject(Error(script==='engine.js'?'Cannot process this media. Check your network, file format and selected range.':'Model failed to load or process audio. Check your connection or try a shorter clip on a desktop.'))}
  else resolve(value)
 }
 worker.onmessage=({data})=>data.status?progress(data.status):finish(data,data.error)
 worker.onerror=e=>finish(null,e.message||'Worker failed')
 worker.postMessage(data,transfer)
 })
}
function response(file,ext){
 const type={mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',m4a:'audio/mp4',opus:'audio/ogg',ogg:'audio/ogg',mp4:'video/mp4',png:'image/png',txt:'text/plain'}[ext]
 return new Response(file,{headers:{'X-Ext':'.'+ext,'Content-Type':type}})
}
async function imageExport(file,q){
 const im=await createImageBitmap(file)
 const c=document.createElement('canvas'),k=q.tool
 const w=im.width,h=im.height
 check(w*h<=(k==='up'?12000000:32000000),'Image too large. Use up to '+(k==='up'?12:32)+' megapixels.')
 const [x,y]=k==='up'?[w*2,h*2]:k==='png'?[w,h]:k==='banner'?(q.platform==='Spotify'?[2660,1140]:[2480,520]):k==='canvas'?[1620,2880]:k==='animate'?[3240,3240]:[3000,3000]
 c.width=x;c.height=y
 const ctx=c.getContext('2d'),scale=Math.max(x/w,y/h)
 ctx.imageSmoothingQuality='high'
 ctx.drawImage(im,(x-w*scale)/2,(y-h*scale)/2,w*scale,h*scale)
 im.close()
 if(k==='cover'){
  check(q.title.trim(),'Enter a cover title.')
  ctx.font='bold 300px Arial'
  ctx.font='bold '+Math.floor(300*Math.min(1,2600/ctx.measureText(q.title).width))+'px Arial'
  ctx.fillStyle=q.color;ctx.lineWidth=8;ctx.strokeText(q.title,150,2800);ctx.fillText(q.title,150,2800)
 }
 if(k==='png'){
  const [r,g,b]=q.color.slice(1).match(/../g).map(v=>parseInt(v,16))
  const pixels=ctx.getImageData(0,0,x,y),d=pixels.data
  for(let i=0;i<d.length;i+=4)if(Math.max(Math.abs(d[i]-r),Math.abs(d[i+1]-g),Math.abs(d[i+2]-b))<=+q.tolerance)d[i+3]=0
  ctx.putImageData(pixels,0,0)
 }
 const png=await new Promise(resolve=>c.toBlob(resolve))
 check(png,'Unable to encode this image. Try a smaller file.')
 return png
}
export async function processMedia(file,data,progress){
 const q=Object.fromEntries(data),tool=q.tool
 if(['png','cover','banner','up','canvas','animate'].includes(tool)){
  file=await imageExport(file,q)
  if(!['canvas','animate'].includes(tool))return response(file,'png')
 }
 check(tool!=='beat'||q.length<=120,'Beat previews are limited to 120 seconds.')
 progress('Loading browser media engine (32 MB on first use)…')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const {output,ext}=await runWorker('engine.js',{bytes,q},[bytes.buffer],progress)
 if(ext!=='raw')return response(output,ext)
 const samples=new Float32Array(output.buffer,output.byteOffset,output.byteLength/4)
 if(tool==='key')return Response.json(estimate(samples))
 check(samples.length<=(tool==='split'?88200:16000)*300,'Use a clip up to five minutes for browser AI tools.')
 check(samples.some(s=>Math.abs(s)>.0001),'No audible signal detected.')
 progress(tool==='split'?'Loading HTDemucs (181 MB plus runtime)…':'Loading Whisper Tiny (about 42 MB plus runtime)…')
 const result=await runWorker('inference.js',{samples,tool},[samples.buffer],progress)
 if(tool==='words'){
  check(result.text,'No speech recognized. Try a clearer recording.')
  return response(result.text,'txt')
 }
 const r=response(result.vocals,'wav')
 r.instrumental=result.instrumental
 return r
}

// Autocorrelate positive energy changes, then compare chroma with major/minor profiles.
function estimate(x){
 check(x.length>=33075,'Use at least 3 seconds of audio, preferably 20 or more.')
 const env=[],chroma=Array(12).fill(0)
 let prev=0
 for(let i=0;i+110<x.length;i+=110){
  let e=0
  for(let j=i;j<i+110;j++)e+=x[j]*x[j]
  const v=Math.log1p(100*e)
  env.push(Math.max(0,v-prev));prev=v
 }
 const smooth=env.map((v,i)=>6*v+4*((env[i-1]||0)+(env[i+1]||0))+(env[i-2]||0)+(env[i+2]||0))
 const mean=smooth.reduce((s,t)=>s+t,0)/smooth.length
 const flux=smooth.map(a=>a-mean)
 const scores=Array.from({length:112},(_,lag)=>{
  let sum=0
  for(let i=lag;i<flux.length;i++)sum+=flux[i]*flux[i-lag]
  return sum
 })
 const peaks=[]
 for(let i=30;i<110;i++)if(scores[i]>scores[0]*.2&&scores[i]>scores[i-1]&&scores[i]>=scores[i+1])peaks.push(i)
 const lag=peaks.find(i=>scores[i]>=.89*Math.max(...peaks.map(j=>scores[j])))
 let bpm=null
 if(lag&&env.length>=800){
  const a=scores[lag-1],b=scores[lag],c=scores[lag+1]
  bpm=Math.round(60136.36/(lag+.5*(a-c)/(a-2*b+c)))/10
 }
 const N=4096,frame=new Float32Array(N)
 for(let i=0;i+N<=x.length;i+=Math.max(N,Math.floor(x.length/80))){
  for(let j=0;j<N;j++)frame[j]=x[i+j]*(.5-.5*Math.cos(2*Math.PI*j/N))
  for(let note=36;note<95;note++){
   let a=0,b=0
   const factor=2*Math.cos(2*Math.PI*440*2**((note-69)/12)/11025)
   for(let j=0;j<N;j++){let y=frame[j]+factor*a-b;b=a;a=y}
   chroma[note%12]+=Math.sqrt(Math.max(0,a*a+b*b-factor*a*b))
  }
 }
 const profiles=[[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]]
 const unit=a=>{const mean=a.reduce((s,n)=>s+n,0)/12;const b=a.map(n=>n-mean);return b.map(n=>n/(Math.hypot(...b)||1))}
 const keys=[]
 profiles.forEach((p,m)=>{
  const u=unit(p)
  for(let i=0;i<12;i++)keys.push({score:unit(chroma).reduce((s,v,j)=>s+v*u[(j+12-i)%12],0),name:'C C# D D# E F F# G G# A A# B'.split(' ')[i]+(m?' minor':' major')})
 })
 keys.sort((a,b)=>b.score-a.score)
 const key=keys[0].score>.55&&keys[0].score-keys[1].score>.035&&chroma.filter(n=>n>Math.max(...chroma)*.13).length>=3?keys[0].name:null
 return {key,bpm}
}

