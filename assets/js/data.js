/* =====================================================================
   DATA LAYER — one interface, two backends.
   - Local (demo): localStorage, only this browser sees the data.
   - Supabase (production): shared calendar for every visitor + admin login.
   The active backend is chosen automatically from config.integrations.supabase.
   All methods are async and use camelCase objects:
     appointment: { id, customerName, phone, email, serviceId, serviceName, price,
                    date 'YYYY-MM-DD', time 'HH:MM', note, consentMarketing, lang, status }
     product:     { id, name{he,en,tr}, desc{...}, tag{...}, price }
     order:       { id, orderNo, customerName, phone, email, address, items[], total, lang, date }
     customer:    { name, phone, email, visits, consentMarketing, lang }
   ===================================================================== */
(function () {
  const C = window.SITE_CONFIG;
  const LS_KEY = 'aura_beauty_db_v2';

  const pad = n => String(n).padStart(2, '0');
  const toISODate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const daysFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return toISODate(d); };
  const uid = p => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  function slotTakenError() { const e = new Error('SLOT_TAKEN'); e.code = 'SLOT_TAKEN'; return e; }

  /* ------------------------------ LOCAL ------------------------------ */
  function demoSeed() {
    const svc = id => C.services.find(s => s.id === id);
    const apt = (id, name, phone, email, sid, date, time, note, lang) => ({
      id, customerName: name, phone, email, serviceId: sid, serviceName: svc(sid).name[lang] || svc(sid).name.he,
      price: svc(sid).price, date, time, note, consentMarketing: true, lang, status: 'confirmed'
    });
    return {
      settings: { ...C.schedule },
      extraProducts: [],
      appointments: [
        
      ],
      customers: [
        { name: 'נועה לוי', phone: '050-411-2233', email: 'noa@example.com', visits: 3, consentMarketing: true, lang: 'he' },
        { name: 'Elif Şahin', phone: '054-890-1245', email: 'elif@example.com', visits: 1, consentMarketing: true, lang: 'tr' },
        { name: 'Maya Cohen', phone: '052-321-9876', email: 'maya@example.com', visits: 2, consentMarketing: false, lang: 'en' }
      ],
      orders: [
        { id: 'ord-1', orderNo: 'ORD-1001', customerName: 'נועה לוי', phone: '050-411-2233', email: 'noa@example.com',
          address: 'איסוף מהסטודיו', items: [{ name: C.products[0].name.he, qty: 1, price: C.products[0].price }],
          total: C.products[0].price, lang: 'he', date: daysFromNow(0) }
      ]
    };
  }

  function upsertCustomerLocal(db, { customerName, phone, email, consentMarketing, lang }) {
    const existing = db.customers.find(c => c.phone === phone || (email && c.email === email));
    if (existing) {
      existing.visits = (existing.visits || 0) + 1;
      existing.name = customerName;
      if (email) existing.email = email;
      existing.consentMarketing = !!consentMarketing;
      existing.lang = lang;
    } else {
      db.customers.push({ name: customerName, phone, email: email || '', visits: 1, consentMarketing: !!consentMarketing, lang });
    }
  }

  const Local = {
    mode: 'local',
    _db: null,
    _load() {
      if (this._db) return this._db;
      try {
        const saved = localStorage.getItem(LS_KEY);
        this._db = saved ? JSON.parse(saved) : demoSeed();
      } catch (e) { this._db = demoSeed(); }
      return this._db;
    },
    _save() { try { localStorage.setItem(LS_KEY, JSON.stringify(this._db)); } catch (e) { console.warn('save failed', e); } },

    async init() { this._load(); },
    async isAdmin() { return true; },
    async login() { return true; },
    async logout() {},

    async getSettings() { return { ...C.schedule, ...this._load().settings }; },
    async saveSettings(s) { this._load().settings = s; this._save(); },

    async getProducts() { return [...this._load().extraProducts, ...C.products]; },
    async addProduct(p) {
      const prod = { id: uid('prd'), ...p };
      this._load().extraProducts.unshift(prod); this._save(); return prod;
    },

    async getBookedSlots(date) {
      return this._load().appointments.filter(a => a.date === date && a.status === 'confirmed').map(a => a.time);
    },
    async bookAppointment(a) {
      const db = this._load();
      if (db.appointments.some(x => x.date === a.date && x.time === a.time && x.status === 'confirmed')) throw slotTakenError();
      const apt = { id: uid('apt'), status: 'confirmed', createdAt: new Date().toISOString(), ...a };
      db.appointments.push(apt);
      upsertCustomerLocal(db, a);
      this._save();
      return apt;
    },
    async getAppointments() { return this._load().appointments.filter(a => a.status === 'confirmed'); },
    async cancelAppointment(id) {
      const a = this._load().appointments.find(x => x.id === id);
      if (a) a.status = 'cancelled';
      this._save();
    },

    async placeOrder(o) {
      const db = this._load();
      const order = { id: uid('ord'), orderNo: 'ORD-' + (1001 + db.orders.length), date: toISODate(new Date()), ...o };
      db.orders.unshift(order);
      upsertCustomerLocal(db, { customerName: o.customerName, phone: o.phone, email: o.email, consentMarketing: o.consentMarketing, lang: o.lang });
      this._save();
      return order;
    },
    async getOrders() { return this._load().orders; },
    async getCustomers() { return this._load().customers; },

    reset() { try { localStorage.removeItem(LS_KEY); } catch (e) {} this._db = null; }
  };

  /* ----------------------------- SUPABASE ---------------------------- */
  const mapApt = r => ({
    id: r.id, customerName: r.customer_name, phone: r.phone, email: r.email, serviceId: r.service_id, serviceIds: r.service_ids,
    durationMinutes: r.duration_minutes, serviceName: r.service_name, price: r.price==null?null:Number(r.price), date: r.date, time: r.time, note: r.note,
    lang: r.lang, status: r.status, attendanceResponse: r.attendance_response, whatsappConsent: r.whatsapp_consent
  });
  const mapProduct = r => ({ id: r.id, name: r.name, desc: r.description, tag: r.tag, price: Number(r.price), image: r.image });
  const mapOrder = r => ({
    id: r.id, orderNo: r.order_no, customerName: r.customer_name, phone: r.phone, email: r.email,
    address: r.address, items: r.items || [], total: Number(r.total), status: r.status, lang: r.lang, date: (r.created_at || '').slice(0, 10)
  });
  const mapCustomer = r => ({
    id: r.id, name: r.name, phone: r.phone, email: r.email, visits: r.visits, needlePaid: r.needle_paid, consentMarketing: r.consent_marketing, lang: r.lang, archivedAt: r.pro_archived_at || null
  });
  function check({ data, error }) { if (error) throw error; return data; }
  async function allRows(build){const rows=[];const size=500;for(let start=0;start<50000;start+=size){const batch=check(await build().range(start,start+size-1));if(!Array.isArray(batch))throw Error('READ_FAILED');rows.push(...batch);if(batch.length<size)return rows;}throw Error('READ_LIMIT');}

  const Remote = {
    mode: 'supabase',
    sb: null,
    async init() {
      const mode=document.documentElement.dataset.app;
      const auth=mode==='pro'?{storageKey:'altin-beauty-pro-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}:mode==='customer'?{storageKey:'altin-beauty-public-auth',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}:{};
      this.sb = window.supabase.createClient(C.integrations.supabase.url, C.integrations.supabase.anonKey,{auth});
    },
    async isAdmin() { const { data, error } = await this.sb.auth.getUser(); return !error && data?.user?.app_metadata?.role === 'admin'; },
    async login(email, password) {
      const { error } = await this.sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (!(await this.isAdmin())) { await this.sb.auth.signOut(); throw new Error('ADMIN_REQUIRED'); }
      return true;
    },
    async logout() { const {error}=await this.sb.auth.signOut(); if(error)throw error; },

    async getSettings() {
      const early = window.earlyScheduleRequest;
      window.earlyScheduleRequest = null;
      const prefetched = early ? await early : null;
      const { data, error } = prefetched ? {data:prefetched,error:null} : await this.sb.from('settings').select('start_hour,end_hour,open_days,daily_hours').eq('id', 1).maybeSingle();
      if (error || !data) throw error || new Error('SETTINGS_NOT_FOUND');
      return { ...C.schedule, startHour: data.start_hour, endHour: data.end_hour, openDays: data.open_days, dailyHours: data.daily_hours || {} };
    },
    async saveSettings(s) {
      check(await this.sb.from('settings').upsert({
        id: 1, start_hour: s.startHour, end_hour: s.endHour, open_days: s.openDays, daily_hours: s.dailyHours || {}, updated_at: new Date().toISOString()
      }));
    },

    async getProducts() {
      const { data, error } = await this.sb.from('products').select('*').eq('active', true).order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).map(mapProduct);
    },
    async addProduct(p) {
      const row = check(await this.sb.from('products')
        .insert({ name: p.name, description: p.desc, tag: p.tag, price: p.price }).select().single());
      return mapProduct(row);
    },

    async getBookedSlots(date) {
      const rows = check(await this.sb.rpc('get_booked_slots', { p_date: date }));
      return (rows || []).map(r => r.time);
    },
    async bookAppointment(a) {
      const { data, error } = await this.sb.rpc('book_appointment', { p: {
        customer_name: a.customerName, phone: a.phone, email: a.email, service_id: a.serviceId, service_ids: a.serviceIds || [a.serviceId], electrolysis_regions: a.electrolysisRegions || 1,
        service_name: a.serviceName, price: a.price, date: a.date, time: a.time, note: a.note,
        ...(a.expectedDuration!=null?{expected_duration:a.expectedDuration,expected_base_price:a.price}:{}),
        consent_marketing: !!a.consentMarketing, whatsapp_consent: a.whatsappConsent === true, lang: a.lang
      } });
      if (error) {
        if (error.code === '23505' || /SLOT_TAKEN|duplicate/i.test(error.message || '')) throw slotTakenError();
        throw error;
      }
      return { ...a, id: data, status: 'confirmed' };
    },
    async getAppointments() {
      const rows = await allRows(()=>this.sb.from('appointments').select('*').eq('status', 'confirmed')
        .gte('date', daysFromNow(-30)).order('date').order('time').order('id'));
      return rows.map(mapApt);
    },
    async cancelAppointment(id) {
      check(await this.sb.from('appointments').update({ status: 'cancelled' }).eq('id', id));
    },

    async placeOrder(o) {
      const { data, error } = await this.sb.rpc('place_order', { p: {
        customer_name: o.customerName, phone: o.phone, email: o.email, address: o.address,
        items: o.items, total: o.total, lang: o.lang, consent_marketing: !!o.consentMarketing
      } });
      if (error) throw error;
      return { ...o, orderNo: data, date: toISODate(new Date()) };
    },
    async getOrders() {
      return check(await this.sb.from('orders').select('*').order('created_at', { ascending: false }).limit(200)).map(mapOrder);
    },
    async getCustomers() {
      return (await allRows(()=>this.sb.from('customers').select('*').order('created_at', { ascending: false }).order('id'))).map(mapCustomer);
    },

    reset() {}
  };

  const sbCfg = C.integrations.supabase || {};
  const useRemote = !!(sbCfg.url && sbCfg.anonKey);
  window.DB = useRemote ? Remote : Local;
  window.DBUtils = { toISODate, daysFromNow };
})();
