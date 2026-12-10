# Aura Beauty: אתר קביעת תורים וחנות | Booking & Shop Website

אתר לקוסמטיקאית: יומן תורים אונליין, חנות מוצרים, פאנל ניהול, ואישורים ותזכורות בוואטסאפ ובמייל.
עברית כברירת מחדל, עם אנגלית וטורקית.

A beauty-studio website with an online booking calendar, product shop, admin panel and WhatsApp + email confirmations. Hebrew (RTL) by default, plus English and Turkish.

## מבנה | Structure
```
index.html                  האתר | the site
assets/css/styles.css       עיצוב נוסף | extra styles
assets/js/config.js         פרטי העסק, טיפולים, מוצרים, חיבורים | business content & keys
assets/js/i18n.js           כל הטקסטים ב-3 שפות | all UI text (he/en/tr)
assets/js/data.js           שמירת נתונים (דמו / Supabase) | storage layer
assets/js/notify.js         וואטסאפ + מייל | notifications
assets/js/app.js            לוגיקה | app logic
supabase/schema.sql         retired bootstrap (do not execute)
content/BUSINESS-DETAILS.md מה צריך לאסוף מהלקוחה | info to collect
content/images/             תמונות | images
docs/INTEGRATIONS.md        חיבור Supabase, וואטסאפ, מייל | integration guide
docs/DEPLOY.md              העלאה לאוויר | deployment
AGENTS.md / CLAUDE.md       הוראות לכלי AI | rules for AI coding tools
```

## הפעלה מקומית | Run locally
פותחים את `index.html` בדפדפן, או:
```bash
npx serve .
```

## שלבים לעלייה לאוויר | Go-live steps
1. למלא את `content/BUSINESS-DETAILS.md` ולעדכן את `assets/js/config.js`.
2. Historical integration guide: `docs/INTEGRATIONS.md` (not a current setup procedure). See `docs/SECURITY.md`.
3. להעלות ל-GitHub ולפרסם לפי `docs/DEPLOY.md`.
4. להוסיף מדיניות פרטיות, הצהרת נגישות ומדיניות ביטולים.
