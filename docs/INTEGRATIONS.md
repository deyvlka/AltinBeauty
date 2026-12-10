<!-- Historical guide; do not execute legacy setup instructions. -->
> **Archived setup guide — do not follow as a live deployment procedure.** The current production schema, access policies, and WhatsApp automation are managed via reviewed Supabase migrations and Edge Functions. Never rerun the retired bootstrap or expose a service-role key. See [security and maintenance](SECURITY.md).

# חיבורים: יומן משותף, וואטסאפ ומייל | Integrations

בלי חיבורים האתר רץ ב**מצב דמו**: הכל עובד, אבל הנתונים נשמרים רק בדפדפן של מי שגולש, והודעות לא נשלחות באמת.
כדי שזה יעבוד כאתר אמיתי צריך 3 חיבורים. כל ההגדרות נכנסות ל-`assets/js/config.js` תחת `integrations`.

| מה | למה | כלי | עלות |
|---|---|---|---|
| יומן משותף | שכל הלקוחות יראו את אותן שעות תפוסות, ופאנל עם סיסמה | Supabase | חינם בהתחלה |
| וואטסאפ | אישור מיידי + תזכורת בבוקר | Make.com + ספק וואטסאפ | ~0-25$ לחודש |
| מייל | אישור תור/הזמנה במייל | EmailJS (או דרך Make) | חינם עד 200 מיילים לחודש |

---

## 1. Supabase: יומן משותף + כניסת מנהלת

1. פותחים פרויקט ב-[supabase.com](https://supabase.com) (אזור Frankfurt).
2. Retired: do not execute `supabase/schema.sql`. Use a verified schema export and reviewed migrations.
3. Authentication ← Providers ← Email ← מכבים את **Allow new users to sign up**.
4. Authentication ← Users ← Add user ← מייל וסיסמה של הקוסמטיקאית.
5. Project Settings ← API ← מעתיקים ל-config:
   ```js
   supabase: { url: 'https://xxxx.supabase.co', anonKey: 'eyJ...' }
   ```
   המפתח `anon` ציבורי ובטוח לשים באתר. **לעולם לא** לשים את `service_role` באתר.

מה מקבלים: מניעת כפל הזמנות ברמת מסד הנתונים, לקוחות לא רואות פרטים של לקוחות אחרות (רק אילו שעות תפוסות), ופאנל ניהול שנכנסים אליו עם סיסמה.

## 2. וואטסאפ אוטומטי דרך Make.com

האתר שולח אירוע JSON ל-webhook אחד, ו-Make שולח את ההודעה. כך אפשר להחליף ספק וואטסאפ בלי לגעת בקוד.

### בחירת ספק וואטסאפ

| ספק | יתרון | חיסרון |
|---|---|---|
| **Green API** | הכי פשוט, מחברים מספר קיים עם QR, טקסט חופשי | לא רשמי של Meta, יש סיכון לחסימת המספר בשליחה המונית |
| **WhatsApp Cloud API (Meta)** | רשמי ויציב | הודעות יזומות דורשות **תבניות מאושרות מראש** (אישור, תזכורת, הזמנה) בכל שפה |
| **Twilio / 360dialog** | רשמי, תמיכה טובה | אותה דרישת תבניות, ועלות גבוהה יותר |

המלצה: להתחיל עם Green API לאישורים ותזכורות. לקמפיינים המוניים לעבור ל-API הרשמי.

### הקמת התרחיש ב-Make

1. Create scenario ← מודול **Webhooks › Custom webhook** ← מעתיקים את הכתובת.
2. ב-config: `whatsappWebhookUrl: 'https://hook.eu2.make.com/...'`
3. מבצעים הזמנה אחת באתר כדי ש-Make "ילמד" את מבנה הנתונים.
4. מוסיפים **Router** לפי `event`:
   - `booking.confirmed`, `order.received`, `appointment.reminder` ← שליחת וואטסאפ אל `to.phoneE164` עם הטקסט `message`.
   - אם `emailHandled` = false ← גם **Email › Send** אל `to.email` עם `subject` ו-`message`.
   - `campaign` ← **Iterator** על `recipients` ← שליחה לכל נמענת (`phoneE164`, `message`).
5. (מומלץ) עוד הודעת וואטסאפ אל `businessWhatsapp`: "תור חדש: ..." כדי שהקוסמטיקאית תקבל התראה.

### מבנה האירוע שהאתר שולח

```json
{
  "event": "booking.confirmed",
  "lang": "he",
  "brand": "Aura Beauty",
  "businessWhatsapp": "972505550199",
  "to": { "name": "נועה", "phone": "050-1234567", "phoneE164": "972501234567", "email": "noa@x.com" },
  "message": "שלום נועה 🌸 ... (כבר בשפה של הלקוחה)",
  "subject": "אישור תור – Aura Beauty",
  "details": { "service": "...", "date": "...", "date_iso": "2026-12-03", "time": "11:00", "price": "450 ₪" },
  "emailHandled": false,
  "sentAt": "2026-11-30T10:00:00Z"
}
```

### תזכורת אוטומטית בבוקר (תרחיש שני ב-Make)

1. Trigger: **Schedule** כל יום ב-09:00 (Asia/Jerusalem).
2. **Supabase › Search rows** בטבלה/ב-view `reminders_due` (מתחברים עם `service_role` key, רק בתוך Make).
3. Iterator ← שליחת וואטסאפ לכל שורה. את הטקסט בונים לפי `lang` (עברית/אנגלית/טורקית, אותם נוסחים כמו `msg.reminder` ב-`i18n.js`).
4. **Supabase › Update row** ← `reminder_sent = true`.

## 3. אישור במייל דרך EmailJS (אופציונלי)

אם לא רוצים לשלוח מייל דרך Make:

1. נרשמים ל-[emailjs.com](https://www.emailjs.com) ← Add Email Service (Gmail של העסק).
2. יוצרים 2 תבניות: `booking` ו-`order`. משתנים זמינים:
   `{{to_name}} {{to_email}} {{subject}} {{message}} {{brand}} {{service}} {{date}} {{time}} {{price}} {{address}} {{order_no}} {{total}} {{items}}`
   ב-To Email של התבנית: `{{to_email}}`. ב-Subject: `{{subject}}`.
3. ב-config:
   ```js
   emailjs: { publicKey: '...', serviceId: 'service_xxx', bookingTemplateId: 'template_booking', orderTemplateId: 'template_order' }
   ```
4. כשה-EmailJS מחובר, האתר שולח `emailHandled: true` ל-Make כדי שלא יישלח מייל כפול.

## בדיקה אחרי החיבור

- [ ] הזמנת תור מטלפון אחד ← השעה מופיעה "תפוס" גם בטלפון אחר.
- [ ] הודעת וואטסאפ הגיעה תוך דקה, בשפה שבה נקבע התור.
- [ ] מייל אישור הגיע (לבדוק גם בספאם).
- [ ] פאנל הניהול מבקש סיסמה.
- [ ] בפאנל, ב"סטטוס חיבורים", שלושת החיבורים מסומנים "מחובר".
