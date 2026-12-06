/* =====================================================================
   SITE CONFIG — כל פרטי העסק, הטיפולים, המוצרים והחיבורים נמצאים כאן.
   Every business detail, service, product and integration lives here.
   Edit this file (not app.js) to change content.
   Text fields that appear on the site are objects: { he, en, tr }.
   ===================================================================== */
window.SITE_CONFIG = {
  defaultLang: 'he',               // 'he' | 'en' | 'tr'
  languages: ['he', 'en', 'tr'],
  currency: '₪',
  phoneCountryCode: '972',          // used to turn 050-... into +97250... for WhatsApp

  business: {
    name: { he: 'Altin Beauty', en: 'Altin Beauty', tr: 'Altin Beauty' },
    tagline: { he: 'טיפוח עור וקוסמטיקה', en: 'Skin Care & Cosmetics', tr: 'Cilt Bakımı & Kozmetik' },
    specialist: {
      name: 'Altin Alkan',
      firstName: 'Altin',
      experience: {
        he: '38+ שנות ניסיון באסתטיקה וטיפוח עור',
        en: '38+ years of aesthetics & skin-care experience',
        tr: '38+ Yıl Estetik & Cilt Bakımı Deneyimi'
      }
    },
    area: { he: 'פתח תקווה', en: 'Petach Tikva', tr: 'Petach Tikva' },
    address: {
      he: 'משה סנה, פתח תקווה, אם המושבות',
      en: 'Moshe Sneh, Petach Tikva, Em Hamoshavot',
      tr: 'Moshe Sneh, Petach Tikva, Em Hamoshavot'
    },
    phone: '0544476162',
    whatsapp: '058-647-6162',        // business WhatsApp number (shown + used for wa.me links)
    email: 'altinalkan68@gmail.com',
    instagram: 'https://www.instagram.com/z.altinbeauty/',                   // e.g. 'https://instagram.com/aura.beauty'
    mapsUrl: '',                     // Google Maps link to the studio
    about: {
      he: 'פרוטוקולים מודרניים לטיפוח העור ומוצרי המשך אישיים לבית — לעור בריא וזוהר.',
      en: 'Modern skin-care protocols and personalised home-care products for healthy, radiant skin.',
      tr: 'Modern cilt bakımı protokolleri ve kişiye özel ev devam ürünleri ile sağlıklı, ışıldayan bir cilt için yanınızdayız.'
    }
  },

  // Default opening hours. In Supabase mode the admin panel overrides these.
  // openDays: 0=Sunday ... 6=Saturday
  schedule: { startHour: 9, endHour: 18, openDays: [0, 1, 2, 3, 4], slotMinutes: 5 },
  reminderTime: '09:00',             // shown in admin; the actual sending runs in Make.com (docs/INTEGRATIONS.md)

  services: [
  {
    "id": "classic",
    "name": {
      "en": "Classic Facial",
      "he": "טיפול פנים קלאסי",
      "tr": "Klasik Cilt Bakımı"
    },
    "duration": 90,
    "price": 500,
    "icon": "fa-droplet"
  },
  {
    "id": "plasma",
    "sessions": 6,
    "name": {
      "en": "Plasma Anti-Aging Treatment",
      "he": "טיפול אנטי-אייג׳ינג בפלזמה",
      "tr": "Plazma ile Anti-Aging"
    },
    "duration": 120,
    "price": 600,
    "icon": "fa-wand-magic-sparkles"
  },
  {
    "id": "acupuncture",
    "sessions": 10,
    "name": {
      "en": "Cosmetic Acupuncture",
      "he": "דיקור קוסמטי",
      "tr": "Kozmetik Akupunktur"
    },
    "duration": 90,
    "price": 500,
    "icon": "fa-spa"
  },
  {
    "id": "mesotherapy",
    "name": {
      "en": "Mesotherapy",
      "he": "מזותרפיה",
      "tr": "Mezoterapi"
    },
    "duration": 90,
    "price": 500,
    "icon": "fa-spa"
  },
  {
    "id": "skin-tags",
    "name": {
      "en": "Skin Tag Treatment",
      "he": "טיפול בסרחי עור במחט",
      "tr": "İğne ile Et Beni Uygulaması"
    },
    "duration": 45,
    "price": 300,
    "icon": "fa-spa"
  },
  {
    "id": "massage",
    "name": {
      "en": "Hot Stone and Infrared Massage",
      "he": "עיסוי באבנים חמות ואינפרה אדום",
      "tr": "Sıcak Taş ve Kızılötesi Masaj"
    },
    "duration": 60,
    "price": 400,
    "icon": "fa-spa"
  },
  {
    "id": "brows",
    "name": {
      "en": "Eyebrow Shaping",
      "he": "עיצוב גבות",
      "tr": "Kaş Tasarımı"
    },
    "duration": 20,
    "price": 90,
    "icon": "fa-eye"
  },
  {
    "id": "brows-lip",
    "name": {
      "en": "Eyebrow and Upper Lip",
      "he": "עיצוב גבות ושפם",
      "tr": "Kaş ve Üst Dudak"
    },
    "duration": 25,
    "price": 120,
    "icon": "fa-eye"
  },
  {
    "id": "nose-ears",
    "name": {
      "en": "Nose and Ear Waxing",
      "he": "שעווה באף ובאוזניים",
      "tr": "Burun ve Kulak Ağdası"
    },
    "duration": 20,
    "price": 100,
    "icon": "fa-spa"
  },
  {
    "id": "threading",
    "name": {
      "en": "Full Face Threading",
      "he": "הסרת שיער מכל הפנים בחוט",
      "tr": "İple Tüm Yüz Epilasyonu"
    },
    "duration": 25,
    "price": 100,
    "icon": "fa-spa"
  },
  {
    "id": "electrolysis",
    "name": {
      "en": "Electrolysis (Per Area)",
      "he": "אפילציה במחט (לאזור)",
      "tr": "İğneli Epilasyon (Bölge Başına)"
    },
    "duration": 15,
    "price": 50,
    "icon": "fa-bolt"
  },
  {
    "id": "wax-legs",
    "name": {
      "en": "Leg Waxing",
      "he": "שעווה ברגליים",
      "tr": "Bacak Ağdası"
    },
    "duration": 20,
    "price": 150,
    "icon": "fa-spa"
  },
  {
    "id": "wax-arms",
    "name": {
      "en": "Arm Waxing",
      "he": "שעווה בידיים",
      "tr": "Kol Ağdası"
    },
    "duration": 15,
    "price": 100,
    "icon": "fa-spa"
  },
  {
    "id": "wax-bikini",
    "name": {
      "en": "Bikini Waxing",
      "he": "שעווה במפשעות",
      "tr": "Bikini Bölgesi Ağdası"
    },
    "duration": 20,
    "price": 150,
    "icon": "fa-spa"
  },
  {
    "id": "wax-back",
    "name": {
      "en": "Back Waxing",
      "he": "שעווה בגב",
      "tr": "Sırt Ağdası"
    },
    "duration": 15,
    "price": 150,
    "icon": "fa-spa"
  },
  {
    "id": "wax-chest",
    "name": {
      "en": "Abdomen and Chest Waxing",
      "he": "שעווה בבטן ובחזה",
      "tr": "Karın ve Göğüs Ağdası"
    },
    "duration": 20,
    "price": 150,
    "icon": "fa-spa"
  },
  {
    "id": "cellulite",
    "sessions": 10,
    "name": {
      "en": "Electrode Cellulite Treatment",
      "he": "טיפול בצלוליט באמצעות אלקטרודות",
      "tr": "Elektrotlarla Selülit Bakımı"
    },
    "duration": 60,
    "price": 150,
    "icon": "fa-spa"
  }
],

  // Base product catalogue. Products the admin adds in the panel are shown in addition to these.
  products: [
    { id: 'prd1', price: 189, image: 'https://images.unsplash.com/photo-1774772569470-b41fadf7eb55?w=800&h=800&fit=crop&q=80',
      name: { he: 'סרום לחות היאלורוני טהור', en: 'Pure Hyaluronic Acid Hydrating Serum', tr: 'Saf Hyaluronik Asit Nem Serumu' },
      desc: { he: 'פורמולה קלינית ללחות עמוקה בשכבות העור (30 מ"ל).', en: "Clinical formula delivering deep hydration to the skin's lower layers (30 ml).", tr: 'Cildin alt katmanlarına kadar yoğun nem sağlayan klinik formül (30 ml).' },
      tag: { he: 'רב מכר', en: 'Best Seller', tr: 'Çok Satan' } },
    { id: 'prd2', price: 210, image: 'https://images.unsplash.com/photo-1777730611102-766b6e5ec3cd?w=800&h=800&fit=crop&q=80',
      name: { he: 'קומפלקס ויטמין C להבהרה', en: 'Vitamin C Brightening Complex', tr: 'C Vitamini Aydınlatıcı Kompleks' },
      desc: { he: 'מפחית מראה כתמים ומעניק לעור זוהר מיידי.', en: 'Reduces the look of dark spots and gives instant radiance.', tr: 'Leke görünümünü azaltır ve cilde anında parlaklık kazandırır.' },
      tag: { he: 'המלצת המומחית', en: "Specialist's Pick", tr: 'Uzman Önerisi' } },
    { id: 'prd3', price: 95, image: 'https://images.unsplash.com/photo-1788688602339-317d6876cdf8?w=800&h=800&fit=crop&q=80',
      name: { he: 'טונר מי ורדים אורגני', en: 'Organic Rose Water Toner', tr: 'Organik Isparta Gül Suyu Toniği' },
      desc: { he: 'טונר מרגיע ומכווץ נקבוביות, 100% זיקוק טהור.', en: 'Soothing, pore-tightening toner — 100% pure distillation.', tr: 'Gözenekleri sıkılaştıran %100 saf distilasyon yatıştırıcı tonik.' },
      tag: { he: 'טבעי', en: 'Natural', tr: 'Doğal' } },
    { id: 'prd4', price: 160, image: 'https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=800&h=800&fit=crop&q=80',
      name: { he: 'קרם הגנה נגד כתמים SPF 50+', en: 'Anti-Spot Sunscreen SPF 50+', tr: 'Leke Karşıtı Güneş Koruyucu SPF 50+' },
      desc: { he: 'הגנה גבוהה יומיומית על בסיס מים, ללא שאריות לבנות.', en: 'Water-based daily high protection with no white cast.', tr: 'Beyaz iz bırakmayan, su bazlı günlük yüksek koruma.' },
      tag: { he: 'חדש', en: 'New', tr: 'Yeni' } }
  ],

  /* -------------------------------------------------------------------
     INTEGRATIONS — leave empty to run in demo mode (data stays in the
     visitor's browser only). See docs/INTEGRATIONS.md.
     Only PUBLIC keys go here (Supabase anon key, EmailJS public key).
     ------------------------------------------------------------------- */
  integrations: {
    supabase: { url: 'https://bxvdsmzgqshfpwzysfxr.supabase.co', anonKey: 'sb_publishable_NSIqjxQJzjjJRxJzmfUtqw_TzcUVxGN' },
    whatsappWebhookUrl: '',          // Make.com / n8n / Zapier webhook that sends WhatsApp (and optionally email)
    emailjs: { publicKey: '', serviceId: '', bookingTemplateId: '', orderTemplateId: '' }
  }
};
