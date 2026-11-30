/* =====================================================================
   NOTIFICATIONS — WhatsApp + email.
   1. WhatsApp (and optionally email) go through ONE webhook
      (Make.com / n8n / Zapier). The site POSTs a JSON event; the scenario
      sends the message with your WhatsApp provider. See docs/INTEGRATIONS.md.
   2. Email can also be sent straight from the browser with EmailJS.
      If EmailJS is configured, the webhook payload says emailHandled:true
      so the scenario doesn't send a duplicate email.
   Every message text is already rendered in the client's language.
   ===================================================================== */
(function () {
  const C = window.SITE_CONFIG;
  const I = C.integrations;

  function toE164(phone) {
    let d = String(phone || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    else if (d.startsWith('0')) d = C.phoneCountryCode + d.slice(1);
    else if (d.length <= 9) d = C.phoneCountryCode + d;
    return d;
  }

  const whatsappEnabled = () => !!I.whatsappWebhookUrl;
  const emailEnabled = () => !!(I.emailjs && I.emailjs.publicKey && I.emailjs.serviceId && window.emailjs);

  async function postWebhook(payload) {
    if (!whatsappEnabled()) return false;
    try {
      const res = await fetch(I.whatsappWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      });
      return res.ok;
    } catch (e) { console.warn('webhook failed', e); return false; }
  }

  async function sendEmailJS(templateId, params) {
    if (!emailEnabled() || !templateId || !params.to_email) return false;
    try {
      await window.emailjs.send(I.emailjs.serviceId, templateId, params, { publicKey: I.emailjs.publicKey });
      return true;
    } catch (e) { console.warn('email failed', e); return false; }
  }

  /**
   * event:   'booking.confirmed' | 'order.received' | 'appointment.reminder' | 'campaign'
   * data:    { lang, to:{name, phone, email}, message, subject, details:{...}, templateId }
   */
  async function send(event, data) {
    const emailByBrowser = await sendEmailJS(data.templateId, {
      to_name: data.to.name,
      to_email: data.to.email,
      subject: data.subject || '',
      message: data.message,
      brand: data.brand,
      ...(data.details || {})
    });
    const whatsappSent = await postWebhook({
      event,
      lang: data.lang,
      brand: data.brand,
      businessWhatsapp: toE164(C.business.whatsapp),
      to: { ...data.to, phoneE164: toE164(data.to.phone) },
      message: data.message,
      subject: data.subject || '',
      details: data.details || {},
      emailHandled: emailByBrowser,
      sentAt: new Date().toISOString()
    });
    return { whatsapp: whatsappSent, email: emailByBrowser };
  }

  async function campaign({ channel, title, recipients, brand }) {
    return postWebhook({ event: 'campaign', channel, title, brand, recipients: recipients.map(r => ({ ...r, phoneE164: toE164(r.phone) })), sentAt: new Date().toISOString() });
  }

  function waLink(phone, text) { return `https://wa.me/${toE164(phone)}?text=${encodeURIComponent(text)}`; }

  window.Notify = { send, campaign, waLink, toE164, whatsappEnabled, emailEnabled };
})();
