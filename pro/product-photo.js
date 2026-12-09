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
const studioLabels={tr:{studioStyle:'AI stüdyo arka planı',cream:'Lüks krem',white:'Temiz beyaz',rose:'Pudra bej',studioRun:'AI stüdyo oluştur',studioResult:'AI stüdyo',useStudio:'AI stüdyo görselini kullan',tapPreview:'Fotoğrafa dokunarak tam ekran aç ve yakınlaştır.',closePreview:'Kapat',zoom:'Yakınlaştır',studioLoading:'AI modeli hazırlanıyor; ilk kullanımda indirme gerekir…',studioWorking:'AI ürünü arka plandan ayırıyor…',studioReady:'AI stüdyo hazır. Ürünün kenarlarını ve yazılarını kontrol et.',studioError:'AI stüdyo tamamlanamadı. Tekrar dene veya mevcut fotoğrafı kullan.',studioMask:'Ürün net ayrılamadı. Ürünü tek başına, daha belirgin bir arka planda çek.'},en:{studioStyle:'AI studio background',cream:'Luxury cream',white:'Clean white',rose:'Powder beige',studioRun:'Create AI studio',studioResult:'AI studio',useStudio:'Use AI studio image',tapPreview:'Tap an image for full-screen preview and zoom.',closePreview:'Close',zoom:'Zoom',studioLoading:'Preparing AI model; first use requires a download…',studioWorking:'AI is separating the product…',studioReady:'AI studio ready. Check edges and label text.',studioError:'AI studio could not finish. Retry or use an existing image.',studioMask:'Product not clearly isolated. Photograph it alone against a contrasting background.'},he:{studioStyle:'רקע סטודיו AI',cream:'קרם יוקרתי',white:'לבן נקי',rose:'בז׳ ורדרד',studioRun:'יצירת סטודיו AI',studioResult:'סטודיו AI',useStudio:'שימוש בתמונת סטודיו',tapPreview:'לחצו על התמונה לתצוגה מלאה ולהגדלה.',closePreview:'סגירה',zoom:'הגדלה',studioLoading:'מכין מודל AI; בשימוש ראשון נדרשת הורדה…',studioWorking:'AI מפריד את המוצר מהרקע…',studioReady:'הסטודיו מוכן. בדקו את הקצוות והכיתוב.',studioError:'לא ניתן להשלים. נסו שוב או השתמשו בתמונה הקיימת.',studioMask:'לא ניתן להפריד בבירור. צלמו את המוצר לבדו על רקע מנוגד.'}};
const studioDiagnostics={tr:{runtime:'AI çalıştırma dosyası yüklenemedi. Tekrar dene.',download:'AI modeli indirilemedi. İnternet bağlantını kontrol et.',integrity:'AI modeli doğrulanamadı. Uygulamayı kapatıp yeniden aç.',initialize:'AI motoru başlatılamadı. Uygulamayı yeniden açıp dene.',inference:'AI fotoğrafı işleyemedi. Daha net bir fotoğrafla tekrar dene.',worker:'AI arka plan işlemi başlatılamadı. Uygulamayı yeniden aç.',timeout:'AI işlemi zaman aşımına uğradı. Tekrar dene.'},en:{runtime:'AI runtime could not load. Retry.',download:'AI model could not download. Check your connection.',integrity:'AI model verification failed. Reopen the app.',initialize:'AI engine could not start. Reopen and retry.',inference:'AI could not process this photo. Try a clearer photo.',worker:'AI background process could not start. Reopen the app.',timeout:'AI processing timed out. Retry.'},he:{runtime:'טעינת מנוע ה-AI נכשלה. נסו שוב.',download:'הורדת המודל נכשלה. בדקו את האינטרנט.',integrity:'אימות המודל נכשל. פתחו את היישום מחדש.',initialize:'הפעלת המנוע נכשלה. פתחו מחדש ונסו שוב.',inference:'עיבוד התמונה נכשל. נסו תמונה ברורה יותר.',worker:'הפעלת תהליך הרקע נכשלה. פתחו מחדש.',timeout:'תם הזמן לעיבוד. נסו שוב.'}};
const studioQuality={tr:{podium:'Lüks vitrin · kaide',cleanEdges:'Daha sıkı kenar temizliği',qualityNote:'Kenarlar fazla silinirse sıkı temizliği kapat.'},en:{podium:'Luxury display · pedestal',cleanEdges:'Stronger edge cleanup',qualityNote:'Turn off stronger cleanup if details are lost.'},he:{podium:'תצוגה יוקרתית · מעמד',cleanEdges:'ניקוי קצוות מוגבר',qualityNote:'אם פרטים נמחקים, כבו את הניקוי המוגבר.'}};
for(const k of Object.keys(labels)){Object.assign(labels[k],studioLabels[k],studioQuality[k]);for(const [stage,msg] of Object.entries(studioDiagnostics[k]))labels[k]['studio_'+stage]=msg;}

const premiumLabels={tr:{soft:'Soft shadow · premium',gold:'Altın bej · vitrin',autoAlign:'Otomatik düz hizalama',angle:'Manuel açı düzeltme',compareFull:'Önce / sonra karşılaştır',qualityCheck:'Yayın öncesi kontrol',qualityReview:'Etiketi, ürün şeklini ve kenarlarını kontrol et. Gerekirse açıyı veya stili değiştir.',qualitySmall:'Ürün kaynak fotoğrafta küçük; daha yakından çekmek detayları iyileştirir.',qualityCrop:'Ürün fotoğraf sınırına değiyor; tam görünmesi için tekrar çek.',qualityEdges:'Model bazı parçaları ayırmış olabilir; sıkı temizliği kapatıp karşılaştır.',qualityNoWarning:'Otomatik kadraj kontrolünde belirgin uyarı yok. Son kontrol sana ait.',resetAngle:'Açıyı sıfırla'},en:{soft:'Soft shadow · premium',gold:'Gold beige · display',autoAlign:'Automatic straightening',angle:'Manual angle correction',compareFull:'Before / after comparison',qualityCheck:'Before publishing',qualityReview:'Check label, product shape and edges. Adjust the angle or style if needed.',qualitySmall:'The subject is small in the source photo; move closer for more detail.',qualityCrop:'The subject touches the photo edge; retake to capture the whole item.',qualityEdges:'The model may have removed parts; compare with stronger cleanup turned off.',qualityNoWarning:'No obvious framing warning. Final visual review is yours.',resetAngle:'Reset angle'},he:{soft:'צל רך · פרימיום',gold:'בז׳ זהוב · תצוגה',autoAlign:'יישור אוטומטי',angle:'תיקון זווית ידני',compareFull:'השוואה לפני ואחרי',qualityCheck:'בדיקה לפני פרסום',qualityReview:'בדקו את הכיתוב, צורת המוצר והקצוות. שנו זווית או סגנון לפי הצורך.',qualitySmall:'המוצר קטן בתמונה המקורית; התקרבו כדי לשפר פרטים.',qualityCrop:'המוצר נוגע בשולי התמונה; צלמו שוב את כולו.',qualityEdges:'ייתכן שהמודל הסיר חלקים; השוו ללא ניקוי מוגבר.',qualityNoWarning:'לא נמצאה אזהרת מסגור ברורה. הבדיקה הסופית בידיכם.',resetAngle:'איפוס זווית'}};
for(const k of Object.keys(labels))Object.assign(labels[k],premiumLabels[k]);
let qualityKeys=[];
function showQuality(keys){qualityKeys=keys;$('pro-studio-quality').replaceChildren();for(const key of keys.length?keys:['qualityNoWarning']){const li=document.createElement('li');li.textContent=words()[key];$('pro-studio-quality').append(li);}}

const words=()=>labels[document.documentElement.lang]||labels.tr;
let generation=0,original=null,enhanced=null,chosen=null,urls=[],processing=false,saving=false,draft=null,photoKey='',productKey='';
let studio=null,studioBusy=false,studioKey='',studioWorker=null,studioRequest=null,studioMask=null,studioVersion=0,previewMode='original';
const active=()=>!panel.hidden&&currentView==='admin';
function say(k){photoKey=k;status.textContent=k?words()[k]:'';}
function productSay(k){productKey=k;productStatus.textContent=k?words()[k]:'';}
function translate(){document.querySelectorAll('[data-photo-text]').forEach(e=>e.textContent=words()[e.dataset.photoText]);say(photoKey);productSay(productKey);studioSay(studioKey);showQuality(qualityKeys);if($('pro-photo-lightbox').open)showPreview(previewMode,false);}
function setControls(){const freeze=saving||!!draft;form.querySelectorAll('input,textarea,select,button').forEach(e=>{if(e!==submit)e.disabled=freeze;});$('pro-studio-run').disabled=freeze||processing||studioBusy||!original;$('pro-studio-style').disabled=freeze||processing||studioBusy;$('pro-studio-edge').disabled=freeze||processing||studioBusy;for(const id of ['pro-studio-auto','pro-studio-angle','pro-studio-reset-angle'])$(id).disabled=freeze||processing||studioBusy;$('pro-photo-use-studio').disabled=freeze||studioBusy||!studio;submit.disabled=saving||processing||studioBusy||!!(original&&!chosen);submit.textContent=saving?words().saving:t('prod.submit');}
function resetPhoto(){resetStudio();generation++;processing=false;original=enhanced=chosen=null;for(const u of urls)URL.revokeObjectURL(u);urls=[];for(const id of ['pro-photo-original','pro-photo-enhanced','pro-photo-chosen'])$(id).removeAttribute('src');camera.value=gallery.value='';compare.hidden=approved.hidden=$('pro-photo-clear').hidden=true;say('');}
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
 finally{if(bitmap&&typeof bitmap.close==='function')bitmap.close();if(sourceURL)URL.revokeObjectURL(sourceURL);if(canvas){canvas.width=canvas.height=1;}if(token===generation){processing=false;setControls();if(original&&active())void runStudio();}}
}
function choose(which){if(!active()||saving||draft||!original||!enhanced)return;if(which==='studio'&&!studio)return;chosen=which==='studio'?studio:which==='original'?original:enhanced;$('pro-photo-chosen').src=$(which==='studio'?'pro-photo-studio':which==='original'?'pro-photo-original':'pro-photo-enhanced').src;approved.hidden=false;say('');setControls();}

function studioSay(k){studioKey=k;$('pro-studio-status').textContent=k?words()[k]:'';}
function stopWorker(){if(studioWorker)studioWorker.terminate();studioWorker=null;if(studioRequest){const req=studioRequest;studioRequest=null;clearTimeout(req.timer);req.reject(Error('cancelled'));}}
function resetStudio(){studioVersion++;showQuality([]);$('pro-studio-angle').value='0';$('pro-studio-angle-output').textContent='0°';stopWorker();studio=null;studioMask=null;studioBusy=false;$('pro-studio-result').hidden=true;$('pro-photo-studio').removeAttribute('src');studioSay('');const box=$('pro-photo-lightbox');if(box.open)box.close();$('pro-lightbox-image').removeAttribute('src');$('pro-lightbox-before').removeAttribute('src');}
function getWorker(){if(studioWorker)return studioWorker;studioWorker=new Worker(new URL('studio-worker.js?v=2',location.href));return studioWorker;}
async function pixelsFor(blob){const image=new Image(),url=URL.createObjectURL(blob);try{image.src=url;await image.decode();const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;c.getContext('2d',{willReadFrequently:true}).drawImage(image,0,0);return c;}finally{URL.revokeObjectURL(url);}}
async function getMask(source){const w=getWorker(),c=document.createElement('canvas');c.width=c.height=320;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(source,0,0,320,320);const pixels=ctx.getImageData(0,0,320,320).data;return new Promise((resolve,reject)=>{const id=studioVersion;const timer=setTimeout(()=>{studioRequest=null;stopWorker();reject(Error('timeout'));},120000);studioRequest={timer,reject};w.onmessage=e=>{if(e.data.id!==id)return;if(e.data.type==='progress'){studioSay('studioWorking');return;}clearTimeout(timer);studioRequest=null;if(e.data.type==='mask')resolve(new Float32Array(e.data.mask));else{stopWorker();reject(Error(['runtime','download','integrity','initialize','inference'].includes(e.data.stage)?e.data.stage:'inference'));}};w.onerror=()=>{clearTimeout(timer);studioRequest=null;stopWorker();reject(Error('worker'));};w.postMessage({id,pixels:pixels.buffer},[pixels.buffer]);});}
function largestIsland(binary){
 const w=320,n=w*w,seen=new Uint8Array(n),queue=new Int32Array(n);let best=new Int32Array(0);
 for(let i=0;i<n;i++){if(!binary[i]||seen[i])continue;let head=0,tail=0;seen[i]=1;queue[tail++]=i;
 while(head<tail){const p=queue[head++],x=p%w,y=(p/w)|0;for(const q of [x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<w-1?p+w:-1])if(q>=0&&binary[q]&&!seen[q]){seen[q]=1;queue[tail++]=q;}}if(tail>best.length)best=queue.slice(0,tail);}
 const out=new Uint8Array(n);for(const p of best)out[p]=1;return out;
}
function refineMask(mask,clean){
 const w=320,n=w*w;if(mask.length!==n)throw Error('mask');const original=largestIsland(Uint8Array.from(mask,v=>v>=(clean?.68:.48)?1:0));let core=original;
 if(clean){const e=new Uint8Array(n),d=new Uint8Array(n),r=2;
 for(let y=r;y<w-r;y++)for(let x=r;x<w-r;x++){const i=y*w+x;if(!original[i])continue;let ok=true;for(let dy=-r;dy<=r&&ok;dy++)for(let dx=-r;dx<=r;dx++)if(dx*dx+dy*dy<=r*r&&!original[i+dy*w+dx]){ok=false;break;}if(ok)e[i]=1;}
 for(let y=r;y<w-r;y++)for(let x=r;x<w-r;x++){const i=y*w+x;if(e[i])for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if(dx*dx+dy*dy<=r*r)d[i+dy*w+dx]=1;}
 const main=largestIsland(d);let a=0,b=0;for(let i=0;i<n;i++){a+=original[i];b+=main[i];}if(b>=a*.82)core=main;}
 const result=new Float32Array(n);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){const i=y*w+x;if(core[i]){result[i]=Math.max(clean?.84:.72,mask[i]);continue;}let near=false;for(let dy=-1;dy<=1&&!near;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx>=0&&xx<w&&yy>=0&&yy<w&&core[yy*w+xx]){near=true;break;}}if(near)result[i]=Math.min(.44,Math.max(0,(mask[i]-(clean?.45:.22))*1.35));}
 return result;
}
// V3: preserve packaging pixels; estimate only conservative roll corrections.
function estimateRoll(mask,b,w,h){
 const rows=[],height=b.maxY-b.minY+1,width=b.maxX-b.minX+1;
 if(height*h<width*w*.85)return 0;
 for(let y=Math.ceil(b.minY+height*.12);y<=b.maxY-height*.12;y+=2){let l=320,r=-1;for(let x=b.minX;x<=b.maxX;x++)if(mask[y*320+x]>.7){l=Math.min(l,x);r=Math.max(r,x);}if(r-l>=width*.40)rows.push({x:(l+r)/2*w/320,y:y*h/320});}
 if(rows.length<12)return 0;
 function fit(a){const mx=a.reduce((s,p)=>s+p.x,0)/a.length,my=a.reduce((s,p)=>s+p.y,0)/a.length;let xy=0,yy=0,xx=0;for(const p of a){xy+=(p.x-mx)*(p.y-my);yy+=(p.y-my)**2;xx+=(p.x-mx)**2;}return {s:xy/Math.max(yy,1e-6),r:xy*xy/Math.max(yy*xx,1e-6)};}
 const all=fit(rows),a=fit(rows.slice(0,Math.ceil(rows.length*.65))),z=fit(rows.slice(Math.floor(rows.length*.35)));
 const deg=Math.atan(all.s)*180/Math.PI;
 if(Math.abs(deg)<1||Math.abs(deg)>14||all.r<.68||Math.abs(a.s-z.s)>.16)return 0;
 return Math.round(deg*10)/10;
}
function smoothMatte(mask){
 const out=new Float32Array(mask.length),w=320;
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){const i=y*w+x,v=mask[i];let sum=0,weight=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||xx>=w||yy<0||yy>=w)continue;const k=(dx===0?2:1)*(dy===0?2:1);sum+=mask[yy*w+xx]*k;weight+=k;}const avg=sum/weight;out[i]=v>=.84&&avg>.72?1:clamp((v*.63+avg*.37-.10)/.75,0,1);}
 return out;
}
function polishSubject(image,w,h){
 const a=image.data;let count=0,total=0;for(let i=0;i<a.length;i+=4)if(a[i+3]>235){total+=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];count++;}
 const mean=count?total/count:145,lift=clamp((152-mean)*.25,-6,19);
 for(let i=0;i<a.length;i+=4){if(a[i+3]<1)continue;const l=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];const light=lift*(1-l/255)*.86+4*Math.sin(Math.PI*l/255);for(let k=0;k<3;k++){const v=a[i+k];a[i+k]=clamp(v+light+(v-l)*.024,0,255);}}
 // Sharpen only opaque interior pixels, not the cutout edge; preserve color and type.
 const copy=new Uint8ClampedArray(a);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const p=(y*w+x)*4,neighbors=[p-4,p+4,p-w*4,p+w*4];if(copy[p+3]<245||neighbors.some(q=>copy[q+3]<245))continue;const lum=q=>.2126*copy[q]+.7152*copy[q+1]+.0722*copy[q+2],l=lum(p),delta=l-neighbors.reduce((s,q)=>s+lum(q),0)/4;if(Math.abs(delta)<2.2)continue;const boost=clamp(delta*.25,-11,11);for(let k=0;k<3;k++)a[p+k]=clamp(copy[p+k]+boost,0,255);}
 return image;
}
function maskBounds(mask){let minX=320,minY=320,maxX=-1,maxY=-1,count=0;for(let y=0;y<320;y++)for(let x=0;x<320;x++){if(mask[y*320+x]>.48){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);count++;}}if(count<320*320*.015||count>320*320*.90||maxX-minX<18||maxY-minY<18)throw Error('mask');return {minX,minY,maxX,maxY};}

function projectedBounds(mask,w,h,deg){
 const rad=deg*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity,footX=0,footN=0,footMin=Infinity,footMax=-Infinity;
 const project=(x,y)=>{const px=(x+.5)/320*w-w/2,py=(y+.5)/320*h-h/2;return [px*cs-py*sn,px*sn+py*cs];};
 for(let y=0;y<320;y++)for(let x=0;x<320;x++)if(mask[y*320+x]>.48){const [a,b]=project(x,y);minX=Math.min(minX,a);maxX=Math.max(maxX,a);minY=Math.min(minY,b);maxY=Math.max(maxY,b);}
 if(!Number.isFinite(minX)||maxX-minX<1||maxY-minY<1)throw Error('mask');
 const band=Math.max(w,h)*.019;
 for(let y=0;y<320;y++)for(let x=0;x<320;x++)if(mask[y*320+x]>.48){const [a,b]=project(x,y);if(b>=maxY-band){footX+=a;footN++;footMin=Math.min(footMin,a);footMax=Math.max(footMax,a);}}
 const margin=Math.max(w,h)/320;
 return {minX:minX-margin,minY:minY-margin,maxX:maxX+margin,maxY:maxY+margin,bottom:maxY+margin*.5,footX:footN?footX/footN:(minX+maxX)/2,footWidth:footN?footMax-footMin+margin:maxX-minX};
}
function ellipseLight(c,x,y,rx,ry,opacity,color='65,42,25'){c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba('+color+','+opacity+')');g.addColorStop(.45,'rgba('+color+','+(opacity*.48)+')');g.addColorStop(1,'rgba('+color+',0)');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore();}
function qualityFlags(raw,mask,b,w,h){const flags=[];if((b.maxX-b.minX+1)*w/320<300||(b.maxY-b.minY+1)*h/320<300)flags.push('qualitySmall');if(b.minX<=2||b.minY<=2||b.maxX>=317||b.maxY>=317)flags.push('qualityCrop');let high=0,kept=0;for(let i=0;i<raw.length;i++){if(raw[i]>.68)high++;if(mask[i]>.48)kept++;}if(high&&kept/high<.82)flags.push('qualityEdges');return flags;}
async function composeStudio(source,rawMask,style){
 const mask=refineMask(rawMask,$('pro-studio-edge').checked),bounds=maskBounds(mask),w=source.width,h=source.height;
 const auto=$('pro-studio-auto').checked?estimateRoll(mask,bounds,w,h):0,manual=clamp(Number($('pro-studio-angle').value)||0,-20,20),angle=clamp(auto+manual,-25,25);
 $('pro-studio-angle-output').textContent=(angle>=0?'+':'')+angle.toFixed(1)+'°';
 const projected=projectedBounds(mask,w,h,angle),flags=qualityFlags(rawMask,mask,bounds,w,h);
 const matte=document.createElement('canvas'),fg=document.createElement('canvas'),out=document.createElement('canvas');
 try{
 matte.width=matte.height=320;const m=matte.getContext('2d'),d=m.createImageData(320,320),alpha=smoothMatte(mask);for(let i=0;i<mask.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=255;d.data[i*4+3]=Math.round(alpha[i]*255);}m.putImageData(d,0,0);
 fg.width=w;fg.height=h;const fc=fg.getContext('2d',{willReadFrequently:true});fc.drawImage(source,0,0);fc.globalCompositeOperation='destination-in';fc.imageSmoothingQuality='high';fc.drawImage(matte,0,0,w,h);fc.globalCompositeOperation='source-over';fc.putImageData(polishSubject(fc.getImageData(0,0,w,h),w,h),0,0);
 const size=1600;out.width=out.height=size;const c=out.getContext('2d',{alpha:false});c.scale(size/1200,size/1200);
 const palettes={cream:['#fffdf9','#e9dfcf','#c4ad8f','#f3e9d9','#d6c2a7'],white:['#ffffff','#f0f2f3','#cbd0d4','#fafafa','#d8dde0'],rose:['#fff9f7','#ecdcd4','#c9a79a','#f7e9e2','#dec2b7'],podium:['#fffdf6','#e5d6be','#bda17e','#f3e7d1','#bda582'],soft:['#fffdfb','#e9e6e0','#a99d90','#f7f2ea','#c5b5a2'],gold:['#fff8e7','#ead8b6','#b18e57','#f7e7c4','#b99963']};
 const p=palettes[style]||palettes.cream;
 const bg=c.createLinearGradient(0,0,1200,1140);bg.addColorStop(0,p[0]);bg.addColorStop(.52,p[1]);bg.addColorStop(1,p[2]);c.fillStyle=bg;c.fillRect(0,0,1200,1200);
 ellipseLight(c,330,220,800,720,.65,'255,255,255');ellipseLight(c,1140,400,420,640,.12,'105,76,43');
 if(style==='soft'||style==='gold'){c.save();c.translate(240,285);c.rotate(-.38);const beam=c.createLinearGradient(-160,0,290,0);beam.addColorStop(0,'rgba(255,255,255,0)');beam.addColorStop(.45,'rgba(255,255,255,.24)');beam.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=beam;c.fillRect(-160,-650,450,1600);c.restore();}
 const floor=c.createLinearGradient(0,770,0,1200);floor.addColorStop(0,'rgba(255,255,255,0)');floor.addColorStop(.45,'rgba(255,255,255,.12)');floor.addColorStop(1,'rgba(255,255,255,.38)');c.fillStyle=floor;c.fillRect(0,770,1200,430);
 let bottom=965;
 if(style==='podium'||style==='gold'){
 bottom=912;ellipseLight(c,630,1097,490,75,.21);
 const side=c.createLinearGradient(170,0,1030,0);side.addColorStop(0,p[4]);side.addColorStop(.22,p[3]);side.addColorStop(.68,p[4]);side.addColorStop(1,p[2]);c.fillStyle=side;c.beginPath();c.moveTo(184,920);c.lineTo(184,1050);c.ellipse(600,1050,416,62,0,Math.PI,0,true);c.lineTo(1016,920);c.closePath();c.fill();
 const top=c.createLinearGradient(184,855,1016,970);top.addColorStop(0,p[0]);top.addColorStop(1,p[3]);c.fillStyle=top;c.beginPath();c.ellipse(600,920,416,67,0,0,Math.PI*2);c.fill();c.strokeStyle='rgba(255,255,255,.46)';c.lineWidth=1.5;c.stroke();
 }
 const bw=projected.maxX-projected.minX,bh=projected.maxY-projected.minY,scale=Math.min(840/bw,820/bh),dw=bw*scale;
 const tx=600-(projected.minX+projected.maxX)/2*scale,ty=bottom-projected.bottom*scale,footX=tx+projected.footX*scale,footWidth=Math.max(25,projected.footWidth*scale);
 ellipseLight(c,footX+Math.min(85,dw*.12),bottom+13,Math.max(100,dw*.60),style==='podium'||style==='gold'?33:49,.19);
 ellipseLight(c,footX,bottom+1,Math.max(24,footWidth*.58),Math.max(6,Math.min(16,footWidth*.055)),.46);
 c.save();c.translate(tx,ty);c.scale(scale,scale);c.rotate(angle*Math.PI/180);c.imageSmoothingQuality='high';c.drawImage(fg,-w/2,-h/2,w,h);c.restore();
 let blob=await toJpeg(out,.94);for(const q of [.85,.75,.65]){if(blob.size<=2097152)break;blob=await toJpeg(out,q);}if(blob.size>2097152)throw Error('size');return {blob,flags};
 }finally{fg.width=fg.height=matte.width=matte.height=out.width=out.height=1;}
}
async function runStudio(){
 if(!active()||!original||studioBusy||saving||draft)return;
 const token=++studioVersion,sourceBlob=original;studioBusy=true;
 if(chosen===studio){chosen=null;approved.hidden=true;}
 studio=null;showQuality([]);$('pro-studio-result').hidden=true;studioSay(studioMask?'studioWorking':'studioLoading');setControls();
 let source;
 try{source=await pixelsFor(sourceBlob);if(token!==studioVersion||!active())return;const mask=studioMask||await getMask(source);if(token!==studioVersion||!active())return;studioMask=mask;studioSay('studioWorking');const result=await composeStudio(source,mask,$('pro-studio-style').value),blob=result.blob;if(token!==studioVersion||!active())return;studio=blob;$('pro-photo-studio').src=previewURL(blob);$('pro-studio-result').hidden=false;studioSay('studioReady');showQuality(result.flags);}
 catch(err){if(token===studioVersion&&active())studioSay(err?.message==='mask'?'studioMask':(['runtime','download','integrity','initialize','inference','worker','timeout'].includes(err?.message)?'studio_'+err.message:'studioError'));}
 finally{if(source){source.width=source.height=1;}if(token===studioVersion){studioBusy=false;setControls();}}
}
const box=$('pro-photo-lightbox'),scaleInput=$('pro-lightbox-scale'),view=$('pro-lightbox-scroll'),large=$('pro-lightbox-image');
function resizePreview(){if(!box.open)return;const ratio=Number(scaleInput.value)/100,split=previewMode==='compare';const width=Math.max(1,(view.clientWidth-(split?8:0))/(split?2:1)*ratio);for(const el of [large,$('pro-lightbox-before')]){el.style.width=width+'px';el.style.height='auto';el.style.maxHeight=ratio===1?view.clientHeight+'px':'none';}}
function showPreview(mode,reset=true){
 const split=mode==='compare',id=split||mode==='studio'?'pro-photo-studio':mode==='enhanced'?'pro-photo-enhanced':'pro-photo-original',src=$(id).getAttribute('src');if(!src)return;
 previewMode=mode;large.src=src;const before=$('pro-lightbox-before');before.hidden=!split;if(split)before.src=$('pro-photo-original').src;else before.removeAttribute('src');view.classList.toggle('pro-compare-view',split);
 $('pro-lightbox-title').textContent=words()[split?'compareFull':mode==='studio'?'studioResult':mode];box.querySelectorAll('[data-preview]').forEach(b=>{b.hidden=['studio','compare'].includes(b.dataset.preview)&&!studio;b.setAttribute('aria-pressed',String(b.dataset.preview===mode));});if(reset){scaleInput.value='100';view.scrollTop=view.scrollLeft=0;}if(!box.open)box.showModal();requestAnimationFrame(resizePreview);}
for(const mode of ['original','enhanced','studio']){const el=$(mode==='studio'?'pro-photo-studio':'pro-photo-'+mode);el.tabIndex=0;el.setAttribute('role','button');el.addEventListener('click',()=>showPreview(mode));el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPreview(mode);}});}
$('pro-photo-chosen').addEventListener('click',()=>showPreview(chosen===studio?'studio':chosen===enhanced?'enhanced':'original'));
box.querySelectorAll('[data-preview]').forEach(b=>b.addEventListener('click',()=>showPreview(b.dataset.preview)));
$('pro-lightbox-close').addEventListener('click',()=>box.close());scaleInput.addEventListener('input',resizePreview);window.addEventListener('resize',resizePreview);
$('pro-studio-run').addEventListener('click',()=>void runStudio());$('pro-studio-style').addEventListener('change',()=>void runStudio());$('pro-studio-edge').addEventListener('change',()=>void runStudio());$('pro-studio-auto').addEventListener('change',()=>void runStudio());$('pro-studio-angle').addEventListener('change',()=>void runStudio());$('pro-studio-reset-angle').addEventListener('click',()=>{$('pro-studio-angle').value='0';void runStudio();});$('pro-photo-use-studio').addEventListener('click',()=>choose('studio'));$('pro-open-comparison').addEventListener('click',()=>showPreview('compare'));

$('pro-photo-camera').addEventListener('click',()=>camera.click());$('pro-photo-gallery').addEventListener('click',()=>gallery.click());
for(const input of [camera,gallery])input.addEventListener('change',()=>{const file=input.files?.[0];input.value='';if(file)void prepare(file);});
$('pro-photo-use-enhanced').addEventListener('click',()=>choose('enhanced'));$('pro-photo-use-original').addEventListener('click',()=>choose('original'));$('pro-photo-clear').addEventListener('click',()=>{if(!saving&&!draft){resetPhoto();setControls();}});
form.addEventListener('reset',()=>{if(!saving){draft=null;resetPhoto();productSay('');setControls();}});
window.handleProProduct=async function(e){
 e.preventDefault();if(!active()||saving||processing||studioBusy||!form.reportValidity())return;if(original&&!chosen){say('choose');return;}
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
  draft=null;resetPhoto();form.reset();window.ProLive?.markClean('products');productSay('saved');showToast(words().saved);
 }catch(err){if(same())productSay(err?.message==='auth'?'auth':'retry');}
 finally{if(epoch===adminEpoch){saving=false;setControls();}}
};
new MutationObserver(()=>{if(!active()){draft=null;saving=false;resetPhoto();form.reset();productSay('');setControls();}}).observe(panel,{attributes:true,attributeFilter:['hidden','class']});
new MutationObserver(()=>{translate();setControls();}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});translate();setControls();
})();