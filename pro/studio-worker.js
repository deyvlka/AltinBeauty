// U²-Net-p foreground segmentation, entirely on-device.
// U²-Net (Qin et al.), Apache-2.0; ONNX mirror from rembg (MIT).
// https://huggingface.co/edgetools/u2netp/tree/25dee37ab19c5b6ad64ba6578eba63f1ae07720c
const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const model='https://huggingface.co/edgetools/u2netp/resolve/25dee37ab19c5b6ad64ba6578eba63f1ae07720c/u2netp.onnx';
const sha='c8ff011d738509265424d572c8c0e334efcac7ef3746e1f05d1a73df44f44dc1';
let sessionPromise;
async function initialize(){
 importScripts(runtime+'ort.wasm.min.js');
 ort.env.wasm.wasmPaths=runtime;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const response=await fetch(model);if(!response.ok)throw Error('model');
 const bytes=await response.arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==sha)throw Error('model integrity');
 return ort.InferenceSession.create(bytes,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
self.onmessage=async e=>{const {id,pixels}=e.data;try{if(!sessionPromise)sessionPromise=initialize().catch(err=>{sessionPromise=null;throw err;});const session=await sessionPromise;self.postMessage({id,type:'progress'});const input=new Uint8ClampedArray(pixels),n=320*320,arr=new Float32Array(n*3),mean=[.485,.456,.406],std=[.229,.224,.225];let max=1;for(let i=0;i<n;i++)max=Math.max(max,input[i*4],input[i*4+1],input[i*4+2]);for(let c=0;c<3;c++)for(let i=0;i<n;i++)arr[c*n+i]=(input[i*4+c]/max-mean[c])/std[c];const tensor=new ort.Tensor('float32',arr,[1,3,320,320]);const outputs=await session.run({[session.inputNames[0]]:tensor});const a=outputs[session.outputNames[0]].data;if(a.length!==n)throw Error('shape');let lo=Infinity,hi=-Infinity;for(const x of a){if(!Number.isFinite(x))throw Error('mask');lo=Math.min(lo,x);hi=Math.max(hi,x);}if(hi-lo<.00001)throw Error('mask');const mask=new Float32Array(n);for(let i=0;i<n;i++)mask[i]=(a[i]-lo)/(hi-lo);self.postMessage({id,type:'mask',mask:mask.buffer},[mask.buffer]);}catch{self.postMessage({id,type:'error'});}};
