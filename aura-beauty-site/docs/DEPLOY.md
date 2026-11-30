# העלאה ל-GitHub ולאוויר | Deploy

## 1. GitHub
```bash
cd aura-beauty-site
git init
git add .
git commit -m "Initial site"
git branch -M main
git remote add origin https://github.com/<user>/aura-beauty-site.git
git push -u origin main
```
או בלי טרמינל: github.com ← New repository ← "uploading an existing file" ← גוררים את כל התיקייה.

## 2. פרסום (לבחור אחד)

| אפשרות | איך | הערה |
|---|---|---|
| **Netlify** (מומלץ) | app.netlify.com ← Add new site ← Import from GitHub ← Publish directory: `.` | חיבור דומיין בקלות, HTTPS אוטומטי |
| **Vercel** | vercel.com ← Add New ← Project ← בוחרים את ה-repo ← Framework: Other | |
| **GitHub Pages** | Settings ← Pages ← Branch: `main` / root | הכי פשוט, כתובת github.io |

כל push ל-`main` מעדכן את האתר אוטומטית ב-Netlify וב-Vercel.

## 3. דומיין
קונים דומיין (למשל `aura-beauty.co.il` ב-Box או ב-Domain The Net), ומחברים אותו בהגדרות Domain של Netlify או Vercel.

## 4. המשך עריכה עם AI
- **Claude Code / Cursor / Codex**: פותחים את התיקייה. הכלי קורא את `AGENTS.md` ושומר על הכללים (3 שפות, RTL, עיצוב).
- דוגמאות לבקשות:
  - "עדכן את פרטי העסק ב-config.js לפי content/BUSINESS-DETAILS.md"
  - "הוסף סקשן גלריה עם 6 תמונות מ-content/images/studio, בעיצוב הקיים ובשלוש השפות"
  - "הוסף קישור לביטול תור בהודעת האישור"
