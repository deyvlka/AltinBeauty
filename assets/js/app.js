/* =====================================================================
   APP — UI rendering & event handlers.
   Depends on: SITE_CONFIG (config.js), I18N (i18n.js), DB (data.js), Notify (notify.js)
   Functions referenced from onclick="" in index.html are global on purpose.
   ===================================================================== */
const CFG = window.SITE_CONFIG;
const LOCALES = { he: 'he-IL', en: 'en-GB', tr: 'tr-TR' };
const { toISODate } = window.DBUtils;

let lang = detectLang();
let settings = { ...CFG.schedule };
let products = [];
let bookedSlots = [];
let selectedServiceId = CFG.services[0].id;
let selectedDate = toISODate(new Date());
let selectedTime = null;
let cart = [];
let currentView = 'customer';
let adminData = { appointments: [], customers: [], orders: [] };

/* ------------------------------ HELPERS ------------------------------ */
function detectLang() {
    const fromUrl = new URLSearchParams(location.search).get('lang');
    if (fromUrl && CFG.languages.includes(fromUrl)) return fromUrl;
    try {
        const saved = localStorage.getItem('aura_lang');
        if (saved && CFG.languages.includes(saved)) return saved;
    } catch (e) {}
    return CFG.defaultLang;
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

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&', '<': '<', '>': '>', '"': '"', "'": '&#39;' }[c]));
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
    try { localStorage.setItem('aura_lang', l); } catch (e) {}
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

    document.title = t('meta.title', { brand: brand() });
    const md = document.querySelector('meta[name="description"]');
    if (md) md.content = t('meta.description');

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
        document.getElementById('instagram-row').classList.remove('hidden');
        document.querySelectorAll('[data-biz="instagram"]').forEach(a => { a.href = B.instagram; });
    }
    document.getElementById('footer-year').textContent = new Date().getFullYear();

    // Admin strings with variables
    document.getElementById('admin-welcome').textContent = t('admin.welcome', { name: B.specialist.firstName || B.specialist.name });
    document.getElementById('auto-reminder-label').textContent = t('apt.autoReminder', { time: CFG.reminderTime });
    document.getElementById('campaign-message-label').textContent = t('crm.messageLabel', { name: '{name}' });
    document.getElementById('new-prod-price-label').textContent = t('prod.price', { cur: CFG.currency });
    document.getElementById('campaign-title').value = t('crm.defaultTitle');
    document.getElementById('campaign-message').value = t('crm.defaultMessage');
}

function renderAll() {
    renderBookingSection();
    renderProducts();
    updateCartUI();
    if (currentView === 'admin') renderAdminDashboard();
}

/* --------------------------- VIEW SWITCH ----------------------------- */
async function switchMainTab(tab) {
    if (tab === 'admin' && !(await DB.isAdmin())) { openLoginModal(); return; }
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

function switchAdminSubTab(subtab) {
    document.querySelectorAll('.admin-subtab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(`admin-subtab-${subtab}`).classList.remove('hidden');
    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.className = 'admin-subtab-btn px-5 py-2.5 rounded-t-xl font-semibold text-sm bg-white text-muted hover:text-charcoal transition whitespace-nowrap';
    });
    document.getElementById(`subtab-btn-${subtab}`).className = 'admin-subtab-btn px-5 py-2.5 rounded-t-xl font-semibold text-sm bg-charcoal text-white transition whitespace-nowrap';
}

/* ------------------------------ LOGIN -------------------------------- */
function openLoginModal() {
    document.getElementById('login-error').classList.add('hidden');
    document.getElementById('login-modal').classList.remove('hidden');
    document.getElementById('login-email').focus();
}
function closeLoginModal() { document.getElementById('login-modal').classList.add('hidden'); }
async function handleAdminLogin(e) {
    e.preventDefault();
    try {
        await DB.login(document.getElementById('login-email').value.trim(), document.getElementById('login-password').value);
        closeLoginModal();
        document.getElementById('login-password').value = '';
        switchMainTab('admin');
    } catch (err) {
        document.getElementById('login-error').classList.remove('hidden');
    }
}
async function adminLogout() { await DB.logout(); switchMainTab('customer'); }

/* ----------------------------- BOOKING ------------------------------- */
async function refreshBookedSlots() {
    try { bookedSlots = await DB.getBookedSlots(selectedDate); }
    catch (e) { console.error(e); bookedSlots = []; }
}

function renderBookingSection() {
    document.getElementById('hero-working-hours').textContent = `${pad(settings.startHour)}:00 - ${pad(settings.endHour)}:00`;

    // Services
    document.getElementById('service-selection-grid').innerHTML = CFG.services.map(srv => {
        const isSelected = srv.id === selectedServiceId;
        return `
            <div onclick="selectService('${srv.id}')" class="cursor-pointer p-4 rounded-2xl border transition flex items-center justify-between ${isSelected ? 'bg-roseGold/10 border-roseGold shadow-xs' : 'bg-cream/60 border-roseGold/15 hover:border-roseGold/50'}">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 shrink-0 rounded-xl ${isSelected ? 'bg-roseGold text-white' : 'bg-white text-roseGold'} flex items-center justify-center text-sm border border-roseGold/20">
                        <i class="fa-solid ${esc(srv.icon)}"></i>
                    </div>
                    <div>
                        <div class="font-bold text-xs sm:text-sm text-charcoal">${esc(L(srv.name))}</div>
                        <div class="text-[11px] text-muted">${esc(t('service.minutes', { n: srv.duration }))}</div>
                    </div>
                </div>
                <div class="font-bold text-sm text-roseDark whitespace-nowrap ms-2">${money(srv.price)}</div>
            </div>`;
    }).join('');

    // Next 10 days
    let dateHtml = '';
    for (let i = 0; i < 10; i++) {
        const d = new Date();
        d.setDate(d.getDate() + i);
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
    document.getElementById('date-pills-container').innerHTML = dateHtml;

    renderTimeSlots();
    updateBookingSummary();
}

function renderTimeSlots() {
    const slotsGrid = document.getElementById('time-slots-grid');
    const closedBanner = document.getElementById('closed-day-banner');
    const dayOfWeek = parseISODate(selectedDate).getDay();

    if (!settings.openDays.includes(dayOfWeek)) {
        slotsGrid.innerHTML = '';
        closedBanner.classList.remove('hidden');
        selectedTime = null;
        return;
    }
    closedBanner.classList.add('hidden');

    const now = new Date();
    const isToday = selectedDate === toISODate(now);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const step = settings.slotMinutes || 60;

    let html = '';
    for (let m = settings.startHour * 60; m < settings.endHour * 60; m += step) {
        const timeStr = hhmm(m);
        const isBooked = bookedSlots.includes(timeStr);
        const isPast = isToday && m <= nowMins;
        const isSelected = selectedTime === timeStr;

        if (isBooked || isPast) {
            html += `
                <button type="button" disabled class="py-2.5 px-2 rounded-xl ${isBooked ? 'bg-rose-50 border-rose-200 text-rose-400' : 'bg-gray-50 border-gray-200 text-gray-400'} border text-xs font-semibold cursor-not-allowed flex flex-col items-center">
                    <span class="line-through" dir="ltr">${timeStr}</span>
                    <span class="text-[10px] font-bold">${esc(isBooked ? t('slot.booked') : t('slot.past'))}</span>
                </button>`;
        } else {
            html += `
                <button type="button" onclick="selectTime('${timeStr}')" class="py-2.5 px-2 rounded-xl border text-xs font-bold transition flex flex-col items-center ${isSelected ? 'bg-roseGold text-white border-roseGold shadow-sm' : 'bg-emerald-50/60 border-emerald-300 text-emerald-900 hover:bg-emerald-100'}">
                    <span dir="ltr">${timeStr}</span>
                    <span class="text-[10px] font-medium ${isSelected ? 'text-white' : 'text-emerald-700'}">${esc(t('slot.available'))}</span>
                </button>`;
        }
    }
    slotsGrid.innerHTML = html;
}

function selectService(id) { selectedServiceId = id; renderBookingSection(); }
async function selectDate(dateStr) {
    selectedDate = dateStr;
    selectedTime = null;
    await refreshBookedSlots();
    renderBookingSection();
}
function selectTime(timeStr) { selectedTime = timeStr; renderTimeSlots(); updateBookingSummary(); }

function updateBookingSummary() {
    const srv = serviceById(selectedServiceId);
    document.getElementById('summary-service').textContent = srv ? L(srv.name) : '-';
    document.getElementById('summary-price').textContent = srv ? money(srv.price) : '-';
    const formattedDate = fmtDate(selectedDate, { day: 'numeric', month: 'long', year: 'numeric' });
    document.getElementById('summary-datetime').textContent = selectedTime
        ? t('summary.dateTime', { date: formattedDate, time: selectedTime })
        : t('summary.dateNoTime', { date: formattedDate });
}

async function handleBookingSubmit(e) {
    e.preventDefault();
    if (!selectedTime) { showToast(t('toast.pickTime'), 'error'); return; }

    const srv = serviceById(selectedServiceId);
    const btn = document.getElementById('booking-submit');
    btn.disabled = true;

    const apt = {
        customerName: document.getElementById('cust-name').value.trim(),
        phone: document.getElementById('cust-phone').value.trim(),
        email: document.getElementById('cust-email').value.trim(),
        note: document.getElementById('cust-note').value.trim(),
        consentMarketing: document.getElementById('cust-marketing').checked,
        serviceId: srv.id,
        serviceName: L(srv.name),
        price: srv.price,
        date: selectedDate,
        time: selectedTime,
        lang
    };

    try {
        await DB.bookAppointment(apt);
    } catch (err) {
        btn.disabled = false;
        if (err.code === 'SLOT_TAKEN') {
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
        footer: (sent.whatsapp || sent.email) ? t('wa.footerSent') : t('wa.footerDemo')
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
        <div class="product-card bg-white rounded-3xl p-5 border border-roseGold/20 shadow-sm flex flex-col justify-between">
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
                <button onclick="addToCart('${esc(prod.id)}')" class="px-4 py-2 rounded-full bg-charcoal text-white text-xs font-semibold hover:bg-roseDark transition flex items-center gap-1.5">
                    <i class="fa-solid fa-plus"></i> ${esc(t('products.add'))}
                </button>
            </div>
        </div>`).join('');
    updateCartUI();
}

function addToCart(prodId) {
    const prod = products.find(p => p.id === prodId);
    if (!prod) return;
    const existing = cart.find(c => c.id === prodId);
    if (existing) existing.qty += 1;
    else cart.push({ id: prod.id, name: L(prod.name), price: prod.price, qty: 1 });
    updateCartUI();
    showToast(t('toast.added', { name: L(prod.name) }));
}

function updateCartUI() {
    const totalQty = cart.reduce((s, c) => s + c.qty, 0);
    document.getElementById('cart-badge').textContent = totalQty;
    document.getElementById('store-cart-label').textContent = t('products.viewCart', { n: totalQty });
    // rest of the function continues in the original file...
}
