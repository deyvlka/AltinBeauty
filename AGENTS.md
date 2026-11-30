# AGENTS.md — instructions for AI coding tools

Read this before editing. (Claude Code, Cursor, Codex, Copilot, Windsurf all pick this up.)

## What this is
A static, no-build website for a beauty / cosmetics studio:
- Customer storefront: online booking calendar (service → date → free slot → details) and a small product shop.
- Specialist admin panel: appointments, opening hours, client database + campaigns, products & orders.
- Languages: Hebrew (default, RTL), English, Turkish. Switcher in the header, `?lang=en` URL param, choice saved in localStorage.
- Notifications: WhatsApp + email confirmations and reminders via webhook (Make.com) and/or EmailJS.
- Data: Supabase when configured, otherwise localStorage demo mode.

## File map
| File | Role | Edit when |
|---|---|---|
| `index.html` | Markup only. Text comes from `data-i18n*` attributes and `data-biz` fields | Layout/section changes |
| `assets/css/styles.css` | Small custom CSS (glass nav, fade-in, RTL tweaks). Tailwind via CDN | Rarely |
| `assets/js/config.js` | **All business content**: name, contact, hours, services, products, integration keys | Content changes |
| `assets/js/i18n.js` | **All UI strings** in `he`, `en`, `tr` | Any visible text |
| `assets/js/data.js` | Storage layer: `Local` (localStorage) and `Remote` (Supabase), same async API on `window.DB` | Data/model changes |
| `assets/js/notify.js` | WhatsApp webhook + EmailJS + wa.me links, on `window.Notify` | Messaging changes |
| `assets/js/app.js` | Rendering + event handlers (globals used by `onclick`) | Behaviour changes |
| `supabase/schema.sql` | Tables, RLS, RPCs (`get_booked_slots`, `book_appointment`, `place_order`), `reminders_due` view | Backend changes |
| `content/BUSINESS-DETAILS.md` | Checklist of real business info to collect | — |
| `docs/INTEGRATIONS.md` | Setup for Supabase, Make.com/WhatsApp, EmailJS | — |

Script load order matters: config → i18n → data → notify → app.

## Rules
1. **Keep the design.** Do not change the colour tokens (`cream, sand, roseGold, roseDark, charcoal, muted, whatsapp`), fonts, radii (`rounded-2xl/3xl`) or overall layout unless asked.
2. **No hard-coded visible text.** Every new string gets a key in `i18n.js` in **all three** languages. Business data goes in `config.js` as `{ he, en, tr }`.
3. **RTL-safe Tailwind only:** use logical classes `ms-/me-/ps-/pe-/start-/end-/text-start/text-end`. Never `ml-/mr-/left-/right-/text-left/text-right/space-x-*`.
4. Phone numbers, emails and times get `dir="ltr"`.
5. **Escape user data** with `esc()` before putting it in `innerHTML`.
6. All `DB.*` methods are async and must exist in both `Local` and `Remote` with the same shape.
7. Customer messages are rendered in the **customer's** language (`apt.lang`), not the admin's current UI language. Use `tl(lang, key, vars)`.
8. Never put secrets in the frontend. Only the Supabase **anon** key and EmailJS **public** key belong in `config.js`.
9. No build step, no framework. If a migration to React/Next is requested, keep `config.js` + `i18n.js` as the content source.
10. Marketing consent checkbox must stay unchecked by default (Israeli anti-spam law).

## Run locally
```bash
npx serve .        # or: python3 -m http.server 8000
```
Open http://localhost:8000 (demo mode). Admin panel: header button, or `/#admin`.

## Publishing
- The live site is https://deyvlka.github.io/AltinBeauty/. `.github/workflows/deploy.yml` deploys it on every push to `main` (about 1 minute).
- To publish a change: `git pull` first, then commit and `git push origin main`. Nothing else is needed.
- Do not add or edit `?v=` on CSS/JS links in `index.html`; the deploy stamps them with the commit id so a normal refresh shows the newest version.

## Test checklist before committing
- [ ] Switch he → en → tr: no missing keys (a missing key shows the raw key, e.g. `booking.title`).
- [ ] Hebrew renders RTL and icons/margins sit on the correct side.
- [ ] Book a slot → it shows as booked; booking the same slot again is refused.
- [ ] Today's past hours are disabled; closed days show the banner.
- [ ] Cart → checkout → order appears in admin.
- [ ] Admin: cancel reopens the slot; schedule change updates the calendar; CSV opens in Excel with Hebrew intact.
- [ ] No console errors.

## Ideas backlog (not built yet)
- Customer self-cancel / reschedule link in the confirmation message.
- Block multiple slots for services longer than `slotMinutes`.
- Online payment / deposit (Stripe, Meshulam, Grow / Tranzila for Israel).
- Gallery & testimonials sections, accessibility widget, privacy & accessibility pages.
- Google Calendar sync for the specialist.
