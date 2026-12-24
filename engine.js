// Single-thread FFmpeg in an isolated, disposable worker, compatible with Pages.
self.onmessage=async({data:{q,bytes}})=>{
 let logs=''
 try{
 const base='https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core'
 importScripts(base+'.js')
 const ff=await createFFmpegCore({mainScriptUrlOrBlob:base+'.js#'+btoa(JSON.stringify({wasmURL:base+'.wasm'}))})
 ff.setLogger(({message})=>{logs=(logs+'\n'+message).slice(-5000)})
 ff.FS.writeFile('input',bytes)
 postMessage({status:'Processing on this device…'})
 const tool=q.tool
 let ext='wav',args=['-vn','-map','0:a:0']
 function run(options){
  ff.exec('-nostdin','-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,ogg,mov,matroska,webm,aac,aiff,png_pipe,image2','-i','input',...options)
  const code=ff.ret
  ff.reset()
  if(code!==0)throw Error(logs.slice(-500))
 }
 if(tool==='convert')ext=q.format
 if(ext==='opus')args.push('-c:a','opus','-strict','-2','-ar','48000','-b:a','128k')
 if(tool==='normalize'){
  const filter='loudnorm=I=-14:TP=-1.5:LRA=11'
  run(['-vn','-af',filter+':print_format=json','-f','null','-'])
  const stats=JSON.parse(logs.match(/\{\s*"input_i"[\s\S]*?\}/)[0])
  if(!isFinite(+stats.input_i))throw Error('No measurable audio')
  args.push('-ar','48000','-af',filter+':measured_I='+stats.input_i+':measured_TP='+stats.input_tp+':measured_LRA='+stats.input_lra+':measured_thresh='+stats.input_thresh+':offset='+stats.target_offset+':linear=true')
 }
 if(['beat','trim'].includes(tool)){
  let af='atrim=start='+Number(q.start)+':duration='+Number(q.length)+',asetpts=PTS-STARTPTS'
  if(tool==='beat'){
   ext='mp3'
   af+=',aresample=44100,aformat=channel_layouts=stereo,afade=in:d='+Math.min(.1,q.length/4)+',areverse,afade=in:d='+Math.min(1,q.length/3)+',areverse'
  }
  args.push('-af',af)
 }
 if(['words','split','key'].includes(tool)){
  ext='raw'
  args.push('-t',tool==='key'?'120':'301','-ac',tool==='split'?'2':'1','-ar',tool==='split'?'44100':tool==='key'?'11025':'16000','-f','f32le')
 }
 if(['wave','canvas','animate'].includes(tool)){
  ext='mp4'
  if(tool==='wave'){
   args=['-filter_complex','[0:a]aformat=channel_layouts=mono,showwaves=s=1280x720:mode=cline:rate=30:scale=sqrt:colors=0x'+q.color.slice(1)+',format=yuv420p[v]','-map','[v]','-map','0:a:0','-c:a','aac']
  }else{
   const size=tool==='canvas'?'540x960':'1080x1080'
   args=['-vf',"zoompan=z='1.04-0.04*cos(2*PI*on/180)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=180:s="+size+":fps=30"]
  }
  args.push('-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p','-movflags','+faststart')
 }
 run([...args,'-map_metadata','-1','-threads','1','out.'+ext])
 const output=ff.FS.readFile('out.'+ext)
 if(!output.length||logs.includes('Output file is empty'))throw Error('Empty output')
 postMessage({output,ext},[output.buffer])
 }catch(e){postMessage({error:String(e)})}
}



