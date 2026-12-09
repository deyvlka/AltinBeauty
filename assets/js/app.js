/* =====================================================================
   APP — UI rendering & event handlers.
   Depends on: SITE_CONFIG (config.js), I18N (i18n.js), DB (data.js), Notify (notify.js)
   Functions referenced from onclick="" in index.html are global on purpose.
   ===================================================================== */
const CFG = window.SITE_CONFIG;
const PRO_MODE=document.documentElement.dataset.app==='pro';
const PUBLIC_MODE=document.documentElement.dataset.app==='customer';
let proReady=false;
const LOCALES = { he: 'he-IL', en: 'en-GB', tr: 'tr-TR' };
const { toISODate } = window.DBUtils;

let lang = detectLang();
let settings = { ...CFG.schedule };
let products = [];
let bookedSlots = [];
let availabilityDate = null;
let availabilityRequest = 0;
let availabilityLoading = false;
let publicBookingSubmitting=false, publicSlotsAt=0, publicSlotMarkup=null;
const PUBLIC_SLOT_REFRESH_MS=5000, PUBLIC_METADATA_REFRESH_MS=30000, PUBLIC_SLOT_MAX_AGE_MS=25000;
let initialCalendarReady = false;
let settingsReady = false;
let selectedServiceIds = [];
const originalServiceMetadata=new Map(CFG.services.map(s=>[s.id,s]));
let catalogReady=PRO_MODE||DB.mode!=='supabase',catalogFailed=false;
const catalogMessage=()=>({tr:'Hizmet listesi güncellendi. Lütfen hizmet ve saati yeniden kontrol edin.',en:'The service list changed. Please review your service and time again.',he:'רשימת הטיפולים עודכנה. יש לבדוק שוב את הטיפול והשעה.'}[lang]);
async function readPublicCatalog(){
    const {data,error}=await DB.sb.from('services').select('id,name,duration,price,icon,active').eq('active',true).order('created_at').order('id');
    if(error||!Array.isArray(data))throw error||Error('CATALOG_UNAVAILABLE');
    const order=new Map([...originalServiceMetadata.keys()].map((id,i)=>[id,i]));
    return data.filter(x=>x.id!=='__manual__').map(x=>({...originalServiceMetadata.get(x.id),...x,price:Number(x.price),duration:Number(x.duration)})).sort((a,b)=>(order.get(a.id)??999)-(order.get(b.id)??999));
}
function applyPublicCatalog(items){CFG.services=items;selectedServiceIds=selectedServiceIds.filter(id=>items.some(s=>s.id===id));catalogReady=true;catalogFailed=false;}
async function refreshPublicCatalog(){if(PRO_MODE||DB.mode!=='supabase')return;applyPublicCatalog(await readPublicCatalog());}

let electrolysisRegions=1;
function setElectrolysisRegions(n){electrolysisRegions=Number(n);renderBookingSection();}
async function setNeedlePaid(el){try{const {error}=await DB.sb.rpc('admin_set_needle_paid',{p_phone:el.dataset.phone,p_paid:el.checked});if(error)throw error;await renderAdminDashboard();}catch(e){el.checked=!el.checked;showToast(t('toast.error'),'error');}}
async function setCustomerMarketing(el){
    const epoch=adminEpoch;
    if(currentView!=='admin'||DB.mode!=='supabase'||el.disabled)return;
    const allowed=el.dataset.allowed==='true';
    if(!confirm(t(allowed?'crm.confirmMarketingOn':'crm.confirmMarketingOff')))return;
    el.disabled=true;
    try{
        if(!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')throw Error();
        const {data,error}=await DB.sb.rpc('admin_set_customer_marketing',{p_phone:el.dataset.phone,p_allowed:allowed});
        if(error||data?.allowed!==allowed)throw Error();
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('crm.marketingUpdated'));
        await renderAdminDashboard();
    }catch{
        if(epoch!==adminEpoch||currentView!=='admin')return;
        el.disabled=false;showToast(t('toast.error'),'error');
    }
}
const waxIds = ['wax-legs','wax-arms','wax-bikini','wax-back','wax-chest'];
function combineServices(items,regions=1){
    if(!items.length)return null;
    const sorted=[...items].sort((a,b)=>a.id.localeCompare(b.id));
    const factor=x=>x.id==='electrolysis'?regions:1;
    const allWax=waxIds.every(id=>items.some(x=>x.id===id));
    const duration=items.reduce((n,x)=>n+Number(x.duration)*factor(x),0)-(allWax?items.filter(x=>waxIds.includes(x.id)).reduce((n,x)=>n+Number(x.duration),0)-60:0);
    return {...items[0],name:Object.fromEntries(['tr','he','en'].map(l=>[l,sorted.map(x=>x.name[l]+(x.id==='electrolysis'?' × '+regions:'')).join(' + ')])),price:items.reduce((n,x)=>n+Math.round(Number(x.price)*100)*factor(x),0)/100,duration,sessions:items.some(x=>x.sessions),hasElectrolysis:items.some(x=>x.id==='electrolysis')};
}
function selectedBookingService(){return combineServices(selectedServiceIds.map(serviceById).filter(Boolean),electrolysisRegions);}

let selectedDate = PUBLIC_MODE?publicToday():toISODate(new Date());
let selectedTime = null;
let showAllBookingTimes = false;
let cart = [];
let currentView = 'customer';
let adminData = { appointments: [], customers: [], orders: [] };
let adminEpoch = 0, adminRenderGeneration = 0;
let proDashboardPaintKeys={},proCampaignLoadedAt=0,proDashboardLoaded=false;
function proInitialDashboardRead(){return Promise.all([DB.getAppointments(),DB.getCustomers(),DB.getOrders(),Promise.resolve(null)]).then(value=>({value}),error=>({error}));}
function setProStatsLoading(){if(!PRO_MODE||proDashboardLoaded)return;const root=document.getElementById('pro-stats');if(!root)return;root.classList.add('pro-stats-loading');root.setAttribute('aria-busy','true');const label=({tr:'Yükleniyor…',he:'טוען…',en:'Loading…'})[lang]||'Loading…';for(const id of ['stat-appointments','stat-customers','stat-orders','stat-revenue'])document.getElementById(id).textContent=label;}
function clearAdminData() {
    adminEpoch++;
    adminRenderGeneration++;
    if(PRO_MODE){window.ProFast?.reset();proDashboardPaintKeys={};proCampaignLoadedAt=0;proDashboardLoaded=false;}
    const cancelDialog=document.getElementById('appointment-cancel-dialog');
    if(cancelDialog?.open)cancelDialog.close();
    adminData = { appointments: [], customers: [], orders: [] };
    campaignDraftPreview = null;
    manualReset();
    for (const id of ['admin-appointments-tbody','admin-customers-tbody','admin-orders-list','system-health-data','campaign-history','campaign-preview','campaign-cost','integration-status','stat-appointments','stat-customers','stat-customers-sub','stat-orders','stat-revenue']) {
        document.getElementById(id)?.replaceChildren();
    }
    const save=document.getElementById('campaign-save');
    if(save)save.disabled=true;
    for(const id of ['campaign-title','campaign-message','campaign-expiry']) {
        const field=document.getElementById(id);
        if(field)field.value='';
    }
    closeWhatsAppModal();
    for(const id of ['wa-modal-message','wa-modal-footer','wa-modal-title','wa-direct-label']) document.getElementById(id)?.replaceChildren();
    document.getElementById('wa-direct-link')?.removeAttribute('href');
}

/* ------------------------------ HELPERS ------------------------------ */
function detectLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (fromUrl && CFG.languages.includes(fromUrl)) return fromUrl;
    try {
        const saved = localStorage.getItem(PRO_MODE?'altin_pro_lang':'aura_lang');
        if (saved && CFG.languages.includes(saved)) return saved;
    } catch (e) {}
    return PRO_MODE?'tr':CFG.defaultLang;
}

function tl(lng, key, vars = {}) {
    const dict = window.I18N[lng] || {};
    const s = dict[key] ?? window.I18N[CFG.defaultLang][key] ?? window.I18N.en[key] ?? key;
    return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}
const t = (key, vars) => tl(lang, key, vars);

// Pick the right language from a { he, en, tr } object
function L(obj, lng = lang) {
    if (obj == null) return '';
    if (typeof obj === 'string') return obj;
    return obj[lng] || obj[CFG.defaultLang] || obj.en || Object.values(obj)[0] || '';
}

function rateLimitMessage() {
    return ({tr:'Çok fazla işlem yapıldı. Lütfen daha sonra tekrar deneyin veya bizimle iletişime geçin.',en:'Too many requests. Please try again later or contact us.',he:'בוצעו יותר מדי פעולות. אנא נסו שוב מאוחר יותר או צרו איתנו קשר.'})[lang] || 'Too many requests. Please try again later.';
}
function isRateLimited(err) { return /\bRATE_LIMITED\b/.test(String(err?.message || '')); }

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function money(n, lng = lang) { return `${Number(n || 0).toLocaleString(LOCALES[lng])} ${CFG.currency}`; }

function parseISODate(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function fmtDate(iso, opts, lng = lang) { return parseISODate(iso).toLocaleDateString(LOCALES[lng], opts); }
const pad = n => String(n).padStart(2, '0');
const hhmm = mins => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

function weekdayName(idx, style = 'long') {
    const ref = new Date(2024, 0, 7 + idx); // 7 Jan 2024 was a Sunday
    return ref.toLocaleDateString(LOCALES[lang], { weekday: style });
}

function serviceById(id) { return CFG.services.find(s => s.id === id); }
function brand(lng = lang) { return L(CFG.business.name, lng); }

/* ------------------------------ TOASTS ------------------------------- */
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    const bgClass = type === 'error' ? 'bg-rose-600 text-white' : 'bg-charcoal text-white';
    const icon = type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check text-emerald-400';
    toast.className = `${bgClass} px-4 py-3 rounded-2xl shadow-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 pointer-events-auto fade-in`;
    toast.innerHTML = `<i class="fa-solid ${icon}"></i><span>${esc(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

/* ---------------------------- LANGUAGE ------------------------------- */
function setLang(l) {
    if (!CFG.languages.includes(l)) return;
    lang = l;
    try { localStorage.setItem(PRO_MODE?'altin_pro_lang':'aura_lang', l); } catch (e) {}
    applyStaticTranslations();
    renderAll();
}

function applyStaticTranslations() {
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'he' ? 'rtl' : 'ltr';

    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });

    document.title = PRO_MODE?'Altin Beauty Pro':t('meta.title', { brand: brand() });
    const md = document.querySelector('meta[name="description"]');
    if (md&&!PRO_MODE) md.content = t('meta.description');

    document.querySelectorAll('.lang-btn').forEach(b => b.classList.toggle('active', b.dataset.lang === lang));

    // Business details
    const B = CFG.business;
    const setBiz = (key, val) => document.querySelectorAll(`[data-biz="${key}"]`).forEach(el => { el.textContent = val; });
    setBiz('name', brand());
    setBiz('tagline', L(B.tagline));
    setBiz('specialist', B.specialist.name);
    setBiz('experience', L(B.specialist.experience));
    setBiz('area', L(B.area));
    setBiz('address', L(B.address));
    setBiz('about', L(B.about));
    setBiz('phone', B.phone);
    setBiz('whatsapp', B.whatsapp);
    setBiz('email', B.email);
    document.querySelectorAll('[data-biz="phone"]').forEach(a => { a.href = `tel:${B.phone.replace(/[^\d+]/g, '')}`; });
    document.querySelectorAll('[data-biz="whatsapp"]').forEach(a => { a.href = `https://wa.me/${Notify.toE164(B.whatsapp)}`; });
    document.querySelectorAll('[data-biz="email"]').forEach(a => { a.href = `mailto:${B.email}`; });
    if (B.instagram) {
        document.getElementById('instagram-row')?.classList.remove('hidden');
        document.querySelectorAll('[data-biz="instagram"]').forEach(a => { a.href = B.instagram; });
    }
    const footerYear=document.getElementById('footer-year');if(footerYear)footerYear.textContent=new Date().getFullYear();

    // Admin strings with variables
    if(document.getElementById('admin-welcome'))document.getElementById('admin-welcome').textContent = t('admin.welcome', { name: B.specialist.firstName || B.specialist.name });
    if(document.getElementById('auto-reminder-label'))document.getElementById('auto-reminder-label').textContent = t('apt.autoReminder', { time: CFG.reminderTime });
    if(document.getElementById('campaign-message-label'))document.getElementById('campaign-message-label').textContent = t('campaign.offer');
    if(document.getElementById('new-prod-price-label'))document.getElementById('new-prod-price-label').textContent = t('prod.price', { cur: CFG.currency });
    
    
}

function renderAll() {
    if(PRO_MODE){if(currentView==='admin')void renderAdminDashboard();return;}
    renderBookingSection();
    renderProducts();
    updateCartUI();
    if (currentView === 'admin') renderAdminDashboard();
}

/* --------------------------- VIEW SWITCH ----------------------------- */
async function switchMainTab(tab) {
    if(PUBLIC_MODE)return;
    if(PRO_MODE){
        if(tab!=='admin'||!proReady||DB.mode!=='supabase'||!(await DB.isAdmin())){proLock();return;}
        const epoch=adminEpoch;
        const initialData=proInitialDashboardRead();
        try{settings=await DB.getSettings();settingsReady=true;}catch{if(epoch===adminEpoch){proLock();showToast(t('pro.connectionError'),'error');}return;}
        if(epoch!==adminEpoch)return;
        currentView='admin';
        await renderAdminDashboard({initialData});
        if(epoch!==adminEpoch||currentView!=='admin')return;
        if(!proDashboardLoaded){proLock();return;}
        closeLoginModal();const panel=document.getElementById('admin-view');panel.hidden=false;panel.classList.remove('hidden');return;
    }
    if (tab === 'admin' && !(await DB.isAdmin())) { openLoginModal(); return; }
    if (tab === 'customer' && currentView === 'admin') clearAdminData();
    currentView = tab;
    const customerView = document.getElementById('customer-view');
    const adminView = document.getElementById('admin-view');
    const btnCust = document.getElementById('btn-view-customer');
    const btnAdmin = document.getElementById('btn-view-admin');
    const navLinks = document.getElementById('customer-nav-links');

    if (tab === 'customer') {
        customerView.classList.remove('hidden');
        adminView.classList.add('hidden');
        navLinks.classList.remove('hidden');
        btnCust.className = 'px-3 sm:px-4 py-1.5 rounded-full bg-charcoal text-white shadow-sm transition';
        btnAdmin.className = 'px-3 sm:px-4 py-1.5 rounded-full text-muted hover:text-charcoal transition flex items-center gap-1.5';
        await refreshBookedSlots();
        renderBookingSection();
        renderProducts();
    } else {
        customerView.classList.add('hidden');
        adminView.classList.remove('hidden');
        navLinks.classList.add('hidden');
        btnAdmin.className = 'px-3 sm:px-4 py-1.5 rounded-full bg-charcoal text-white shadow-sm transition flex items-center gap-1.5';
        btnCust.className = 'px-3 sm:px-4 py-1.5 rounded-full text-muted hover:text-charcoal transition';
        await renderAdminDashboard();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function refreshSystemHealth() {
 const epoch=adminEpoch;
 const isCurrent=()=>epoch===adminEpoch&&currentView==='admin';
 if(!isCurrent())return;
 const out=document.getElementById('system-health-data'); if(!out)return;
 if(!PRO_MODE)out.replaceChildren();
 try {
 if(!DB.sb || !(await DB.isAdmin()))throw Error();
 const [summary,historyResult]=await Promise.all([DB.sb.rpc('admin_system_summary'),DB.sb.rpc('admin_recent_technical_errors')]);const {data,error}=summary;if(error||!data)throw Error();
 if(!(await DB.isAdmin())||!isCurrent())return;out.replaceChildren();
 const fields=['accepted','failed','delivered','read','delivery_failed','email','checked_at'];
 const add=(label,value)=>{const row=document.createElement('div');row.className='rounded-xl bg-cream p-4';const a=document.createElement('div');a.className='text-xs text-muted';a.textContent=label;const b=document.createElement('div');b.className='font-semibold text-charcoal mt-1';b.textContent=String(value);row.append(a,b);out.append(row);};
 add(t('health.title'),t(data.healthy?'health.ok':'health.bad'));
 out.lastElementChild.lastElementChild.style.color=data.healthy?'#15803d':'#b91c1c';
 for(const k of ['database','whatsapp','email_health']){add(t('health.'+k),t(data[k]?'health.ok':'health.bad'));out.lastElementChild.lastElementChild.style.color=data[k]?'#15803d':'#b91c1c';}
 for(const k of fields){add(t('health.'+k),k==='checked_at'?new Date(data[k]).toLocaleString(document.documentElement.lang==='tr'?'tr-TR':document.documentElement.lang==='he'?'he-IL':'en-GB',{timeZone:'Asia/Jerusalem',hour12:false}):data[k]); if(['failed','delivery_failed'].includes(k))out.lastElementChild.lastElementChild.style.color=Number(data[k])>0?'#b91c1c':'#15803d';}
 const history=document.createElement('section');history.className='col-span-full rounded-xl border border-sand p-4 mt-2';out.append(history);
 const heading=document.createElement('h3');heading.className='font-semibold mb-3';heading.textContent=t('health.history');history.append(heading);
 try {
 const {data:events,error:historyError}=historyResult;if(historyError||!Array.isArray(events))throw Error();
 if(!(await DB.isAdmin())||!isCurrent())return;
 if(!events.length){const p=document.createElement('p');p.className='text-sm text-muted';p.textContent=t('health.empty');history.append(p);}
 for(const event of events){const row=document.createElement('div');row.className='border-t border-sand py-3 text-sm';const reason=document.createElement('div');reason.className='font-semibold text-red-700';reason.textContent=t('health.'+(event.reason==='delivery_failed'?'delivery_failed_reason':event.reason));const detail=document.createElement('div');detail.className='text-muted';detail.textContent=[t('health.'+(event.kind==='email'?'email_kind':event.kind)),new Date(event.event_at).toLocaleString(document.documentElement.lang==='tr'?'tr-TR':document.documentElement.lang==='he'?'he-IL':'en-GB',{timeZone:'Asia/Jerusalem',hour12:false}),event.error_code==null?'':t('health.code')+': '+event.error_code].filter(Boolean).join(' · ');row.append(reason,detail);history.append(row);}
 }catch{if(!isCurrent())return;const p=document.createElement('p');p.textContent=t('health.history_error');history.append(p);}
 }catch{if(isCurrent())out.textContent=t('health.error');}
}
function paintScheduleForm(){
    const root=document.getElementById('admin-days-checkboxes');if(!root)return;
    if(PRO_MODE&&root.children.length&&window.ProLive?.hasDirty('schedule'))return;
    const sig=lang+'|'+JSON.stringify(settings);
    if(PRO_MODE&&proDashboardPaintKeys.schedule===sig&&root.children.length)return;
    const hourOpts = sel => Array.from({length: 289},(_,i)=>i*5).map(m=>`<option value="${m}" ${m===sel?'selected':''}>${hhmm(m)}</option>`).join('');
    document.getElementById('admin-days-checkboxes').innerHTML = [0,1,2,3,4,5,6].map(idx=>`
      <div class="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-cream border border-roseGold/20">
        <label class="flex items-center gap-2 flex-1 min-w-[100px] text-xs font-semibold"><input type="checkbox" value="${idx}" class="schedule-day-cb rounded text-roseGold" ${settings.openDays.includes(idx)?'checked':''}><span>${esc(weekdayName(idx))}</span></label>
        <select aria-label="${esc(weekdayName(idx))} – start" id="day-start-${idx}" class="rounded-lg border border-roseGold/30 p-2 text-sm" dir="ltr">${hourOpts(dailyHours(idx).start)}</select>
        <span>–</span><select aria-label="${esc(weekdayName(idx))} – end" id="day-end-${idx}" class="rounded-lg border border-roseGold/30 p-2 text-sm" dir="ltr">${hourOpts(dailyHours(idx).end)}</select>
      </div>`).join('');
    if(PRO_MODE)proDashboardPaintKeys.schedule=sig;
}

function switchAdminSubTab(subtab) {
    if(subtab==='health') refreshSystemHealth();
    if(subtab==='appointments'&&(!PRO_MODE||document.getElementById('admin-view').dataset.screen==='new')){void ensureManualCatalog();}
    if(PRO_MODE&&subtab==='crm'&&document.getElementById('admin-view').dataset.screen==='campaign'&&(!proCampaignLoadedAt||Date.now()-proCampaignLoadedAt>20000)){void refreshProDashboard();}
    document.querySelectorAll('.admin-subtab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`admin-subtab-${subtab}`).classList.remove('hidden');
    if(PRO_MODE&&subtab==='schedule')paintScheduleForm();
    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.className = 'admin-subtab-btn px-5 py-2.5 rounded-t-xl font-semibold text-sm bg-white text-muted hover:text-charcoal transition whitespace-nowrap';
    });
    document.getElementById(`subtab-btn-${subtab}`).className = 'admin-subtab-btn px-5 py-2.5 rounded-t-xl font-semibold text-sm bg-charcoal text-white transition whitespace-nowrap';
}

/* ------------------------------ LOGIN -------------------------------- */
function proLock(){
    if(!PRO_MODE)return;
    if(currentView==='admin')clearAdminData();
    currentView='customer';const panel=document.getElementById('admin-view');panel.hidden=true;panel.classList.add('hidden');
    document.getElementById('login-modal').classList.remove('hidden');document.getElementById('login-password').value='';
}
function openLoginModal() {
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('login-modal').classList.remove('hidden');
    document.getElementById('login-email').focus();
}
function closeLoginModal() { document.getElementById('login-modal').classList.add('hidden'); }
async function handleAdminLogin(e) {
    e.preventDefault();
    if(PUBLIC_MODE||(PRO_MODE&&(!proReady||DB.mode!=='supabase')))return;
    const submit=PRO_MODE?document.getElementById('pro-login-submit'):null;
    if(submit?.disabled)return;if(submit)submit.disabled=true;
    try {
        await DB.login(document.getElementById('login-email').value.trim(), document.getElementById('login-password').value);
        document.getElementById('login-password').value = '';
        if(!PRO_MODE)closeLoginModal();
        await switchMainTab('admin');
    } catch (err) {
        document.getElementById('login-error').classList.remove('hidden');
    }finally{if(submit)submit.disabled=false;}
}
async function adminLogout() {
    if(PRO_MODE)proLock();else void switchMainTab('customer');
    try { await DB.logout(); }
    catch { showToast(t('toast.error'), 'error'); }
}

/* ----------------------------- BOOKING ------------------------------- */
async function refreshBookedSlots() {
    const date = selectedDate;
    const request = ++availabilityRequest;
    availabilityDate = null;
    availabilityLoading = true;
    renderTimeSlots();
    try {
        const slots = await DB.getBookedSlots(date);
        if (request !== availabilityRequest || date !== selectedDate) return;
        bookedSlots = slots;
        availabilityDate = date;
        if(PUBLIC_MODE)publicSlotsAt=Date.now();
    } catch (e) {
        if (request !== availabilityRequest) return;
        console.error(e);
        bookedSlots = [];
        selectedTime = null;
        if(PUBLIC_MODE)publicSlotsAt=0;
    } finally {
        if (request === availabilityRequest) availabilityLoading = false;
    }
}

// Hand-authored, service-specific vector emblems. No external image requests.
const AB_TREATMENT_EMBLEMS=Object.freeze({
  "classic": "<path d=\"M19 4c-7 2-11 8-11 15 0 8 5 13 12 16M20 4c5 4 9 7 9 12l3 6-5 1-1 5c-1 4-5 5-9 4\"/><path d=\"M17 17q4 3 8 0M22 26q2 1 4 0\"/><path d=\"M34 5l1.3 3.7L39 10l-3.7 1.3L34 15l-1.3-3.7L29 10l3.7-1.3Z\" fill=\"currentColor\" stroke=\"none\"/>",
  "plasma": "<path d=\"M8 32 26 14l5 5-18 18z\" fill=\"currentColor\" fill-opacity=\".16\"/><path d=\"m23 17 5 5M29 10l4-4m0 10 5-1m-9-9 1-4M12 7v8M8 11h8\"/><path d=\"m34 23 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z\" fill=\"currentColor\" stroke=\"none\"/>",
  "acupuncture": "<path d=\"M6 32q14-8 32 0M9 36q12-6 26 0M14 7l-2 22M23 5v22M32 7l2 22M12 8l4 .4M21 6h4M30 8l4-.4\"/><path d=\"M11 10l3 .3m7-2h4m6 2 3-.3\" stroke-width=\"3\"/>",
  "mesotherapy": "<path d=\"m11 31 15-15m-9 17 15-15-9-9L8 24zM22 8l5-5 12 12-5 5M30 6l5 5M8 24l-3 8 4 4 8-3M7 35l-4 5m18-26 4 4m-9 1 4 4\"/><path d=\"M32 30q-6 7-6 9a6 6 0 0 0 12 0q0-2-6-9Z\" fill=\"currentColor\" fill-opacity=\".24\"/>",
  "skin-tags": "<path d=\"M3 30q8-4 14 0t24 0M3 36q8-4 14 0t24 0M18 29c-4-3-2-6 0-7 5-4 11 3 5 7M36 5 24 20m8-17 5 4\"/><circle cx=\"23\" cy=\"21\" r=\"2\" fill=\"currentColor\"/><path d=\"M13 12v6m-3-3h6\"/>",
  "massage": "<ellipse cx=\"22\" cy=\"32\" rx=\"17\" ry=\"6\" fill=\"currentColor\" fill-opacity=\".18\"/><ellipse cx=\"22\" cy=\"23\" rx=\"12\" ry=\"5\" fill=\"currentColor\" fill-opacity=\".12\"/><ellipse cx=\"22\" cy=\"15\" rx=\"8\" ry=\"4\"/><path d=\"M9 6q-3 3 0 6M22 2q-3 3 0 6M35 6q-3 3 0 6\"/>",
  "brows": "<path d=\"M4 23Q14 6 38 17Q18 9 4 23Z\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M8 25q14-8 28-5M6 32q15-10 31-5\" stroke-dasharray=\"2 3\"/><path d=\"M22 4v6m-3-3h6\"/>",
  "brows-lip": "<path d=\"M5 15Q14 2 37 11Q18 6 5 15Z\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M7 30q9-11 15-4 6-7 15 4-15 15-30 0Z\" fill=\"currentColor\" fill-opacity=\".18\"/><path d=\"M7 30q15 4 30 0M34 17v6m-3-3h6\"/>",
  "nose-ears": "<path d=\"M12 6 9 18l-5 7 9 2q4 2 5-2M12 31q5 3 8-1M29 7c-9 0-10 9-6 15 3 4 1 10 6 12 6 2 9-4 9-10V15c0-5-4-8-9-8Z\"/><path d=\"M28 14c5-4 8 3 3 6-4 2-1 5-3 7\"/>",
  "threading": "<path d=\"M5 7 38 35M39 7 6 35M5 7q19 24 34 0M6 35q18-24 32 0\"/><circle cx=\"22\" cy=\"21\" r=\"3\" fill=\"currentColor\"/><path d=\"M13 39q9-5 18 0\"/>",
  "electrolysis": "<path d=\"m10 28 15-18 8 6-15 18z\" fill=\"currentColor\" fill-opacity=\".18\"/><path d=\"m24 11 5-7 8 6-5 7M14 30l-8 10M19 22l4 3\"/><path d=\"m31 23-4 8h6l-4 9 10-12h-6l3-5Z\" fill=\"currentColor\" stroke=\"none\"/>",
  "wax-legs": "<path d=\"M12 4h19l-4 14-1 9 6 12h-9l-5-11-1-9-3 10-1 10H5l3-16z\" fill=\"currentColor\" fill-opacity=\".13\"/><path d=\"m31 24 5 2m-4 4 6 2M7 10l-3 2\"/>",
  "wax-arms": "<path d=\"M8 4q8 0 11 8l3 12 13 4 5 6-4 5-16-6q-4-1-6-5L5 9Z\" fill=\"currentColor\" fill-opacity=\".15\"/><path d=\"m16 14 8-3m-6 8 8-3M32 10v8m-4-4h8\"/>",
  "wax-bikini": "<path d=\"M5 8q17 8 34 0l-3 13q-10 4-14 17-4-13-14-17z\" fill=\"currentColor\" fill-opacity=\".18\"/><path d=\"M6 12q16 9 32 0M13 21l9 11 9-11\"/>",
  "wax-back": "<path d=\"M13 5 8 10l-3 12 6 4 4-7v20h14V19l4 7 6-4-3-12-5-5-4 5H17Z\" fill=\"currentColor\" fill-opacity=\".12\"/><path d=\"M22 13v21m-7-18 5 3m9-3-5 3M17 28l3-2m7 2-3-2\"/>",
  "wax-chest": "<path d=\"M15 5q0 8-7 12l4 10-2 12h24l-2-12 4-10q-7-4-7-12M12 17q5 7 10 2 5 5 10-2M16 28q6 4 12 0\"/><circle cx=\"22\" cy=\"34\" r=\"1.4\" fill=\"currentColor\"/><path d=\"M38 4v8m-4-4h8\"/>",
  "cellulite": "<path d=\"M6 27q7-7 14-1t18 0M6 35q7-7 14-1t18 0\"/><rect x=\"8\" y=\"5\" width=\"12\" height=\"15\" rx=\"4\" fill=\"currentColor\" fill-opacity=\".18\"/><rect x=\"25\" y=\"5\" width=\"12\" height=\"15\" rx=\"4\" fill=\"currentColor\" fill-opacity=\".18\"/><path d=\"m23 17-4 7h5l-3 7 8-10h-5l3-4Z\" fill=\"currentColor\" stroke=\"none\"/>"
});
function treatmentEmblem(id){
    const artwork=Object.prototype.hasOwnProperty.call(AB_TREATMENT_EMBLEMS,id)?AB_TREATMENT_EMBLEMS[id]:'<path d="M22 5q-12 10 0 20 12-10 0-20ZM6 18q0 15 16 16 16-1 16-16-12 1-16 10-4-9-16-10Z"/>';
    return '<svg viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+artwork+'</svg>';
}
// Compact mobile catalogue; selected services always stay visible when collapsed.
let mobileServicesExpanded=false;
function mobileBookingTarget(hasService,hasTime){return !hasTime?'calendar':!hasService?'services':'details';}
function updateMobileServiceList(){
    if(!PUBLIC_MODE)return;
    const grid=document.getElementById('service-selection-grid'),btn=document.getElementById('ab-mobile-services-toggle'),label=document.getElementById('ab-mobile-services-toggle-label');
    if(!grid||!btn||!label)return;
    grid.classList.toggle('ab-show-all',mobileServicesExpanded);
    btn.setAttribute('aria-expanded',String(mobileServicesExpanded));
    label.textContent=t(mobileServicesExpanded?'booking.fewerServices':'booking.allServices',{n:CFG.services.length});
    const icon=btn.querySelector('i');if(icon)icon.className='fa-solid '+(mobileServicesExpanded?'fa-chevron-up':'fa-chevron-down');
}
function toggleMobileServices(){if(!PUBLIC_MODE)return;mobileServicesExpanded=!mobileServicesExpanded;updateMobileServiceList();}
function jumpMobileBooking(part){
    if(!PUBLIC_MODE)return;
    const id=({services:'ab-mobile-service-section',calendar:'ab-mobile-calendar-section',details:'booking-form'})[part];
    const node=id&&document.getElementById(id);if(!node)return;
    const header=document.querySelector('.glass-nav');if(header)document.documentElement.style.setProperty('--ab-booking-header-height',Math.ceil(header.getBoundingClientRect().height)+'px');
    node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function jumpMobileBookingNext(){jumpMobileBooking(mobileBookingTarget(selectedServiceIds.length>0,!!selectedTime));}
function updateMobileBookingSummary(){
    if(!PUBLIC_MODE)return;
    const count=document.getElementById('ab-mobile-booking-count'),price=document.getElementById('ab-mobile-booking-price'),next=document.getElementById('ab-mobile-booking-next-label');
    if(!count||!price||!next)return;
    const srv=selectedBookingService();
    count.textContent=t('service.selectedCount',{n:selectedServiceIds.length});
    price.textContent=srv?money(srv.price)+(srv.hasElectrolysis?' + '+t('needle.extra'):'')+(srv.sessions?' / '+t('service.perSession'):''):'—';
    next.textContent=t(({calendar:'booking.jumpCalendar',services:'booking.jumpServices',details:'booking.jumpDetails'})[mobileBookingTarget(!!srv,!!selectedTime)]);
    updateMobileBookingBar();
}
function updateMobileBookingBar(){
    if(!PUBLIC_MODE)return;
    const bar=document.getElementById('ab-mobile-booking-bar'),section=document.getElementById('randevu-bolumu');
    if(!bar||!section)return;
    const header=document.querySelector('.glass-nav'),top=header?header.getBoundingClientRect().bottom:0,rect=section.getBoundingClientRect();
    const active=document.activeElement,editing=active&&(/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)||active.isContentEditable);
    const modal=['cart-modal','whatsapp-preview-modal'].some(id=>{const el=document.getElementById(id);return el&&!el.classList.contains('hidden');});
    const visible=matchMedia('(max-width:767px)').matches&&rect.top<=top+40&&rect.bottom>top+110&&!editing&&!modal&&(!window.visualViewport||window.visualViewport.height>=window.innerHeight*.75);
    bar.classList.toggle('ab-booking-bar-visible',visible);
    document.body.classList.toggle('ab-mobile-booking-active',visible);
    if(visible)document.documentElement.style.setProperty('--ab-booking-bar-height',Math.ceil(bar.getBoundingClientRect().height)+'px');
}
function initMobileBookingCompact(){
    if(!PUBLIC_MODE)return;
    let queued=false;const refresh=()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;updateMobileBookingBar();});};
    window.addEventListener('scroll',refresh,{passive:true});window.addEventListener('resize',refresh,{passive:true});document.addEventListener('focusin',refresh);document.addEventListener('focusout',refresh);
    window.visualViewport?.addEventListener('resize',refresh);
    const observer=new MutationObserver(refresh);for(const id of ['cart-modal','whatsapp-preview-modal']){const el=document.getElementById(id);if(el)observer.observe(el,{attributes:true,attributeFilter:['class']});}
    if(typeof ResizeObserver!=='undefined'){const section=document.getElementById('randevu-bolumu');if(section)new ResizeObserver(refresh).observe(section);}
    refresh();
}
// Public, privacy-preserving synchronization. Only the existing availability RPC,
// public services and business hours are queried; no private appointment rows.
function publicToday(now=new Date()){
    const p=Object.fromEntries((publicToday.formatter??=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'})).formatToParts(now).map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day;
}
function publicShiftDate(key,days){const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function publicCanRefresh(){return PUBLIC_MODE&&DB.mode==='supabase'&&!!DB.sb&&currentView==='customer'&&!document.hidden&&!publicBookingSubmitting;}
function publicReadWithTimeout(read,ms=8000){
    let timer;return Promise.race([Promise.resolve().then(read),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PUBLIC_READ_TIMEOUT')),ms)})]).finally(()=>clearTimeout(timer));
}
let publicSlotsFlight=null,publicMetaFlight=null,publicMetaAt=0,publicDay='';
async function refreshPublicSlotsQuiet(){
    if(!publicCanRefresh()||availabilityLoading||!settingsReady||!catalogReady)return;
    if(publicSlotsFlight)return publicSlotsFlight;
    const date=selectedDate,request=availabilityRequest;
    const task=(async()=>{
      const stillCurrent=()=>publicCanRefresh()&&date===selectedDate&&request===availabilityRequest&&!availabilityLoading;
      let chosen;
      try{
        const slots=await publicReadWithTimeout(()=>DB.getBookedSlots(date));
        if(!Array.isArray(slots)||!stillCurrent())return;
        chosen=selectedTime;
        bookedSlots=slots;availabilityDate=date;publicSlotsAt=Date.now();
      }catch{
        if(!stillCurrent())return;
        chosen=selectedTime;
        if(availabilityDate!==date||Date.now()-publicSlotsAt>=PUBLIC_SLOT_MAX_AGE_MS){availabilityDate=null;bookedSlots=[];selectedTime=null;}
      }
      if(!stillCurrent())return;
      renderTimeSlots();
      if(chosen!==selectedTime)updateBookingSummary();
      if(chosen&&!selectedTime&&availabilityDate===date)showToast(t(bookingLeadAllowed(date,chosen)?'toast.slotTaken':'toast.bookingLeadTime'),'error');
    })();
    publicSlotsFlight=task;try{await task}finally{if(publicSlotsFlight===task)publicSlotsFlight=null;}
}
async function refreshPublicMetadata(force=false){
    if(!publicCanRefresh())return;
    if(publicMetaFlight)return publicMetaFlight;
    if(!force&&Date.now()-publicMetaAt<PUBLIC_METADATA_REFRESH_MS&&catalogReady&&settingsReady)return;
    const task=(async()=>{
      const results=await Promise.allSettled([publicReadWithTimeout(()=>readPublicCatalog()),publicReadWithTimeout(()=>DB.getSettings())]);
      if(!publicCanRefresh())return;
      const [catalog,schedule]=results;
      const before=JSON.stringify(CFG.services),previous=JSON.stringify(settings),wasReady=catalogReady&&settingsReady;
      const oldQuote=JSON.stringify(selectedBookingService()),oldTime=selectedTime;
      if(catalog.status==='fulfilled')applyPublicCatalog(catalog.value);
      if(schedule.status==='fulfilled'){settings=schedule.value;settingsReady=true;}
      if(catalog.status==='fulfilled'&&schedule.status==='fulfilled')publicMetaAt=Date.now();
      if(!catalogReady||!settingsReady)return;
      const today=publicToday(),newDay=publicDay!==today;publicDay=today;
      if(selectedDate<today){selectedDate=today;selectedTime=null;availabilityDate=null;availabilityRequest++;availabilityLoading=false;publicSlotsAt=0;}
      if(!initialCalendarReady){initialCalendarReady=true;document.getElementById('booking-submit').disabled=false;}
      if(!wasReady||before!==JSON.stringify(CFG.services)||previous!==JSON.stringify(settings)||newDay){
        if(oldTime&&oldQuote!==JSON.stringify(selectedBookingService())){selectedTime=null;showToast(catalogMessage(),'error');}
        const chosen=selectedTime;renderBookingSection();
        if(chosen&&!selectedTime)showToast(t('toast.slotTaken'),'error');
      }
      void refreshPublicSlotsQuiet();
    })();
    publicMetaFlight=task;try{await task}finally{if(publicMetaFlight===task)publicMetaFlight=null;}
}
function startPublicLive(){
    if(!PUBLIC_MODE||DB.mode!=='supabase'||!DB.sb)return;
    publicDay=publicToday();publicMetaAt=settingsReady&&catalogReady?Date.now():0;
    const tick=(force=false)=>{
      if(!publicCanRefresh())return;
      const today=publicToday();
      if(today!==publicDay){
        publicDay=today;if(selectedDate<today){selectedDate=today;selectedTime=null;availabilityDate=null;availabilityRequest++;availabilityLoading=false;publicSlotsAt=0;}
        if(initialCalendarReady&&catalogReady&&settingsReady)renderBookingSection();
      }
      void refreshPublicSlotsQuiet();void refreshPublicMetadata(force);
    };
    setInterval(tick,PUBLIC_SLOT_REFRESH_MS);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick(true)});
    window.addEventListener('pageshow',()=>tick(true));
    window.addEventListener('online',()=>tick(true));
    tick();
}
function paintPublicSlotGrid(grid,markup){
    if(!PUBLIC_MODE||publicSlotMarkup!==markup){grid.innerHTML=markup;if(PUBLIC_MODE)publicSlotMarkup=markup;}
}

function renderBookingSection() {
    document.getElementById('hero-working-hours').textContent = !settingsReady ? '' : `${hhmm(dailyHours(parseISODate(selectedDate).getDay()).start)} - ${hhmm(dailyHours(parseISODate(selectedDate).getDay()).end)}`;

    // Services
    document.getElementById('service-selection-grid').innerHTML = (catalogReady?CFG.services:[]).map(srv => {
        const isSelected = selectedServiceIds.includes(srv.id);
        if(PUBLIC_MODE)return `
            <button type="button" aria-pressed="${isSelected}" onclick="selectService(this.dataset.serviceId)" data-service-id="${esc(srv.id)}" class="ab-treatment-card">
                <span class="ab-treatment-icon" aria-hidden="true">${treatmentEmblem(srv.id)}</span>
                <span class="ab-treatment-details">
                    <span class="ab-treatment-name">${esc(L(srv.name))}</span>
                    <span class="ab-treatment-duration">${esc(t('service.minutes',{n:srv.duration}))}</span>${srv.sessions ? `<span class="ab-treatment-duration">${esc(t('service.series',{n:srv.sessions}))}</span>` : ''}
                </span>
                <span class="ab-treatment-end">
                    <span class="ab-treatment-price">${money(srv.price)}${srv.sessions ? `<span class="ab-treatment-duration">${esc(t('service.perSession'))}</span>` : ''}</span>
                    <span class="ab-treatment-choice" aria-hidden="true"><span class="ab-treatment-indicator"><i class="fa-solid ${isSelected?'fa-check':'fa-plus'}"></i></span><span class="ab-treatment-choice-label">${esc(t(isSelected?'service.selected':'service.select'))}</span></span>
                </span>
            </button>`;
        return `
            <button type="button" aria-pressed="${isSelected}" onclick="selectService(this.dataset.serviceId)" data-service-id="${esc(srv.id)}" class="cursor-pointer p-4 rounded-2xl border transition flex items-center justify-between ${isSelected ? 'bg-roseGold/10 border-roseGold shadow-xs' : 'bg-cream/60 border-roseGold/15 hover:border-roseGold/50'}">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 shrink-0 rounded-xl ${isSelected ? 'bg-roseGold text-white' : 'bg-white text-roseGold'} flex items-center justify-center text-sm border border-roseGold/20">
                        <i class="fa-solid ${esc(srv.icon)}"></i>
                    </div>
                    <div>
                        <div class="font-bold text-xs sm:text-sm text-charcoal">${isSelected ? '☑ ' : '☐ '}${esc(L(srv.name))}</div>
                        <div class="text-[11px] text-muted">${esc(t('service.minutes', { n: srv.duration }))}</div>${srv.sessions ? `<div class="text-[11px] text-muted mt-1">${esc(t('service.series',{n:srv.sessions}))}</div>` : ''}
                    </div>
                </div>
                <div class="font-bold text-sm text-roseDark whitespace-nowrap ms-2">${money(srv.price)}${srv.sessions ? `<div class="text-[10px] font-normal text-muted">${esc(t('service.perSession'))}</div>` : ''}</div>
            </button>`;
    }).join('');

    if(!catalogReady){const grid=document.getElementById('service-selection-grid');const notice=document.createElement(catalogFailed?'button':'p');notice.className='col-span-full rounded-xl p-3 text-sm text-muted border border-roseGold/20';notice.textContent=catalogFailed?t('calendar.retry'):t('calendar.loading');if(catalogFailed){notice.type='button';notice.onclick=()=>{if(PUBLIC_MODE)void refreshPublicMetadata(true);else location.reload();};}grid.append(notice);}
    updateMobileServiceList();
    const countLabel=document.getElementById('ab-treatment-count');
    if(countLabel)countLabel.textContent=t('service.selectedCount',{n:selectedServiceIds.length});
    const regionBox=document.getElementById('electrolysis-options');
    regionBox.hidden=!selectedServiceIds.includes('electrolysis');
    regionBox.innerHTML=regionBox.hidden?'':`<label class="text-sm font-semibold">${esc(t('needle.regions'))} <select class="p-2 rounded-xl border" onchange="setElectrolysisRegions(this.value)">${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${electrolysisRegions===i+1?'selected':''}>${i+1}</option>`).join('')}</select></label><p class="text-xs text-muted mt-2">${esc(t('needle.fee'))}</p>`;
    // Next 30 days (including today)
    let dateHtml = '';
    const dateBase=PUBLIC_MODE?publicToday():null;
    for (let i = 0; i < 30; i++) {
        const d = PUBLIC_MODE?parseISODate(publicShiftDate(dateBase,i)):new Date();
        if(!PUBLIC_MODE)d.setDate(d.getDate() + i);
        const dateStr = toISODate(d);
        const dayIndex = d.getDay();
        const dayName = i === 0 ? t('date.today') : (i === 1 ? t('date.tomorrow') : weekdayName(dayIndex, 'short'));
        const isOpen = settings.openDays.includes(dayIndex);
        const isSelected = dateStr === selectedDate;
        const label = d.toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'short' });
        dateHtml += `
            <button type="button" onclick="selectDate('${dateStr}')" class="flex-shrink-0 w-20 py-2.5 px-2 rounded-2xl border text-center transition ${isSelected ? 'bg-charcoal text-white border-charcoal shadow-sm' : (isOpen ? 'bg-cream text-charcoal border-roseGold/20 hover:border-roseGold' : 'bg-gray-100 text-gray-400 border-gray-200')}">
                <div class="text-[11px] font-medium opacity-80">${esc(dayName)}</div>
                <div class="text-base font-bold my-0.5">${esc(label)}</div>
                <div class="text-[10px] ${isSelected ? 'text-roseGold' : (isOpen ? 'text-emerald-600' : 'text-rose-400')}">${esc(isOpen ? t('date.open') : t('date.closed'))}</div>
            </button>`;
    }
    const dateStrip = document.getElementById('date-pills-container');
    const previousScroll = dateStrip.scrollLeft;
    dateStrip.innerHTML = dateHtml;
    dateStrip.scrollLeft = previousScroll;

    renderTimeSlots();
    updateBookingSummary();
}

function dailyHours(day) { return settings.dailyHours?.[day] || {start:settings.startHour*60,end:settings.endHour*60}; }
function bookingLeadAllowed(date,time,now=Date.now()){
    const threshold=new Date(now+60*60*1000);
    const parts=(bookingLeadAllowed.formatter??=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})).formatToParts(threshold);
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    const cutoff=p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second;
    const candidate=date+'T'+time+':00';
    return candidate>cutoff || (candidate===cutoff&&threshold.getUTCMilliseconds()===0);
}
// Before a treatment is selected, show times that fit at least one offered treatment.
function bookingCalendarDuration(){
    const selected=selectedBookingService();
    if(selected)return Number(selected.duration)||0;
    const durations=CFG.services.filter(s=>s.active!==false&&s.id!=='__manual__').map(s=>Number(s.duration)).filter(d=>Number.isFinite(d)&&d>0);
    return durations.length?Math.min(...durations):0;
}
function bookingTimeFits(timeStr,duration=bookingCalendarDuration(),now=Date.now()){
    if(!duration||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(timeStr))return false;
    if(availabilityDate!==selectedDate||availabilityLoading)return false;
    const day=parseISODate(selectedDate).getDay();
    const hours=dailyHours(day);
    const [h,m]=timeStr.split(':').map(Number),start=h*60+m;
    return settings.openDays.includes(day)&&start>=hours.start&&start+duration<=hours.end&&bookingLeadAllowed(selectedDate,timeStr,now)&&!bookedSlots.some(t=>{const [bh,bm]=t.split(':').map(Number);const b=bh*60+bm;return b>=start&&b<start+duration+15;});
}
function renderTimeSlots() {
    const slotsGrid = document.getElementById('time-slots-grid');
    if (!initialCalendarReady||!catalogReady) { paintPublicSlotGrid(slotsGrid,''); return; }
    const closedBanner = document.getElementById('closed-day-banner');
    const dayOfWeek = parseISODate(selectedDate).getDay();

    if (!settings.openDays.includes(dayOfWeek)) {
        paintPublicSlotGrid(slotsGrid,'');
        closedBanner.classList.remove('hidden');
        selectedTime = null;
        return;
    }
    closedBanner.classList.add('hidden');

    if (availabilityDate !== selectedDate) {
        paintPublicSlotGrid(slotsGrid,availabilityLoading ? '<p class="col-span-full text-sm text-muted" role="status">' + esc(t('calendar.loading')) + '</p>' : '<button type="button" class="col-span-full p-3 rounded-xl border border-roseGold/30" onclick="selectDate(selectedDate)">' + esc(t('calendar.retry')) + '</button>');
        return;
    }
    const now = Date.now();
    const step = settings.slotMinutes || 60;
    const hours = dailyHours(dayOfWeek);

    const duration=bookingCalendarDuration();
    if(selectedTime&&!bookingTimeFits(selectedTime,duration,now))selectedTime=null;
    let html = '';
    let previousAvailable = false, hiddenCount = 0;
    for (let m = hours.start; m < hours.end; m += step) {
        const timeStr = hhmm(m);
        const isSelected = selectedTime === timeStr;
        const available = bookingTimeFits(timeStr,duration,now);
        const firstAvailable = available && !previousAvailable;
        previousAvailable = available;
        if (!available) continue;
        if (!showAllBookingTimes && m % 30 !== 0 && !firstAvailable && !isSelected) { hiddenCount++; continue; }
            html += `
                <button type="button" onclick="selectTime('${timeStr}')" class="py-2.5 px-2 rounded-xl border text-xs font-bold transition flex flex-col items-center ${isSelected ? 'bg-roseGold text-white border-roseGold shadow-sm' : 'bg-emerald-50/60 border-emerald-300 text-emerald-900 hover:bg-emerald-100'}">
                    <span dir="ltr">${timeStr}</span>
                    <span class="text-[10px] font-medium ${isSelected ? 'text-white' : 'text-emerald-700'}">${esc(t('slot.available'))}</span>
                </button>`;
    }
    if (!html) html = '<p class="col-span-full text-sm text-muted">' + esc(t('slot.none')) + '</p>';
    else if(!selectedServiceIds.length)html='<p class="col-span-full text-xs text-muted" role="note">'+esc(t('slot.previewNote'))+'</p>'+html;
    if (hiddenCount || showAllBookingTimes) html += '<button type="button" class="col-span-full py-3 rounded-xl border border-roseGold/30 text-sm font-semibold text-roseDark" onclick="toggleBookingTimes()">' + esc(t(showAllBookingTimes ? 'slot.less' : 'slot.more')) + '</button>';
    paintPublicSlotGrid(slotsGrid,html);
}

function toggleBookingTimes() { showAllBookingTimes = !showAllBookingTimes; renderTimeSlots(); }
function selectService(id) {
    showAllBookingTimes = false;
    if(!catalogReady||!CFG.services.some(x=>x.id===id))return;
    if(selectedServiceIds.includes(id))selectedServiceIds=selectedServiceIds.filter(x=>x!==id);
    else selectedServiceIds.push(id);
    const restoreFocus=PUBLIC_MODE&&document.activeElement?.dataset?.serviceId===id;
    renderBookingSection();
    if(restoreFocus)Array.from(document.querySelectorAll('#service-selection-grid [data-service-id]')).find(el=>el.dataset.serviceId===id)?.focus({preventScroll:true});
}
async function selectDate(dateStr) {
    if (!initialCalendarReady) return;
    showAllBookingTimes = false;
    selectedDate = dateStr;
    selectedTime = null;
    renderBookingSection();
    await refreshBookedSlots();
    renderBookingSection();
}
function selectTime(timeStr) { if (availabilityDate !== selectedDate || availabilityLoading) return; if(!bookingTimeFits(timeStr)){selectedTime=null;renderTimeSlots();updateBookingSummary();showToast(t(bookingLeadAllowed(selectedDate,timeStr)?'toast.slotTaken':'toast.bookingLeadTime'),'error');return;} selectedTime=timeStr;renderTimeSlots();updateBookingSummary(); }

function updateBookingSummary() {
    const srv = selectedBookingService();
    document.getElementById('summary-service').textContent = srv ? L(srv.name) : '-';
    document.getElementById('summary-price').textContent = srv ? money(srv.price) + (srv.sessions?' / '+t('service.perSession'):'') + (srv.hasElectrolysis?' + '+t('needle.extra'):'') + ' · ' + t('service.minutes',{n:srv.duration}) : '-';
    const formattedDate = fmtDate(selectedDate, { day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('summary-datetime').textContent = selectedTime
        ? t('summary.dateTime', { date: formattedDate, time: selectedTime })
        : t('summary.dateNoTime', { date: formattedDate });
    updateMobileBookingSummary();
}

async function handleBookingSubmit(e) {
    e.preventDefault();
    if(PUBLIC_MODE){if(publicBookingSubmitting)return;publicBookingSubmitting=true;try{await submitBookingCore(e)}finally{publicBookingSubmitting=false;document.getElementById('booking-submit').disabled=!(initialCalendarReady&&catalogReady&&settingsReady);void refreshPublicSlotsQuiet();}return;}
    return submitBookingCore(e);
}
async function submitBookingCore(e) {
    e.preventDefault();
    if (!catalogReady) {showToast(t('toast.error'),'error');return;}
    if (availabilityDate !== selectedDate || availabilityLoading || !selectedTime || (PUBLIC_MODE&&Date.now()-publicSlotsAt>=PUBLIC_SLOT_MAX_AGE_MS)) { showToast(t('toast.pickTime'), 'error'); return; }

    if(!bookingLeadAllowed(selectedDate,selectedTime)){selectedTime=null;renderTimeSlots();updateBookingSummary();showToast(t('toast.bookingLeadTime'),'error');return;}
    const srv = selectedBookingService();
    if(!srv){showToast(t('toast.pickService'),'error');return;}
    if(!bookingTimeFits(selectedTime,srv.duration)){selectedTime=null;renderTimeSlots();updateBookingSummary();showToast(t('toast.slotTaken'),'error');return;}
    const btn = document.getElementById('booking-submit');
    btn.disabled = true;

    const apt = {
        customerName: document.getElementById('cust-name').value.trim(),
        phone: document.getElementById('cust-phone').value.trim(),
        email: '',
        note: document.getElementById('cust-note').value.trim(),
        consentMarketing: document.getElementById('cust-marketing').checked,
        whatsappConsent: document.getElementById('cust-wa-optout')?.checked === false,
        serviceId: srv.id,
        electrolysisRegions: srv.hasElectrolysis?electrolysisRegions:1,
        serviceIds: [...selectedServiceIds],
        serviceName: L(srv.name),
        price: srv.price,
        expectedDuration:srv.duration,
        date: selectedDate,
        time: selectedTime,
        lang
    };

    try {
        await DB.bookAppointment(apt);
    } catch (err) {
        btn.disabled = false;
        if (isRateLimited(err)) {
            showToast(rateLimitMessage(), 'error');
        } else if (/SERVICE_QUOTE_CHANGED|INVALID_SERVICE/.test(String(err?.message||''))) {
            selectedTime=null;try{await refreshPublicCatalog();}catch{catalogReady=false;catalogFailed=true;}renderBookingSection();showToast(catalogMessage(),'error');
        } else if (/ACTIVE_BOOKING_EXISTS/.test(String(err?.message||''))) {
            showToast(t('toast.activeBookingExists'),'error');
        } else if (/BOOKING_LEAD_TIME/.test(String(err?.message||''))) {
            showToast(t('toast.bookingLeadTime'),'error');
            selectedTime=null;await refreshBookedSlots();renderBookingSection();
        } else if (err.code === 'SLOT_TAKEN') {
            showToast(t('toast.slotTaken'), 'error');
            selectedTime = null;
            await refreshBookedSlots();
            renderBookingSection();
        } else {
            console.error(err);
            showToast(t('toast.error'), 'error');
        }
        return;
    }

    const dateLong = fmtDate(apt.date, { weekday: 'long', day: 'numeric', month: 'long' });
    const vars = { name: apt.customerName, service: apt.serviceName, brand: brand(), date: dateLong, time: apt.time };
    const message = t('msg.bookingConfirm', vars);

    const sent = await Notify.send('booking.confirmed', {
        lang, brand: brand(),
        to: { name: apt.customerName, phone: apt.phone, email: apt.email },
        message,
        subject: t('email.bookingSubject', { brand: brand() }),
        templateId: CFG.integrations.emailjs.bookingTemplateId,
        details: {
            service: apt.serviceName, date: dateLong, date_iso: apt.date, time: apt.time,
            price: money(apt.price), note: apt.note, address: L(CFG.business.address), business_phone: CFG.business.phone
        }
    });

    openWhatsAppModal({
        title: t('wa.bookingTitle'),
        message,
        linkPhone: CFG.business.whatsapp,
        linkText: t('msg.toBusiness', vars),
        linkLabel: t('wa.openCustomer'),
        footer: apt.whatsappConsent ? t('wa.bookingQueued') : t('wa.bookingNoWhatsApp')
    });

    selectedTime = null;
    document.getElementById('booking-form').reset();
    btn.disabled = false;
    await refreshBookedSlots();
    renderBookingSection();
}

/* ------------------------------ STORE -------------------------------- */
function renderProducts() {
    document.getElementById('products-grid').innerHTML = products.map(prod => `
        <div class="bg-white rounded-3xl p-5 border border-roseGold/20 shadow-sm hover:shadow-md transition flex flex-col justify-between">
            <div>
                <div class="h-40 rounded-2xl bg-gradient-to-br from-cream to-roseGold/15 mb-4 flex items-center justify-center relative border border-roseGold/10 overflow-hidden">
                    <span class="absolute top-3 start-3 px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-roseDark shadow-xs">${esc(L(prod.tag) || t('products.defaultTag'))}</span>
                    ${prod.image
                        ? `<img src="${esc(prod.image)}" alt="${esc(L(prod.name))}" class="w-full h-full object-cover">`
                        : `<i class="fa-solid fa-pump-soap text-4xl text-roseGold/80"></i>`}
                </div>
                <h3 class="font-bold text-base text-charcoal leading-snug">${esc(L(prod.name))}</h3>
                <p class="text-xs text-muted mt-1.5 line-clamp-2">${esc(L(prod.desc))}</p>
            </div>
            <div class="pt-4 mt-4 border-t border-sand flex items-center justify-between">
                <span class="font-bold text-lg text-charcoal">${money(prod.price)}</span>
                <button onclick="addToCart(this.dataset.id)" data-id="${esc(prod.id)}" class="px-4 py-2 rounded-full bg-charcoal text-white text-xs font-semibold hover:bg-roseDark transition flex items-center gap-1.5">
                    <i class="fa-solid fa-plus"></i> ${esc(t('products.add'))}
                </button>
            </div>
        </div>`).join('');
    updateCartUI();
}

function addToCart(prodId) {
    const prod = products.find(p => p.id === prodId);
    if (!prod) return;
    const existing = cart.find(item => item.id === prodId);
    if (existing) existing.qty += 1;
    else cart.push({ id: prod.id, name: prod.name, price: prod.price, qty: 1 });
    updateCartUI();
    showToast(t('toast.added', { name: L(prod.name) }));
}

function removeFromCart(prodId) { cart = cart.filter(item => item.id !== prodId); updateCartUI(); }

function updateCartUI() {
    const totalQty = cart.reduce((s, i) => s + i.qty, 0);
    const totalPrice = cart.reduce((s, i) => s + i.price * i.qty, 0);
    document.getElementById('cart-badge').textContent = totalQty;
    document.getElementById('store-cart-label').textContent = t('products.viewCart', { n: totalQty });
    document.getElementById('cart-total-price').textContent = money(totalPrice);

    const container = document.getElementById('cart-items-container');
    if (cart.length === 0) {
        container.innerHTML = `<div class="text-center py-10 text-sm text-muted">${esc(t('cart.empty'))}</div>`;
        return;
    }
    container.innerHTML = cart.map(item => `
        <div class="flex items-center justify-between bg-cream p-3 rounded-2xl border border-roseGold/15">
            <div>
                <div class="font-bold text-xs text-charcoal">${esc(L(item.name))}</div>
                <div class="text-xs text-muted">${esc(t('cart.line', { q: item.qty, p: money(item.price) }))}</div>
            </div>
            <div class="flex items-center gap-3">
                <span class="font-bold text-sm text-roseDark">${money(item.qty * item.price)}</span>
                <button onclick="removeFromCart(this.dataset.id)" data-id="${esc(item.id)}" class="text-rose-500 hover:text-rose-700 text-xs"><i class="fa-solid fa-trash"></i></button>
            </div>
        </div>`).join('');
}

function toggleCart(show) { document.getElementById('cart-modal').classList.toggle('hidden', !show); }

async function handleCheckout(e) {
    e.preventDefault();
    if (cart.length === 0) { showToast(t('toast.cartEmpty'), 'error'); return; }
    const btn = document.getElementById('checkout-submit');
    btn.disabled = true;

    const o = {
        customerName: document.getElementById('order-name').value.trim(),
        phone: document.getElementById('order-phone').value.trim(),
        email: document.getElementById('order-email').value.trim(),
        address: document.getElementById('order-address').value.trim(),
        consentMarketing: document.getElementById('order-marketing').checked,
        items: cart.map(c => ({ id: c.id, name: L(c.name), qty: c.qty, price: c.price })),
        total: cart.reduce((s, i) => s + i.price * i.qty, 0),
        lang
    };

    let order;
    try { order = await DB.placeOrder(o); }
    catch (err) { btn.disabled = false; if (!isRateLimited(err)) console.error(err); showToast(isRateLimited(err) ? rateLimitMessage() : t('toast.error'), 'error'); return; }

    const message = t('msg.order', { name: o.customerName, id: order.orderNo, brand: brand(), total: money(o.total), address: o.address });
    const sent = await Notify.send('order.received', {
        lang, brand: brand(),
        to: { name: o.customerName, phone: o.phone, email: o.email },
        message,
        subject: t('email.orderSubject', { id: order.orderNo, brand: brand() }),
        templateId: CFG.integrations.emailjs.orderTemplateId,
        details: { order_no: order.orderNo, total: money(o.total), address: o.address, items: o.items.map(i => `${i.qty}x ${i.name}`).join(', ') }
    });

    cart = [];
    updateCartUI();
    toggleCart(false);
    document.getElementById('checkout-form').reset();
    btn.disabled = false;

    openWhatsAppModal({
        title: t('wa.orderTitle'),
        message,
        linkPhone: CFG.business.whatsapp,
        linkText: message,
        linkLabel: t('wa.openCustomer'),
        footer: (sent.whatsapp || sent.email) ? t('wa.footerSent') : t('wa.footerDemo')
    });
}


/* ----------------------- MANUAL APPOINTMENTS ------------------------- */
let manualCatalog = null, manualCatalogLoading = false, manualTimeGeneration = 0, manualSaving = false;
let manualRenderedCatalog=null,manualRenderedLang='';
const manualEl = id => document.getElementById('manual-'+id);
function manualLocalNow(){
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date());
    const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
    return {date:p.year+'-'+p.month+'-'+p.day,minutes:Number(p.hour)*60+Number(p.minute)};
}
function manualDateLimits(){
    const field=manualEl('date');if(!field)return;
    const today=manualLocalNow().date;
    const end=new Date(today+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+90);
    field.min=today;field.max=end.toISOString().slice(0,10);
    if(!field.value||field.value<field.min||field.value>field.max)field.value=today;
}
function manualOption(value,label){const opt=document.createElement('option');opt.value=value;opt.textContent=label;return opt;}
function manualSetStatus(message,error=false){
    const el=manualEl('status');if(!el)return;
    el.textContent=message;el.className='text-sm font-medium '+(error?'text-rose-700':'text-emerald-800');
}
function manualSelection(){
    const ids=[...document.querySelectorAll('#manual-service-list input:checked')].map(x=>x.value);
    const custom=manualEl('service')?.value==='__manual__';
    const id=custom?'__manual__':ids[0]||'';
    const regions=ids.includes('electrolysis')?Number(manualEl('regions')?.value||1):1;
    const srv=custom?null:combineServices(ids.map(id=>manualCatalog?.find(x=>x.id===id)).filter(Boolean),regions);
    const duration=custom?Number(manualEl('duration')?.value):srv?.duration||0;
    return {id,ids,custom,srv,regions,duration};
}
function manualToggleService(el){
    if(el.checked)manualEl('service').value='';
    refreshManualTimes();
}
function manualChooseCustom(){
    if(manualEl('service').value==='__manual__')document.querySelectorAll('#manual-service-list input').forEach(x=>x.checked=false);
    refreshManualTimes();
}
function manualSetBusy(){
    const b=manualEl('submit'),time=manualEl('time');
    if(!b||!time)return;
    b.disabled=manualSaving||time.disabled||!time.value;
    b.textContent=t(manualSaving?'manual.saving':'manual.submit');
}
function manualRenderSelection(){
    if(!manualEl('form'))return;
    const {id,custom,srv,regions,duration}=manualSelection();
    manualEl('custom-fields').classList.toggle('hidden',!custom);
    for(const key of ['custom-name','price','duration']){
        const el=manualEl(key);el.disabled=!custom;el.required=custom&&key!=='price';
    }
    manualEl('regions-wrap').classList.toggle('hidden',!srv?.hasElectrolysis);
    manualEl('regions').disabled=!srv?.hasElectrolysis;
    const summary=manualEl('summary');
    summary.textContent=srv?L(srv.name)+' · '+money(srv.price)+' · '+duration+' '+t('manual.duration')+(srv.hasElectrolysis?' · '+t('manual.needle'):''):'';
    summary.classList.toggle('hidden',!srv);
}
function manualRenderCatalog(){
    if(!manualEl('form'))return;
    const select=manualEl('service'),old=select.value,list=manualEl('service-list');
    if(PRO_MODE&&manualCatalog&&manualRenderedCatalog===manualCatalog&&manualRenderedLang===lang&&list.children.length){manualRenderSelection();manualSetBusy();return;}
    const checked=new Set([...list.querySelectorAll('input:checked')].map(x=>x.value));
    select.replaceChildren(manualOption('',({tr:'Özel hizmet ekle (isteğe bağlı)',en:'Custom service (optional)',he:'טיפול מותאם אישית (לא חובה)'})[lang]),manualOption('__manual__',t('manual.custom')));
    select.value=old==='__manual__'?old:'';
    list.replaceChildren();
    for(const srv of manualCatalog||[]){
        const label=document.createElement('label');label.className='flex items-center gap-2 rounded-xl border border-roseGold/25 p-3 cursor-pointer';
        const box=document.createElement('input');box.type='checkbox';box.value=srv.id;box.checked=checked.has(srv.id);box.addEventListener('change',()=>manualToggleService(box));
        const name=document.createElement('span');name.textContent=L(srv.name);label.append(box,name);list.append(label);
    }
    manualRenderedCatalog=manualCatalog;manualRenderedLang=lang;
    manualRenderSelection();manualSetBusy();
}
async function ensureManualCatalog(){
    const root=manualEl('form');if(!root||!DB.sb||currentView!=='admin')return;
    manualDateLimits();
    if(manualCatalog){manualRenderCatalog();return;}
    if(manualCatalogLoading)return;
    const epoch=adminEpoch;manualCatalogLoading=true;
    manualEl('service').disabled=true;
    try{
        let data;if(PRO_MODE&&window.ProFast){data=(await window.ProFast.read('services',window.ProFast.serviceQuery)).filter(x=>x.active).sort((a,b)=>a.id.localeCompare(b.id));}else{const result=await DB.sb.from('services').select('id,name,duration,price').eq('active',true).order('id');if(result.error||!Array.isArray(result.data))throw Error();data=result.data;}
        if(epoch!==adminEpoch||currentView!=='admin')return;
        manualCatalog=data.filter(x=>x.id!=='__manual__');
        manualRenderCatalog();
        manualSetStatus('');
    }catch{
        if(epoch===adminEpoch&&currentView==='admin'){
            manualCatalog=null;manualRenderCatalog();manualSetStatus(t('manual.loadError'),true);
        }
    }finally{
        if(epoch===adminEpoch){manualCatalogLoading=false;manualEl('service').disabled=false;}
    }
}
function manualReset(){
    manualTimeGeneration++;
    manualCatalog=null;manualCatalogLoading=false;manualSaving=false;manualRenderedCatalog=null;manualRenderedLang='';
    const form=manualEl('form');if(!form)return;
    form.reset();
    manualEl('service').replaceChildren(manualOption('',t('manual.choose')));
    manualEl('service-list')?.replaceChildren();
    manualEl('service').disabled=false;
    manualEl('time').replaceChildren(manualOption('',t('manual.chooseFirst')));
    manualEl('time').disabled=true;
    manualDateLimits();manualRenderSelection();manualSetBusy();manualSetStatus('');
}
async function refreshManualTimes(){
    if(!manualEl('form')||!DB.sb||currentView!=='admin')return;
    const epoch=adminEpoch,generation=++manualTimeGeneration;
    manualDateLimits();manualRenderSelection();
    const time=manualEl('time'),old=time.value,date=manualEl('date').value,{id,duration}=manualSelection();
    time.disabled=true;time.replaceChildren(manualOption('',t('manual.chooseFirst')));manualSetBusy();
    if(!id||!date||!Number.isInteger(duration)||duration<5||(manualSelection().custom&&duration>480)||duration%5)return;
    time.replaceChildren(manualOption('',t('manual.loading')));
    try{
        const [freshSettings,slots]=await Promise.all([DB.getSettings(),DB.getBookedSlots(date)]);
        if(epoch!==adminEpoch||generation!==manualTimeGeneration||currentView!=='admin')return;
        const day=parseISODate(date).getDay(),hours=freshSettings.dailyHours?.[day]||{start:freshSettings.startHour*60,end:freshSettings.endHour*60};
        const now=manualLocalNow(),busy=slots.map(x=>{const [h,m]=x.split(':').map(Number);return h*60+m;});
        const available=[];
        if(freshSettings.openDays.includes(day)&&date>=now.date){
            for(let m=Math.ceil(Number(hours.start)/5)*5;m+duration<=Number(hours.end);m+=5){
                if(date===now.date&&m<=now.minutes)continue;
                if(busy.some(b=>b>=m&&b<m+duration+15))continue;
                available.push(hhmm(m));
            }
        }
        time.replaceChildren(manualOption('',available.length?t('manual.time'):t('manual.noTimes')));
        for(const value of available)time.append(manualOption(value,value));
        if(available.includes(old))time.value=old;
        time.disabled=!available.length;manualSetBusy();
    }catch{
        if(epoch===adminEpoch&&generation===manualTimeGeneration&&currentView==='admin'){
            time.replaceChildren(manualOption('',t('calendar.retry')));time.disabled=true;manualSetBusy();
        }
    }
}
async function submitManualAppointment(e){
    e.preventDefault();
    const form=manualEl('form');
    if(manualSaving||currentView!=='admin'||!DB.sb||!form.reportValidity())return;
    const epoch=adminEpoch,{id,ids,custom,regions,srv}=manualSelection();
    const p={customer_name:manualEl('name').value.trim(),phone:manualEl('phone').value.trim(),service_id:id,
        date:manualEl('date').value,time:manualEl('time').value,whatsapp_consent:true,electrolysis_regions:regions};
    if(!custom){p.service_ids=ids;if(srv){p.expected_base_price=srv.price;p.expected_duration=srv.duration;}}
    if(custom){p.custom_service_name=manualEl('custom-name').value.trim();p.custom_price=manualEl('price').value;p.custom_duration=manualEl('duration').value;}
    if(!p.time||!id)return;
    manualSaving=true;manualSetBusy();manualSetStatus('');
    let saved=false;
    try{
        if(!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')throw Error('ADMIN_REQUIRED');
        const {data,error}=await DB.sb.rpc('admin_create_manual_appointment',{p});
        if(error)throw error;
        if(!data)throw Error('UNKNOWN_RESULT');
        saved=true;
        if(epoch!==adminEpoch||currentView!=='admin')return;
        form.reset();if(PRO_MODE)window.ProLive?.markClean('new');manualDateLimits();manualRenderSelection();
        manualEl('time').replaceChildren(manualOption('',t('manual.chooseFirst')));manualEl('time').disabled=true;
        manualSetStatus(t('manual.success'));showToast(t('manual.success'));
        await renderAdminDashboard();
        if(!PRO_MODE){await refreshBookedSlots();renderBookingSection();}
    }catch(err){
        if(epoch!==adminEpoch||currentView!=='admin')return;
        if(saved){
            // The database already committed; a display refresh is not a booking failure.
            console.error('Post-booking UI refresh failed',err);
            manualSetStatus(t('manual.success'));
            showToast(({tr:'Randevu kaydedildi. Listeyi güncellemek için ekranı yenileyin.',en:'Appointment saved. Refresh the screen to update the list.',he:'התור נשמר. רעננו את המסך לעדכון הרשימה.'})[lang]||'Appointment saved. Refresh the screen to update the list.');
            return;
        }
        const message=String(err?.message||'');
        let key='manual.uncertain';
        if(err?.code==='23505'||/SLOT_TAKEN/.test(message))key='toast.slotTaken';
        else if(/ADMIN_REQUIRED|Forbidden/.test(message)||err?.code==='42501')key='manual.auth';
        else if(/INVALID_PRICE|INVALID_DURATION/.test(message))key='manual.priceError';
        else if(/CLOSED|INVALID_DATE/.test(message))key='manual.closed';
        else if(/SERVICE_QUOTE_CHANGED|INVALID_SERVICE/.test(message)){manualCatalog=null;await ensureManualCatalog();await refreshManualTimes();manualSetStatus(catalogMessage(),true);return;}
        else if(/INVALID_CUSTOMER/.test(message))key='manual.invalid';
        manualSetStatus(isRateLimited(err)?rateLimitMessage():t(key),true);
        if(key==='toast.slotTaken')await refreshManualTimes();
    }finally{if(epoch===adminEpoch){manualSaving=false;manualSetBusy();}}
}

/* ------------------------------ ADMIN -------------------------------- */
async function renderAdminDashboard(options={}) {
    if (currentView !== 'admin') return;
    const background=PRO_MODE&&options.background===true,epoch=adminEpoch;
    if(background&&window.ProLive&&!window.ProLive.safeData())return;
    if(PRO_MODE){if(DB.mode!=='supabase'){proLock();return;}if(background){try{const {data,error}=await DB.sb.auth.getUser();if(epoch!==adminEpoch||currentView!=='admin')return;if(error){if([401,403].includes(error.status))proLock();return;}if(data?.user?.app_metadata?.role!=='admin'){proLock();return;}}catch{return;}}else if(!(await DB.isAdmin())){if(epoch===adminEpoch)proLock();return;}}
    if(epoch!==adminEpoch||currentView!=='admin'||(background&&window.ProLive&&!window.ProLive.safeData()))return;
    const generation=++adminRenderGeneration;
    if(!PRO_MODE||document.getElementById('admin-view').dataset.screen==='new')void ensureManualCatalog();
    const isDemo = DB.mode === 'local';
    document.getElementById('demo-banner').classList.toggle('hidden', !isDemo);
    document.getElementById('btn-reset-demo').classList.toggle('hidden', !isDemo);
    document.getElementById('btn-logout').classList.toggle('hidden', isDemo);

    try {
        const initial=PRO_MODE&&!background&&options.initialData?await options.initialData:null;
        if(initial&&!initial.value)throw initial.error||Error('DASHBOARD_UNAVAILABLE');
        const [appointments, customers, orders, liveSettings] = initial?initial.value:await Promise.all([DB.getAppointments(), DB.getCustomers(), DB.getOrders(),background?DB.getSettings().catch(()=>null):Promise.resolve(null)]);
        if (generation !== adminRenderGeneration || currentView !== 'admin'||epoch!==adminEpoch||(background&&window.ProLive&&!window.ProLive.safeData())) return;
        if(PRO_MODE&&window.ProFast&&proDashboardLoaded){if(JSON.stringify(adminData.customers)!==JSON.stringify(customers))window.ProFast.invalidate('packages');if(JSON.stringify(adminData.appointments)!==JSON.stringify(appointments)){window.ProFast.invalidate('finance:day:');window.ProFast.invalidate('profile:');}}
        adminData = { appointments, customers, orders };if(liveSettings)settings=liveSettings;
    } catch (e) {
        if (generation !== adminRenderGeneration || currentView !== 'admin') return;
        if(background)return;
        if(PRO_MODE)proLock();else clearAdminData();
        console.error(e); showToast(t('toast.error'), 'error'); return;
    }
    const { appointments, customers, orders } = adminData;

    // Stats
    const optedIn = customers.filter(c => c.consentMarketing).length;
    const activeOrders=orders.filter(o=>o.status!=='cancelled');
    const writeStat=(id,value)=>{const node=document.getElementById(id),next=String(value);if(node.textContent!==next)node.textContent=next;};
    writeStat('stat-appointments',appointments.length);
    writeStat('stat-customers',customers.length);
    writeStat('stat-customers-sub',t('stat.customersSub', { n: optedIn }));
    writeStat('stat-orders',activeOrders.length);
    const revenue = appointments.reduce((s, a) => s + (a.price || 0), 0) + activeOrders.reduce((s, o) => s + (o.total || 0), 0);
    writeStat('stat-revenue',money(revenue));
    if(PRO_MODE){proDashboardLoaded=true;const root=document.getElementById('pro-stats');root?.classList.remove('pro-stats-loading');root?.removeAttribute('aria-busy');}

    const paintChanged=(key,value)=>{if(!PRO_MODE)return true;const sig=lang+'|'+JSON.stringify(value);if(proDashboardPaintKeys[key]===sig)return false;proDashboardPaintKeys[key]=sig;return true};
    // Appointments table
    if(paintChanged('appointments',appointments)){
    const tbody = document.getElementById('admin-appointments-tbody');
    const sorted = [...appointments].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    tbody.innerHTML = sorted.length === 0
        ? `<tr><td colspan="5" class="py-6 text-center text-muted">${esc(t('apt.empty'))}</td></tr>`
        : sorted.map(apt => {
            const srv = serviceById(apt.serviceId);
            return `
                <tr class="hover:bg-cream/60 transition">
                    <td class="py-3.5 px-3 font-bold text-charcoal whitespace-nowrap">
                        <span class="px-2.5 py-1 rounded-lg bg-sand text-xs">${esc(fmtDate(apt.date, { weekday: 'short', day: 'numeric', month: 'short' }))} • <span dir="ltr">${esc(apt.time)}</span></span>
                    </td>
                    <td class="py-3.5 px-3">
                        <div class="font-bold text-charcoal">${esc(apt.customerName)}</div>
                        <div class="text-xs text-muted" dir="ltr">${esc(apt.phone)}</div>
                        <span class="inline-block mt-1 px-2 py-1 rounded-lg text-xs font-semibold ${apt.attendanceResponse==='attending'?'bg-emerald-50 text-emerald-700':apt.attendanceResponse==='declined'?'bg-rose-50 text-rose-700':apt.whatsappConsent===false?'bg-sand text-muted':'bg-amber-50 text-amber-800'}">${esc(t('attendance.'+(apt.attendanceResponse==='attending'||apt.attendanceResponse==='declined'?apt.attendanceResponse:apt.whatsappConsent===false?'disabled':'pending')))}</span>
                    </td>
                    <td class="py-3.5 px-3">
                        <span class="font-medium text-roseDark">${esc((apt.serviceIds?.length > 1 || apt.serviceId==='electrolysis') ? apt.serviceName : (srv ? L(srv.name) : apt.serviceName))}</span>
                        <span class="block text-xs text-muted">${apt.price==null?"":money(apt.price)}</span>
                    </td>
                    <td class="py-3.5 px-3 text-xs text-muted">${esc(apt.note || '-')}</td>
                    <td class="py-3.5 px-3 text-end whitespace-nowrap">
                        <div class="inline-flex items-center gap-1.5">
                            <button onclick="triggerReminderWhatsApp(this.dataset.id)" data-id="${esc(apt.id)}" class="px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-whatsapp hover:text-white text-xs font-bold transition" title="${esc(t('apt.remindTitle'))}">
                                <i class="fa-brands fa-whatsapp me-1"></i> ${esc(t('apt.remind'))}
                            </button>
                            <button type="button" aria-label="${esc(t('apt.cancelTitle'))}" onclick="cancelAppointment(this.dataset.id)" data-id="${esc(apt.id)}" class="px-2.5 py-1.5 rounded-full bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white text-xs font-semibold transition" title="${esc(t('apt.cancelTitle'))}">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
        }).join('');
    }

    // Build the large working-hours editor only on demand in the mobile app.
    if(!PRO_MODE||document.getElementById('admin-view').dataset.screen==='schedule')paintScheduleForm();

    // CRM
    document.getElementById('campaign-send-label').textContent = t('campaign.preview');
    if(!PRO_MODE||(document.getElementById('admin-view').dataset.screen==='campaign'&&(!proCampaignLoadedAt||!background||Date.now()-proCampaignLoadedAt>20000))){proCampaignLoadedAt=Date.now();void refreshCampaignCount();void refreshCampaignHistory();}
    if(paintChanged('customers',customers))document.getElementById('admin-customers-tbody').innerHTML = customers.map(c => `
        <tr class="hover:bg-cream/60">
            <td class="py-3 px-2 font-bold text-charcoal">${esc(c.name)}<label class="block text-xs font-normal mt-1"><input type="checkbox" data-phone="${esc(c.phone)}" ${c.needlePaid?'checked':''} onchange="setNeedlePaid(this)"> ${esc(t('needle.paid'))}</label></td>
            <td class="py-3 px-2 text-xs font-medium" dir="ltr">${esc(c.phone)}</td>
            <td class="py-3 px-2 text-xs text-muted">${esc(c.email || '-')}</td>
            <td class="py-3 px-2 text-xs"><span class="px-2 py-0.5 rounded-full bg-sand font-semibold">${esc(t('crm.visits', { n: c.visits || 1 }))}</span></td>
            <td class="py-3 px-2 text-xs uppercase text-muted">${esc(c.lang || '-')}</td>
            <td class="py-3 px-2 text-xs">${c.consentMarketing
                ? `<span class="text-emerald-700 font-bold">${esc(t('crm.optedIn'))}</span>`
                : `<span class="text-gray-400">${esc(t('crm.optedOut'))}</span>`}
                ${DB.mode==='supabase'?`<button type="button" class="block mt-1 text-xs underline font-medium ${c.consentMarketing?'text-rose-700':'text-emerald-700'} disabled:opacity-50" data-phone="${esc(c.phone)}" data-allowed="${!c.consentMarketing}" onclick="setCustomerMarketing(this)">${esc(t(c.consentMarketing?'crm.marketingOff':'crm.marketingOn'))}</button>`:''}</td>
        </tr>`).join('');

    const statusRow = (label, on) => `<li class="flex items-center justify-between gap-2"><span class="text-charcoal">${esc(label)}</span>
        <span class="px-2 py-0.5 rounded-full font-semibold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}">${esc(on ? t('integ.on') : t('integ.off'))}</span></li>`;
    const integrationStatus=document.getElementById('integration-status');
    if(!PRO_MODE||document.getElementById('admin-view').dataset.screen==='campaign'){
    integrationStatus.innerHTML=statusRow(t('integ.db'),DB.mode==='supabase');
    if(DB.mode==='supabase'){
        const current=()=>generation===adminRenderGeneration&&currentView==='admin';
        void DB.sb.rpc('admin_system_summary').then(({data,error})=>{
            if(!current())return;
            if(error||!data){integrationStatus.insertAdjacentHTML('beforeend','<li class="text-xs text-muted">'+esc(t('campaign.healthUnknown'))+'</li>');return;}
            integrationStatus.innerHTML=statusRow(t('integ.db'),data.database===true)+statusRow(t('integ.whatsapp'),data.whatsapp===true)+statusRow(t('campaign.technicalEmail'),data.email_health===true);
        }).catch(()=>{if(current())integrationStatus.insertAdjacentHTML('beforeend','<li class="text-xs text-muted">'+esc(t('campaign.healthUnknown'))+'</li>');});
    }else{
        integrationStatus.innerHTML+=statusRow(t('integ.whatsapp'),Notify.whatsappEnabled())+statusRow(t('integ.email'),Notify.emailEnabled());
    }

    }
    // Orders
    if(paintChanged('orders',orders)){
    const ordersList = document.getElementById('admin-orders-list');
    ordersList.innerHTML = orders.length === 0
        ? `<p class="text-sm text-muted">${esc(t('prod.noOrders'))}</p>`
        : orders.map(o => `
            <div class="p-4 rounded-2xl bg-cream border border-roseGold/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="text-xs font-bold px-2 py-0.5 rounded bg-charcoal text-white">${esc(o.orderNo)}</span>
                        <span class="font-bold text-sm text-charcoal">${esc(o.customerName)}</span>
                        <span class="text-xs text-muted" dir="ltr">(${esc(o.phone)})</span>
                    </div>
                    <div class="text-xs text-muted mt-1">${esc(t('prod.items'))} <strong>${esc(o.items.map(i => `${i.qty}x ${i.name}`).join(', '))}</strong></div>
                    <div class="text-[11px] text-roseDark mt-0.5">${esc(t('prod.delivery'))} ${esc(o.address)}</div>
                </div>
                <div class="space-y-2 text-sm"><div class="font-bold text-base text-charcoal whitespace-nowrap">${money(o.total)}</div><div>${esc(t('order.'+(o.status||'new')))}</div>
                ${DB.mode==='supabase'&&/^[0-9a-f-]{36}$/i.test(o.id)?(o.status==='cancelled'?['delete']:o.status==='preparing'?['delivered','cancelled']:o.status==='new'?['preparing','cancelled']:[]).map(action=>`<button class="px-3 py-2 border rounded-lg" onclick="manageOrder('${o.id}','${action}',this)">${esc(t('order.action.'+action))}</button>`).join(' '):''}</div>
            </div>`).join('');
    }
}
let proRefreshFlight=null;
async function refreshProDashboard(background=false){if(!PRO_MODE||currentView!=='admin')return;if(background&&window.ProLive&&!window.ProLive.safeData())return;if(proRefreshFlight)return proRefreshFlight;const epoch=adminEpoch;const run=(async()=>{await renderAdminDashboard({background});if(currentView==='admin'&&epoch===adminEpoch&&(!background||!window.ProLive||window.ProLive.safeData()))window.dispatchEvent(new CustomEvent('pro-fast-refresh',{detail:{background}}));})();proRefreshFlight=run;try{await run}finally{if(proRefreshFlight===run)proRefreshFlight=null;}}

async function manageOrder(id,action,button){
    if(button.disabled||!confirm(t('order.confirm')+' '+t('order.action.'+action)))return;
    button.disabled=true;
    try{
        if(!(await DB.isAdmin()))throw Error();
        const {error}=await DB.sb.rpc('admin_manage_order',{p_id:id,p_action:action});
        if(error)throw error;
        await renderAdminDashboard();
    }catch{showToast(t('toast.error'),'error');button.disabled=false;}
}

async function triggerReminderWhatsApp(aptId) {
    const apt = adminData.appointments.find(a => a.id === aptId);
    if (!apt) return;
    const lng = CFG.languages.includes(apt.lang) ? apt.lang : CFG.defaultLang; // remind in the client's language
    const srv = serviceById(apt.serviceId);
    const msg = tl(lng, 'msg.reminder', { name: apt.customerName, service: apt.serviceIds?.length > 1 ? apt.serviceName : (srv ? L(srv.name, lng) : apt.serviceName), time: apt.time, brand: brand(lng) });

    let sent = { whatsapp: false };
    if (Notify.whatsappEnabled()) {
        sent = await Notify.send('appointment.reminder', {
            lang: lng, brand: brand(lng),
            to: { name: apt.customerName, phone: apt.phone, email: apt.email },
            message: msg, details: { date_iso: apt.date, time: apt.time }
        });
        if (sent.whatsapp) showToast(t('toast.reminderSent'));
    }
    openWhatsAppModal({
        title: t('wa.reminderTitle'),
        message: msg,
        linkPhone: apt.phone,
        linkText: msg,
        linkLabel: t('wa.openAdmin'),
        footer: sent.whatsapp ? t('wa.footerAdminSent') : t('wa.footerAdmin')
    });
}

// Explicit in-app confirmation: native browser dialogs may be suppressed in installed PWAs.
let appointmentCancelPending = false;
function confirmAppointmentCancellation(apt) {
    const words = ({
        tr: {title:'Randevu iptal edilsin mi?', no:'Hayır, vazgeç', yes:'Evet, iptal et', note:'Onaylarsanız randevu iptal edilir ve saati yeniden müsait olur.'},
        en: {title:'Cancel this appointment?', no:'No, keep appointment', yes:'Yes, cancel appointment', note:'If you confirm, the appointment will be cancelled and its time will become available again.'},
        he: {title:'לבטל את התור?', no:'לא, להשאיר את התור', yes:'כן, לבטל את התור', note:'לאחר האישור התור יבוטל והשעה תתפנה שוב.'}
    })[lang] || {title:'Cancel this appointment?',no:'No, keep appointment',yes:'Yes, cancel appointment',note:'Confirm only if you want to cancel the appointment.'};
    return new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.id = 'appointment-cancel-dialog';
        dialog.setAttribute('aria-labelledby','appointment-cancel-heading');
        dialog.setAttribute('aria-describedby','appointment-cancel-details appointment-cancel-note');
        dialog.dir = lang === 'he' ? 'rtl' : 'ltr';
        dialog.lang = lang;
        dialog.style.cssText = 'position:fixed;inset:0;margin:auto;width:min(420px,calc(100% - 32px));max-width:calc(100% - 32px);max-height:calc(100% - 32px);overflow:auto;padding:22px;border:1px solid #ddcbb4;border-radius:20px;background:#fffdf9;color:#302722;box-shadow:0 20px 70px #30272266;box-sizing:border-box;';
        const style = document.createElement('style');
        style.textContent = '#appointment-cancel-dialog::backdrop{background:rgba(48,39,34,.58)} #appointment-cancel-dialog button:focus-visible{outline:3px solid #a17b50;outline-offset:3px}';
        const heading = document.createElement('h2');
        heading.id = 'appointment-cancel-heading';
        heading.style.cssText = 'font-size:20px;font-weight:700;line-height:1.4;margin:0 0 12px;';
        heading.textContent = words.title;
        const details = document.createElement('p');
        details.id = 'appointment-cancel-details';
        details.style.cssText = 'font-size:16px;font-weight:700;line-height:1.5;overflow-wrap:anywhere;margin:0 0 10px;';
        details.textContent = apt.customerName + ' • ' + fmtDate(apt.date,{day:'numeric',month:'long',year:'numeric'}) + ' • ' + apt.time;
        const note = document.createElement('p');
        note.id = 'appointment-cancel-note';
        note.style.cssText = 'font-size:14px;line-height:1.5;margin:0 0 20px;';
        note.textContent = words.note;
        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;';
        const no = document.createElement('button'), yes = document.createElement('button');
        for (const button of [no,yes]) {
            button.type='button';
            button.style.cssText='flex:1 1 140px;min-height:48px;padding:12px;border-radius:12px;font-size:14px;font-weight:700;line-height:1.4;';
        }
        no.textContent=words.no;
        no.style.cssText+='background:#f4ece2;color:#493725;border:1px solid #d6c1a8;';
        no.autofocus=true;
        yes.textContent=words.yes;
        yes.style.cssText+='background:#a32638;color:white;border:1px solid #a32638;';
        let approved=false, finished=false;
        const finish=()=>{if(finished)return;finished=true;dialog.remove();resolve(approved);};
        no.addEventListener('click',()=>{approved=false;dialog.close();});
        yes.addEventListener('click',()=>{approved=true;dialog.close();});
        dialog.addEventListener('cancel',event=>{event.preventDefault();approved=false;dialog.close();});
        dialog.addEventListener('close',finish,{once:true});
        actions.append(no,yes);
        dialog.append(style,heading,details,note,actions);
        document.body.append(dialog);
        try {
            if(typeof dialog.showModal!=='function')throw Error('DIALOG_UNAVAILABLE');
            dialog.showModal();
            no.focus();
        } catch { approved=false;finish(); }
    });
}
async function cancelAppointment(aptId) {
    if(appointmentCancelPending || currentView!=='admin')return;
    const apt = adminData.appointments.find(a => String(a.id) === String(aptId));
    if(!apt)return;
    const epoch=adminEpoch;
    appointmentCancelPending=true;
    try {
        if(!(await confirmAppointmentCancellation(apt)))return;
        if(epoch!==adminEpoch||currentView!=='admin')return;
        if(!adminData.appointments.some(a=>String(a.id)===String(aptId)))return;
        if(DB.mode==='supabase'&&!(await DB.isAdmin()))return;
        if(epoch!==adminEpoch||currentView!=='admin')return;
        await DB.cancelAppointment(apt.id);
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('toast.cancelled'));
        await renderAdminDashboard();
    } catch (e) { console.error(e); if(epoch===adminEpoch&&currentView==='admin')showToast(t('toast.error'), 'error'); }
    finally { appointmentCancelPending=false; }
}

async function saveScheduleSettings() {
    const openDays = [...document.querySelectorAll('.schedule-day-cb:checked')].map(cb=>Number(cb.value));
    const dailyHours = {};
    for(let i=0;i<7;i++){
      const start=Number(document.getElementById('day-start-'+i).value),end=Number(document.getElementById('day-end-'+i).value);
      if(start>=end){showToast(t('toast.schedError'),'error');return;}
      dailyHours[i]={start,end};
    }
    const next = {...settings,openDays,dailyHours};
    try {
        await DB.saveSettings(next);
        settings = next;if(PRO_MODE)window.ProLive?.markClean('schedule');
        showToast(t('toast.schedSaved'));
    } catch (e) { console.error(e); showToast(t('toast.error'), 'error'); }
}

let campaignDraftPreview=null;
async function refreshCampaignCount() {
    const epoch=adminEpoch;
    const isCurrent=()=>epoch===adminEpoch&&currentView==='admin';
    if(!isCurrent())return;
    const label=document.getElementById('campaign-send-label');
    const cost=document.getElementById('campaign-cost');
    if(!PRO_MODE||!cost.textContent.trim()){label.textContent=t('campaign.preview')+' (…)';cost.textContent='…';}
    try {
        if(DB.mode!=='supabase'||!(await DB.isAdmin()))throw Error();
        const {data,error}=await DB.sb.rpc('admin_campaign_cost_preview');
        if(!isCurrent())return;
        if(error||!Number.isInteger(data?.eligible))throw Error();
        label.textContent=t('campaign.preview')+' ('+data.eligible+')';
        cost.textContent=data.other>0?t('campaign.foreign'):t('campaign.cost')+': '+new Intl.NumberFormat(document.documentElement.lang||'en',{style:'currency',currency:'USD'}).format(data.estimated_usd);
        return data;
    } catch { if(!isCurrent())return;label.textContent=t('campaign.preview')+' (—)';cost.textContent=t('campaign.costUnavailable'); }
}

async function sendBulkCampaign() {
    const epoch=adminEpoch;
    if(currentView!=='admin'||!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')return;
    if(document.querySelector('input[name="campaign-channel"]:checked').value !== 'whatsapp'){showToast(t('campaign.email'),'error');return;}
    const service=document.getElementById('campaign-title').value.trim();
    const offer=document.getElementById('campaign-message').value.trim();
    const date=document.getElementById('campaign-expiry').value;
    if(!service||!offer||!date){showToast(t('campaign.required'),'error');return;}
    const preview=document.getElementById('campaign-preview');
    preview.textContent=['מבצע מיוחד - Altin Beauty','שלום דנה, 🌸','יש לנו מבצע מיוחד עבורך ב-Altin Beauty!','✨ הטיפול: '+service,'🎁 ההטבה: '+offer,'📅 בתוקף עד: '+date.split('-').reverse().join('/'),'לקביעת תור ופרטים נוספים, נשמח לשמוע ממך.','מחכים לראותך, Altin Beauty 🤍','להסרה מרשימת התפוצה, יש להשיב "הסרה".','פרסומת | Altin Beauty','לקביעת תור','הסרה מרשימת התפוצה'].join('\n\n');
    preview.classList.remove('hidden');
    const count=await refreshCampaignCount();
    if(epoch!==adminEpoch||currentView!=='admin')return;
    campaignDraftPreview=count?.eligible>0?{id:crypto.randomUUID(),service,offer,date,count:count.eligible}:null;
    document.getElementById('campaign-save').disabled=!campaignDraftPreview;
}

async function saveCampaignDraft() {
    const b=document.getElementById('campaign-save'),p=campaignDraftPreview;
    if(!p||b.disabled)return;
    if(document.getElementById('campaign-title').value.trim()!==p.service||document.getElementById('campaign-message').value.trim()!==p.offer||document.getElementById('campaign-expiry').value!==p.date){showToast(t('campaign.saveError'),'error');return;}
    if(!confirm(t('campaign.save')+' ('+p.count+')'))return;
    b.disabled=true;
    try {
        if(!(await DB.isAdmin()))throw Error();
        const {error}=await DB.sb.rpc('admin_campaign_save_draft',{p_id:p.id,p_service:p.service,p_offer:p.offer,p_expiry:p.date,p_expected_count:p.count});
        if(error)throw Error();
        campaignDraftPreview=null;
        if(PRO_MODE)window.ProLive?.markClean('campaign');
        showToast(t('campaign.saved'));
        await refreshCampaignHistory();
    } catch {showToast(t('campaign.saveError'),'error');b.disabled=false;}
}
async function launchCampaign(c,button){
    const epoch=adminEpoch;
    if(currentView!=='admin'||button.disabled||!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')return;
    if(!confirm(t('campaign.launchConfirm',{n:c.eligible_pending})))return;
    button.disabled=true;
    try{
        const {data,error}=await DB.sb.rpc('admin_campaign_launch',{p_id:c.id,p_expected_count:Number(c.eligible_pending)});
        if(error||data?.status!=='queued')throw Error();
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('campaign.launched'));
        await refreshCampaignHistory();
    }catch{
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('campaign.launchError'),'error');button.disabled=false;
        await Promise.all([refreshCampaignCount(),refreshCampaignHistory()]);
    }
}
async function removeCampaign(c,button){
    const epoch=adminEpoch;
    if(currentView!=='admin'||button.disabled||!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')return;
    if(!confirm(t(c.status==='draft'?'campaign.deleteConfirm':'campaign.archiveConfirm')))return;
    button.disabled=true;
    try{
        const {data,error}=await DB.sb.rpc('admin_campaign_remove',{p_id:c.id});
        if(error||!['deleted','archived'].includes(data?.status))throw Error();
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('campaign.removed'));
        await refreshCampaignHistory();
    }catch{
        if(epoch!==adminEpoch||currentView!=='admin')return;
        showToast(t('campaign.removeError'),'error');button.disabled=false;
    }
}
async function refreshCampaignHistory(){
    const epoch=adminEpoch;
    if(currentView!=='admin')return;
    const out=document.getElementById('campaign-history');
    if(!PRO_MODE||!out.textContent.trim())out.textContent='…';
    try{
        if(DB.mode!=='supabase'||!(await DB.isAdmin()))throw Error();
        const {data,error}=await DB.sb.rpc('admin_campaign_history');
        if(epoch!==adminEpoch||currentView!=='admin')return;
        if(error||!Array.isArray(data))throw Error();
        out.replaceChildren();
        if(!data.length)out.textContent=t('campaign.empty');
        for(const c of data){
            const item=document.createElement('div');item.className='rounded-xl bg-cream p-3 text-sm whitespace-pre-wrap';
            item.textContent=c.service_label+' — '+c.offer+'\n'+c.expires_on+' · '+t('campaign.'+c.status)+'\n'+['recipients','accepted','delivered','read','failed'].map(k=>t('campaign.'+k)+': '+c[k]).join(' · ');
            if(c.status==='draft'){
                const info=document.createElement('div');info.className='mt-2 text-xs font-medium text-muted';
                info.textContent=c.valid_date?t('campaign.currentEligible',{n:c.eligible_pending}):t('campaign.expired');
                item.append(info);
            }
            if(c.status==='draft'&&c.valid_date&&Number(c.eligible_pending)>0){
                const launch=document.createElement('button');
                launch.type='button';
                launch.className='block mt-3 px-4 py-2 rounded-xl bg-charcoal text-white text-sm font-semibold disabled:opacity-50';
                launch.textContent=t('campaign.launch')+' ('+c.eligible_pending+')';
                launch.addEventListener('click',()=>launchCampaign(c,launch));
                item.append(launch);
            }
            if(c.status!=='queued'){
                const remove=document.createElement('button');
                remove.type='button';
                remove.className='inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-xl border border-red-200 text-red-700 bg-white text-sm font-semibold hover:bg-red-50 disabled:opacity-50';
                remove.textContent=t('campaign.remove')==='campaign.remove'?({tr:'Sil',en:'Delete',he:'מחיקה'}[lang]||'Delete'):t('campaign.remove');
                remove.addEventListener('click',()=>removeCampaign(c,remove));
                item.append(remove);
            }
            out.append(item);
        }
    }catch{if(epoch===adminEpoch&&currentView==='admin')out.textContent=t('toast.error');}
}

async function handleAddProduct(e) {
    e.preventDefault();
    const he = document.getElementById('new-prod-name-he').value.trim();
    const en = document.getElementById('new-prod-name-en').value.trim();
    const tr = document.getElementById('new-prod-name-tr').value.trim();
    const desc = document.getElementById('new-prod-desc').value.trim();
    const p = {
        name: { he, en: en || he, tr: tr || en || he },
        desc: { he: desc, en: desc, tr: desc },
        tag: { he: tl('he', 'prod.newTag'), en: tl('en', 'prod.newTag'), tr: tl('tr', 'prod.newTag') },
        price: parseFloat(document.getElementById('new-prod-price').value)
    };
    try {
        await DB.addProduct(p);
        products = await DB.getProducts();
        e.target.reset();if(PRO_MODE)window.ProLive?.markClean('products');
        showToast(t('toast.productAdded', { name: L(p.name) }));
    } catch (err) { console.error(err); showToast(t('toast.error'), 'error'); }
}

async function exportCustomersCSV() {
    const epoch=adminEpoch;
    if(currentView!=='admin'||!(await DB.isAdmin())||epoch!==adminEpoch||currentView!=='admin')return;
    const q = v => {
        let value=String(v ?? '');
        if(/^[\s\uFEFF]*[=+\-@\t\r\n]/u.test(value)||/^[\t\r\n]/.test(value))value="'"+value;
        return '"'+value.replace(/"/g,'""')+'"';
    };
    let csv = '﻿' + [t('th.name'), t('th.phone'), t('th.email'), t('th.visits'), t('th.lang'), t('th.consent')].map(q).join(',') + '\n';
    adminData.customers.forEach(c => {
        csv += [c.name, c.phone, c.email, c.visits, c.lang, c.consentMarketing ? '✓' : ''].map(q).join(',') + '\n';
    });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'clients.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    showToast(t('toast.exported'));
}

function resetDemoData() { DB.reset(); location.reload(); }

/* -------------------------- WHATSAPP MODAL --------------------------- */
function openWhatsAppModal({ title, message, linkPhone, linkText, linkLabel, footer }) {
    document.getElementById('wa-modal-title').textContent = title;
    document.getElementById('wa-modal-sender').textContent = t('wa.sender', { brand: brand() });
    document.getElementById('wa-modal-message').textContent = message;
    document.getElementById('wa-modal-footer').textContent = footer || '';
    document.getElementById('wa-direct-label').textContent = linkLabel;
    document.getElementById('wa-direct-link').href = Notify.waLink(linkPhone, linkText);
    document.getElementById('whatsapp-preview-modal').classList.remove('hidden');
}
function closeWhatsAppModal() { document.getElementById('whatsapp-preview-modal').classList.add('hidden'); }

/* ------------------------------ START -------------------------------- */
window.addEventListener('DOMContentLoaded', async () => {
    initMobileBookingCompact();
    products = [];
    applyStaticTranslations();
    if(PRO_MODE){
        try{
            if(DB.mode!=='supabase')throw Error('REMOTE_REQUIRED');
            await DB.init();if(!DB.sb)throw Error('REMOTE_REQUIRED');
            proReady=true;document.getElementById('pro-login-submit').disabled=false;document.getElementById('pro-connection').textContent='';document.getElementById('pro-connection').removeAttribute('data-i18n');
            DB.sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')proLock();});
            await switchMainTab('admin');
            document.addEventListener('visibilitychange',()=>{if(!document.hidden&&currentView==='admin')void refreshProDashboard(true);});
            window.addEventListener('pageshow',e=>{if(e.persisted&&currentView==='admin')void refreshProDashboard(true);});
        }catch{proReady=false;proLock();document.getElementById('pro-login-submit').disabled=true;const e=document.getElementById('pro-connection');e.dataset.i18n='pro.connectionError';e.textContent=t('pro.connectionError');}
        return;
    }
    renderAll();
    // Do not offer booking times until the shared calendar has loaded.
    document.getElementById('time-slots-grid').innerHTML = '';
    document.getElementById('booking-submit').disabled = true;
    try {
        await DB.init();
        if(DB.sb)DB.sb.auth.onAuthStateChange(event=>{
            if(event==='SIGNED_OUT'&&currentView==='admin'){
                clearAdminData();
                setTimeout(()=>{if(currentView==='admin')void switchMainTab('customer');},0);
            }
        });
        const productsTask = DB.getProducts().then(items => { products = items; renderAll(); }).catch(e => console.error(e));
        await refreshPublicCatalog();
        settings = await DB.getSettings();
        settingsReady = true;
        if (!settings.openDays.includes(parseISODate(selectedDate).getDay())) {
            for (let i = 0; i < 30; i++) {
                const d = PUBLIC_MODE?parseISODate(publicShiftDate(publicToday(),i)):new Date(); if(!PUBLIC_MODE)d.setDate(d.getDate() + i);
                if (settings.openDays.includes(d.getDay())) { selectedDate = toISODate(d); break; }
            }
        }
        renderBookingSection();
        await refreshBookedSlots();
        initialCalendarReady = true;
        renderAll();
        document.getElementById('booking-submit').disabled = false;
        if(PUBLIC_MODE)startPublicLive();else document.addEventListener('visibilitychange',async()=>{if(!document.hidden&&currentView==='customer'){const before=JSON.stringify(CFG.services),wasUnavailable=!catalogReady;try{await refreshPublicCatalog();if(before!==JSON.stringify(CFG.services)||wasUnavailable){selectedTime=null;renderBookingSection();}}catch{catalogReady=false;catalogFailed=true;renderBookingSection();}}});
        if (!PUBLIC_MODE&&location.hash === '#admin') switchMainTab('admin');
        await productsTask;
    } catch (e) { console.error(e);catalogReady=false;catalogFailed=true;renderBookingSection();if(PUBLIC_MODE)startPublicLive(); }
});

// System status deployment revision.
