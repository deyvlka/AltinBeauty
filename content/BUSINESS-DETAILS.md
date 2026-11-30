# פרטי העסק שהאתר צריך להציג | Business Details Checklist

כל מה שמופיע באתר מגיע מקובץ אחד: `assets/js/config.js`.
ממלאים את הטבלה כאן מול הקוסמטיקאית, ואז מעבירים לקובץ (או נותנים לכלי ה-AI: "עדכן את config.js לפי content/BUSINESS-DETAILS.md").

כל טקסט שמוצג באתר צריך 3 גרסאות: עברית / English / Türkçe.

---

## 1. זהות העסק | Brand

| שדה | שדה ב-config | ערך נוכחי (דמו) | ערך אמיתי |
|---|---|---|---|
| שם העסק (3 שפות) | `business.name` | Aura Beauty / Aura Güzellik | |
| שורת תיאור קצרה | `business.tagline` | טיפוח עור וקוסמטיקה | |
| טקסט "אודות" לפוטר | `business.about` | פרוטוקולים מודרניים... | |
| לוגו (PNG/SVG שקוף) | `content/images/logo.svg` | אייקון ספא | |

## 2. המומחית | Specialist

| שדה | שדה ב-config | ערך נוכחי | ערך אמיתי |
|---|---|---|---|
| שם מלא | `business.specialist.name` | Selin Yılmaz | |
| שם פרטי (לברכה בפאנל) | `business.specialist.firstName` | Selin | |
| ניסיון / הסמכות (3 שפות) | `business.specialist.experience` | 12+ שנות ניסיון | |
| תמונת פרופיל | `content/images/specialist.jpg` | אין | |

## 3. יצירת קשר ומיקום | Contact & Location

| שדה | שדה ב-config | ערך נוכחי | ערך אמיתי |
|---|---|---|---|
| טלפון | `business.phone` | 03-555-0199 | |
| וואטסאפ עסקי | `business.whatsapp` | 050-555-0199 | |
| אימייל | `business.email` | hello@aura-beauty.example | |
| כתובת מלאה (3 שפות) | `business.address` | רחוב דיזנגוף 100, תל אביב | |
| אזור / שכונה לכרטיס (3 שפות) | `business.area` | תל אביב | |
| קישור Google Maps | `business.mapsUrl` | ריק | |
| אינסטגרם | `business.instagram` | ריק | |
| קידומת מדינה לוואטסאפ | `phoneCountryCode` | 972 | |
| מטבע | `currency` | ₪ | |

## 4. שעות פעילות | Opening Hours

| שדה | שדה ב-config | ערך נוכחי | ערך אמיתי |
|---|---|---|---|
| שעת פתיחה | `schedule.startHour` | 9 | |
| שעת סגירה | `schedule.endHour` | 18 | |
| ימי פעילות (0=ראשון ... 6=שבת) | `schedule.openDays` | א'-ה' | |
| אורך משבצת בדקות | `schedule.slotMinutes` | 60 | |
| שעת תזכורת בבוקר | `reminderTime` | 09:00 | |

אחרי חיבור Supabase, הקוסמטיקאית משנה שעות וימים בעצמה מפאנל הניהול.

## 5. טיפולים | Services (`services`)

לכל טיפול: שם ב-3 שפות, משך בדקות, מחיר, אייקון (Font Awesome).

| # | שם בעברית | English | Türkçe | דקות | מחיר |
|---|---|---|---|---|---|
| 1 | טיפול פנים עמוק Hydrafacial | Hydrafacial Deep Cleansing Facial | Hydrafacial Derin Cilt Bakımı | 60 | 450 |
| 2 | טיפול קולגן אנטי-אייג'ינג | Anti-Aging Collagen Treatment | Anti-Aging Kolajen Bakımı | 60 | 520 |
| 3 | לק ג'ל ומניקור רפואי | Gel Polish & Medical Manicure | Kalıcı Oje & Medikal Manikür | 45 | 180 |
| 4 | הרמת ריסים ועיצוב | Silk Lash Lift & Styling | İpek Kirpik Lifting & Tasarım | 90 | 280 |
| 5 | הסרת שיער בלייזר (אזור) | Area Laser Hair Removal | Bölgesel Lazer Epilasyon | 30 | 250 |
| 6 | פרוטוקול פיגמנטציה ואקנה | Pigmentation & Acne Protocol | Leke & Akne Protokolü | 60 | 400 |

## 6. מוצרים | Products (`products`)

לכל מוצר: שם, תיאור ותגית ב-3 שפות, מחיר, תמונה (`content/images/products/<id>.jpg` ובשדה `image`).
מוצרים שהקוסמטיקאית מוסיפה בפאנל נשמרים במסד הנתונים ומוצגים בנוסף לאלה.

## 7. טקסטים משפטיים | Legal (חובה לפני עלייה לאוויר)

- [ ] **מדיניות פרטיות**: האתר אוסף שם, טלפון ומייל (חוק הגנת הפרטיות ותקנות אבטחת מידע).
- [ ] **הצהרת נגישות** ורכיב נגישות: חובה לעסק שנותן שירות לציבור בישראל.
- [ ] **מדיניות ביטולים**: כמה זמן מראש אפשר לבטל, והאם יש דמי ביטול.
- [ ] **תנאי רכישה ומשלוח** לחנות המוצרים.
- [ ] **הסכמה לדיוור**: תיבת הסימון לדיוור כבר לא מסומנת מראש (חוק הספאם). לשמור על זה.

## 8. תמונות | Images (`content/images/`)

- [ ] לוגו
- [ ] תמונת המומחית
- [ ] 3-6 תמונות של הסטודיו (גלריה אופציונלית)
- [ ] תמונה לכל מוצר, ריבועית, 800x800 לפחות
- [ ] תמונת שיתוף לרשתות (Open Graph), 1200x630
