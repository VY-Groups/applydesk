import {infer,normalizeJob,safeUrl,trim,canonicalUrl} from './engine.mjs';
const resolve=name=>new URL('./vendor/'+name,import.meta.url).href;
export async function readPDF(file){
 if(file.size>6000000||!file.size)throw Error('Choose a PDF smaller than 6 MB.');
 const data=await file.arrayBuffer();
 if(new TextDecoder().decode(data.slice(0,5))!=='%PDF-')throw Error('Select a valid PDF résumé.');
 const pdf=await import('./vendor/pdf.min.mjs');
 pdf.GlobalWorkerOptions.workerSrc=resolve('pdf.worker.min.mjs');
 const doc=await pdf.getDocument({data:data.slice(0),isEvalSupported:false,disableFontFace:true,useSystemFonts:false,stopAtErrors:true}).promise;
 try{
   if(doc.numPages>30)throw Error('Use a résumé with 30 pages or fewer.');
   let text='';
   for(let i=1;i<=doc.numPages;i++){
     const content=await (await doc.getPage(i)).getTextContent();
     for(const item of content.items)if(item.str!==undefined)text+=item.str+(item.hasEOL?'\n':' ');
     text+='\n';
     if(text.length>120000)break;
   }
   return {file:{name:file.name.slice(0,180),data,size:data.byteLength,pages:doc.numPages},text:text.slice(0,120000)}
 }finally{await doc.destroy()}
}
export async function recognize(file,progress){
 if(!/^image\/(png|jpe?g|webp)$/i.test(file.type)||file.size>12000000)throw Error('Use a JPG, PNG or WebP screenshot up to 12 MB.');
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1.6,1600/bitmap.width,4300/bitmap.height);
 const canvas=document.createElement('canvas');
 canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const image=ctx.getImageData(0,0,canvas.width,canvas.height), a=image.data;
 let mean=0;for(let i=0;i<a.length;i+=128)mean+=a[i+1];
 const dark=mean/(a.length/128)<125;
 for(let i=0;i<a.length;i+=4){
   let shade=.299*a[i]+.587*a[i+1]+.114*a[i+2];if(dark)shade=255-shade;
   a[i]=a[i+1]=a[i+2]=(shade-128)*1.55+128;
 }
 ctx.putImageData(image,0,0);
 if(!window.Tesseract)throw Error('The OCR module did not load. Refresh the app or paste the job text.');
 let worker;
 try{
   worker=await window.Tesseract.createWorker('eng',1,{workerPath:resolve('worker.min.js'),workerBlobURL:false,corePath:resolve('tesseract-core-lstm.js'),langPath:resolve(''),cacheMethod:'none',logger:r=>progress(r.status==='recognizing text'?Math.round(r.progress*100):0)});
   await worker.setParameters({tessedit_pageseg_mode:'6'});
   const output=(await worker.recognize(canvas)).data.text;
   if(output.trim().length<10)throw Error('No readable text found. Try a sharper screenshot.');
   return output;
 }finally{if(worker)await worker.terminate();canvas.width=canvas.height=0}
}
export function dbOpen(){
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('applydesk-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('app');
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
 })
}
export function dbGet(db,key){
 return new Promise((resolve,reject)=>{
   const r=db.transaction('app').objectStore('app').get(key);
   r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)
 })
}
export async function dbSave(db,values){
 return new Promise((resolve,reject)=>{
   const tx=db.transaction('app','readwrite'),o=tx.objectStore('app');
   for(const [key,value] of Object.entries(values))if(value==null)o.delete(key);else o.put(value,key);
   tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error)
 })
}
export function download(name,data,type){
 const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
export function alertText(text){
 const rows=[], lines=text.split(/\r?\n/).map(x=>trim(x,2100)).filter(Boolean);
 for(let i=0;i<lines.length;i++){
   const url=lines[i].match(/https:\/\/(?:[\w-]+\.)?linkedin\.com\/(?:comm\/)?jobs\/view\/[^\s<>]+/i)?.[0];
   if(!url)continue;
   const key=canonicalUrl(url.replace('/comm/jobs/','/jobs/'));
   if(!key.startsWith('linkedin:'))continue;
   const start=lines.slice(Math.max(0,i-7),i).findLastIndex(l=>/jobs\/view\/|jobs for you|your job alert|^\d+ new jobs|^view all/i.test(l));
   const block=lines.slice(Math.max(0,i-7)+start+1,i).filter(l=>!/^https:|easy apply|actively recruiting|promoted|ago$|^view job|^apply now/i.test(l));
   const recent=block.slice(-3);
   if(!recent[0])continue;
   const split=recent.at(-1).split(/\s+[·•]\s+/);
   const title=recent.length>=2?recent.at(split.length>1?-2:-3)||recent[0]:recent[0];
   const company=split.length>1?split[0]:recent.length===3?recent[1]:'';
   rows.push(normalizeJob({title,company,location:split.length>1?split[1]:recent.length===3?recent[2]:'',url:'https://www.linkedin.com/jobs/view/'+key.slice(9)+'/',source:'Job alert',description:''}))
 }
 if(rows.length)return rows.slice(0,100);
 return text.split(/\n\s*-{3,}\s*\n/).filter(x=>x.trim()).slice(0,100).map(t=>({...infer(t),source:'Pasted post'}))
}

