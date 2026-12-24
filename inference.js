// Browser-only inference. No user audio is sent to a model host.
function stereoWav(stem){
 const n=stem.left.length,bytes=new ArrayBuffer(44+n*4),v=new DataView(bytes)
 function str(offset,s){for(let i=0;i<s.length;i++)v.setUint8(offset+i,s.charCodeAt(i))}
 function put(i,x){v.setUint32(i,x,true)}
 str(0,'RIFF');put(4,36+n*4);str(8,'WAVEfmt ');put(16,16);put(20,131073);put(24,44100);put(28,176400);put(32,1048580);str(36,'data');put(40,n*4)
 const samples=new Int16Array(bytes,44)
 for(let i=0;i<n;i++){
  samples[i*2]=32767*Math.max(-1,Math.min(1,stem.left[i]))
  samples[i*2+1]=32767*Math.max(-1,Math.min(1,stem.right[i]))
 }
 return new Blob([bytes],{type:'audio/wav'})
}
self.onmessage=async({data:{tool,samples}})=>{
 try{
  if(tool==='words'){
   const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js')
   env.allowLocalModels=false
   env.backends.onnx.wasm.numThreads=1
   const transcribe=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{device:'wasm',dtype:'q8'})
   postMessage({status:'Transcribing on this device…'})
   const output=await transcribe(samples,{chunk_length_s:30,stride_length_s:5,task:'transcribe'})
   postMessage({text:output.text.trim()})
  }else{
   const ort=await import('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.mjs')
   ort.env.wasm.numThreads=1
   ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
   const {DemucsProcessor}=await import('https://cdn.jsdelivr.net/npm/demucs-web@1.0.2/src/index.js')
   const processor=new DemucsProcessor({ort,sessionOptions:{executionProviders:['wasm']},onProgress:({currentSegment,totalSegments})=>postMessage({status:'Separating section '+currentSegment+' of '+Math.ceil(samples.length/515970)})})
   await processor.loadModel('https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx')
   postMessage({status:'Separating vocals on this device…'})
   const n=samples.length/2,left=new Float32Array(Math.max(n,86000)),right=new Float32Array(left.length)
   for(let i=0;i<n;i++){left[i]=samples[2*i];right[i]=samples[2*i+1]}
   const {vocals,other,drums,bass}=await processor.separate(left,right)
   for(const channel of ['left','right'])for(let i=0;i<n;i++)other[channel][i]+=drums[channel][i]+bass[channel][i]
   for(const stem of [vocals,other])for(const ch of ['left','right'])stem[ch]=stem[ch].subarray(0,n)
   postMessage({vocals:stereoWav(vocals),instrumental:stereoWav(other)})
  }
 }catch(e){postMessage({error:String(e)})}
}

