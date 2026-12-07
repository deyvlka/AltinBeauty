// Mobile-only product photo workflow. All preview pixels stay in memory on the device.
// No external AI service, no originals uploaded unless expressly chosen.
(function(){
'use strict';
const $=id=>document.getElementById(id),form=$('pro-product-form'),panel=$('admin-view'),submit=$('pro-product-submit');
const camera=$('pro-camera-input'),gallery=$('pro-gallery-input'),compare=$('pro-photo-compare'),approved=$('pro-photo-approved'),status=$('pro-photo-status'),productStatus=$('pro-product-status');
const labels={
tr:{title:'Ürün fotoğrafı',note:'Fotoğrafı telefonda otomatik iyileştir ve yayınlamadan önce karşılaştır. Yalnızca onayladığın görsel yüklenir.',camera:'Fotoğraf çek',gallery:'Galeriden seç',original:'Orijinal',enhanced:'İyileştirilmiş',useEnhanced:'İyileştirilmişi kullan',useOriginal:'Orijinali kullan',approved:'Fotoğraf onaylandı',onSave:'Ürün eklenince müşterilere görünür.',remove:'Fotoğrafı kaldır',processing:'Fotoğraf işleniyor…',choose:'Görseli onayla veya kaldır.',ready:'Önizleme hazır.',decode:'Fotoğraf açılamadı. JPEG veya PNG olarak tekrar seç.',size:'Fotoğraf en fazla 30 MB olabilir.',saving:'Ürün kaydediliyor…',saved:'Ürün başarıyla eklendi.',retry:'Kayıt doğrulanamadı. Aynı ürünü güvenle kontrol etmek veya yeniden denemek için Ürün Ekle düğmesine bas. Formu değiştirme.',auth:'Yönetici oturumunu kontrol et.',invalid:'Ürün adı, açıklaması ve fiyatını kontrol et.'},
en:{title:'Product photo',note:'Automatically enhance on your phone and compare before publishing. Only the approved image is uploaded.',camera:'Take photo',gallery:'Choose photo',original:'Original',enhanced:'Enhanced',useEnhanced:'Use enhanced',useOriginal:'Use original',approved:'Photo approved',onSave:'Visible to customers when the product is added.',remove:'Remove photo',processing:'Processing photo…',choose:'Approve or remove the photo.',ready:'Preview ready.',decode:'Cannot open photo. Try JPEG or PNG.',size:'Photo must be at most 30 MB.',saving:'Saving product…',saved:'Product added successfully.',retry:'Save could not be verified. Press Add product to check or retry the same item safely. Do not change the form.',auth:'Check your admin session.',invalid:'Check the product name, description and price.'},
he:{title:'תמונת מוצר',note:'שיפור אוטומטי בטלפון והשוואה לפני הפרסום. רק התמונה שתאושר תועלה.',camera:'צילום תמונה',gallery:'בחירה מהגלריה',original:'מקור',enhanced:'משופרת',useEnhanced:'שימוש במשופרת',useOriginal:'שימוש במקור',approved:'התמונה אושרה',onSave:'התמונה תוצג ללקוחות לאחר הוספת המוצר.',remove:'הסרת תמונה',processing:'מעבד תמונה…',choose:'אשרו או הסירו את התמונה.',ready:'התצוגה המקדימה מוכנה.',decode:'לא ניתן לפתוח את התמונה. נסו JPEG או PNG.',size:'גודל התמונה עד 30 MB.',saving:'שומר מוצר…',saved:'המוצר נוסף בהצלחה.',retry:'לא ניתן לאמת את השמירה. לחצו שוב על הוספת מוצר כדי לבדוק או לנסות שוב בבטחה. אל תשנו את הטופס.',auth:'בדקו את התחברות המנהל.',invalid:'בדקו את שם המוצר, התיאור והמחיר.'}};
const words=()=>labels[document.documentElement.lang]||labels.tr;
let generation=0,original=null,enhanced=null,chosen=null,urls=[],processing=false,saving=false,draft=null,photoKey='',productKey='';
const active=()=>!panel.hidden&&currentView==='admin';
function say(k){photoKey=k;status.textContent=k?words()[k]:'';}
function productSay(k){productKey=k;productStatus.textContent=k?words()[k]:'';}
function translate(){document.querySelectorAll('[data-photo-text]').forEach(e=>e.textContent=words()[e.dataset.photoText]);say(photoKey);productSay(productKey);}
function setControls(){const freeze=saving||!!draft;form.querySelectorAll('input,textarea,select,button').forEach(e=>{if(e!==submit)e.disabled=freeze;});submit.disabled=saving||processing||!!(original&&!chosen);submit.textContent=saving?words().saving:t('prod.submit');}
function resetPhoto(){generation++;processing=false;original=enhanced=chosen=null;for(const u of urls)URL.revokeObjectURL(u);urls=[];for(const id of ['pro-photo-original','pro-photo-enhanced','pro-photo-chosen'])$(id).removeAttribute('src');camera.value=gallery.value='';compare.hidden=approved.hidden=$('pro-photo-clear').hidden=true;say('');}
function previewURL(blob){const u=URL.createObjectURL(blob);urls.push(u);return u;}
function toJpeg(canvas,q=.9){return new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.type==='image/jpeg'?resolve(b):reject(Error('encode')),'image/jpeg',q));}
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
// Conservative adaptive exposure, color balance and edge sharpening.
function improve(data,w,h){
 const a=data.data,hist=new Uint32Array(256);let r=0,g=0,b=0,n=0;
 for(let i=0;i<a.length;i+=4){const l=Math.round(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2]);hist[l]++;if(l>30&&l<235){r+=a[i];g+=a[i+1];b+=a[i+2];n++;}}
 const pixels=w*h;function percentile(p){let c=0;for(let i=0;i<256;i++){c+=hist[i];if(c>=p*pixels)return i;}return 255;}
 const low=percentile(.025),high=percentile(.975),mid=percentile(.5);
 const gamma=clamp(Math.log(.52)/Math.log(clamp(mid/255,.08,.92)),.82,1.14);
 const contrast=clamp(240/Math.max(1,high-low),1,1.11),offset=clamp((127-mid)*.07,-7,7);
 const avg=(r+g+b)/3;const gains=[r,g,b].map(c=>n?clamp(1+.16*(avg/Math.max(1,c)-1),.975,1.025):1);
 const lut=gains.map(gain=>Array.from({length:256},(_,v)=>clamp((255*Math.pow(v/255,gamma)-127.5)*contrast+127.5+offset,0,255)*gain));
 for(let i=0;i<a.length;i+=4){const x=lut[0][a[i]],y=lut[1][a[i+1]],z=lut[2][a[i+2]],l=.2126*x+.7152*y+.0722*z;a[i]=clamp(l+(x-l)*1.035,0,255);a[i+1]=clamp(l+(y-l)*1.035,0,255);a[i+2]=clamp(l+(z-l)*1.035,0,255);}
 const copy=new Uint8ClampedArray(a);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const i=(y*w+x)*4;for(let c=0;c<3;c++){const j=i+c,v=copy[j],blur=(copy[j-4]+copy[j+4]+copy[j-w*4]+copy[j+w*4])/4;a[j]=clamp(v+clamp((v-blur)*.16,-9,9),0,255);}}
 return data;
}
async function prepare(file){
 if(!active()||saving||draft||!file)return;resetPhoto();const token=generation;
 if(file.size>30*1024*1024){say('size');setControls();return;}
 processing=true;say('processing');setControls();
 // Give the browser a frame to render processing status.
 await new Promise(r=>setTimeout(r,0));
 let bitmap=null,sourceURL=null,canvas=null;
 try{
  if(typeof createImageBitmap==='function')try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{}
  if(!bitmap){sourceURL=URL.createObjectURL(file);const img=new Image();img.src=sourceURL;await img.decode();bitmap=img;}
  if(token!==generation||!active())return;
  const w=bitmap.width||bitmap.naturalWidth,h=bitmap.height||bitmap.naturalHeight;if(!w||!h)throw Error('decode');
  const scale=Math.min(1,1440/Math.max(w,h));canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});if(!ctx)throw Error('canvas');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const before=await toJpeg(canvas,.9);if(token!==generation||!active())return;
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);ctx.putImageData(improve(pixels,canvas.width,canvas.height),0,0);
  let after=await toJpeg(canvas,.9);if(after.size>2097152)after=await toJpeg(canvas,.72);
  if(token!==generation||!active())return;if(before.size>2097152||after.size>2097152)throw Error('size');
  original=before;enhanced=after;$('pro-photo-original').src=previewURL(original);$('pro-photo-enhanced').src=previewURL(enhanced);compare.hidden=false;$('pro-photo-clear').hidden=false;say('ready');
 }catch{if(token===generation&&active()){resetPhoto();say('decode');}}
 finally{if(bitmap&&typeof bitmap.close==='function')bitmap.close();if(sourceURL)URL.revokeObjectURL(sourceURL);if(canvas){canvas.width=canvas.height=1;}if(token===generation){processing=false;setControls();}}
}
function choose(which){if(!active()||saving||draft||!original||!enhanced)return;chosen=which==='original'?original:enhanced;$('pro-photo-chosen').src=$(which==='original'?'pro-photo-original':'pro-photo-enhanced').src;approved.hidden=false;say('');setControls();}
$('pro-photo-camera').addEventListener('click',()=>camera.click());$('pro-photo-gallery').addEventListener('click',()=>gallery.click());
for(const input of [camera,gallery])input.addEventListener('change',()=>{const file=input.files?.[0];input.value='';if(file)void prepare(file);});
$('pro-photo-use-enhanced').addEventListener('click',()=>choose('enhanced'));$('pro-photo-use-original').addEventListener('click',()=>choose('original'));$('pro-photo-clear').addEventListener('click',()=>{if(!saving&&!draft){resetPhoto();setControls();}});
form.addEventListener('reset',()=>{if(!saving){draft=null;resetPhoto();productSay('');setControls();}});
window.handleProProduct=async function(e){
 e.preventDefault();if(!active()||saving||processing||!form.reportValidity())return;if(original&&!chosen){say('choose');return;}
 const epoch=adminEpoch;
 if(!draft){
  const he=$('new-prod-name-he').value.trim(),en=$('new-prod-name-en').value.trim(),tr=$('new-prod-name-tr').value.trim(),desc=$('new-prod-desc').value.trim(),price=Number($('new-prod-price').value);
  if(!he||!desc||!Number.isFinite(price)||price<1||price>100000||[he,en,tr].some(s=>s.length>150)||desc.length>2000){productSay('invalid');return;}
  draft={id:crypto.randomUUID(),name:{he,en:en||he,tr:tr||en||he},description:{he:desc,en:desc,tr:desc},tag:{he:tl('he','prod.newTag'),en:tl('en','prod.newTag'),tr:tl('tr','prod.newTag')},price,blob:chosen};
 }
 const item=draft;saving=true;setControls();productSay('saving');
 const same=()=>active()&&epoch===adminEpoch&&draft===item;
 try{
  if(DB.mode!=='supabase'||!(await DB.isAdmin())||!same())throw Error('auth');
  // Stable UUID lets retry reconcile a lost response without a second product.
  const found=await DB.sb.from('products').select('id').eq('id',item.id).maybeSingle();if(found.error)throw found.error;if(!same())return;
  if(!found.data){
   let image=null;
   if(item.blob){
    const bucket=DB.sb.storage.from('product-photos'),path=item.id+'.jpg';
    const result=await bucket.upload(path,item.blob,{contentType:'image/jpeg',cacheControl:'3600',upsert:true});if(result.error)throw result.error;if(!same())return;
    image=bucket.getPublicUrl(path).data.publicUrl;
   }
   const result=await DB.sb.from('products').insert({id:item.id,name:item.name,description:item.description,tag:item.tag,price:item.price,image}).select('id').single();
   if(result.error||!result.data)throw result.error||Error('unconfirmed');
  }
  if(!same())return;
  draft=null;resetPhoto();form.reset();productSay('saved');showToast(words().saved);
 }catch(err){if(same())productSay(err?.message==='auth'?'auth':'retry');}
 finally{if(epoch===adminEpoch){saving=false;setControls();}}
};
new MutationObserver(()=>{if(!active()){draft=null;saving=false;resetPhoto();form.reset();productSay('');setControls();}}).observe(panel,{attributes:true,attributeFilter:['hidden','class']});
new MutationObserver(()=>{translate();setControls();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});translate();setControls();
})();