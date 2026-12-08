// Policy pages that payment providers (Razorpay) check before allowing live payments.
// Business details come from environment variables so nothing needs editing in code:
// SITE_NAME, OWNER_NAME (your legal name or business name), CONTACT_EMAIL, CONTACT_PHONE, BUSINESS_ADDRESS, PLATFORM_FEE_PERCENT.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function cfg(env) {
  const miss = n => `<mark>[${n} not set yet: add it in Render → Environment]</mark>`;
  const v = (k, n) => env[k] ? esc(env[k]) : miss(n || k);
  return {
    site: esc(env.SITE_NAME || 'Jyotish Kundli'), owner: v('OWNER_NAME'), email: v('CONTACT_EMAIL'), phone: v('CONTACT_PHONE'),
    address: v('BUSINESS_ADDRESS'), emailRaw: env.CONTACT_EMAIL || '', fee: Math.max(0, Math.min(90, parseFloat(env.PLATFORM_FEE_PERCENT || '0') || 0)),
    updated: esc(env.POLICY_DATE || '8 December 2026')
  };
}

const PAGES = {
  terms: ['Terms and conditions', c => `
<p>These terms apply when you use ${c.site} (the “website”), run by ${c.owner} (“we”, “us”). By creating an account or paying on the website you agree to them.</p>
<h2>What the website offers</h2>
<ul><li>A free Vedic kundli calculator, daily remedies and a checklist to track them.</li>
<li>A directory of astrologers reviewed by us, where you can request a paid consultation.</li></ul>
<h2>Astrology is guidance, not advice</h2>
<p>Readings, predictions and remedies are offered for reflection and entertainment. They are not medical, legal, financial or psychological advice, and no result is guaranteed. Please make important decisions on practical grounds and consult a qualified professional where needed.</p>
<h2>Accounts</h2>
<p>You must give accurate details and keep your password private. You must be 18 or older to pay for a consultation. We may suspend accounts that misuse the website, harass others or break the law.</p>
<h2>Consultations and payments</h2>
<ul><li>Each astrologer sets their own price, shown in Indian rupees (₹) on their profile before you request a consultation.</li>
<li>You pay only after the astrologer accepts your request. Payments are processed by Razorpay; we never see or store your card, UPI or bank details.</li>
<li>After payment, you and the astrologer see each other’s contact details and agree on the time of the consultation.</li>
${c.fee ? `<li>We keep a platform fee of ${c.fee}% of each payment and pass the rest to the astrologer.</li>` : ''}
<li>Refunds follow our <a href="/refund-policy">refund and cancellation policy</a>.</li></ul>
<h2>Astrologers</h2>
<p>Astrologers are independent practitioners, not our employees. They are responsible for the advice they give. We review profiles before they appear, pay astrologers their share after each completed consultation, and may suspend profiles that receive complaints.</p>
<h2>Limits of our responsibility</h2>
<p>We provide the website “as is”. To the extent the law allows, our total responsibility for any claim is limited to the amount you paid for the consultation concerned.</p>
<h2>Changes and law</h2>
<p>We may update these terms and will show the date of the latest change on this page. These terms are governed by the laws of India.</p>
<h2>Contact</h2><p>${c.email} · ${c.phone}</p>`],

  privacy: ['Privacy policy', c => `
<p>This policy explains what ${c.site}, run by ${c.owner}, collects and how it is used.</p>
<h2>What we collect</h2>
<ul><li><b>Account details:</b> name, email address and a securely hashed password.</li>
<li><b>Birth details and checklist history</b> you save, so you can see your kundli and progress on any device.</li>
<li><b>Consultation requests:</b> preferred time, message and the phone number you give for the astrologer.</li>
<li><b>Astrologers:</b> profile details, phone number and payout details (UPI ID or bank account) so we can pay them.</li>
<li><b>Payments:</b> amount, status and Razorpay reference numbers. Card, UPI and bank details are handled by Razorpay and never reach us.</li></ul>
<h2>How we use it</h2>
<p>Only to run the website: to show your kundli, connect you with an astrologer, process payments and refunds, pay astrologers and keep the service secure. We do not sell your data or use it for advertising.</p>
<h2>Who can see it</h2>
<ul><li>An astrologer sees your phone number only after you pay for a consultation they accepted.</li>
<li>Astrologers’ payout details are visible only to the site admin.</li>
<li>Razorpay processes payments under its own privacy policy. Our hosting and database providers store the data for us.</li></ul>
<h2>How long we keep it</h2>
<p>Until you delete your account from the Account page. Records of completed payments are kept as required for accounting and tax.</p>
<h2>Cookies</h2>
<p>We use one essential cookie to keep you signed in. Your language choice is saved in your browser.</p>
<h2>Your choices</h2>
<p>You can update or delete your details at any time from the Account page, or write to ${c.email} for a copy of your data or any privacy question.</p>`],

  'refund-policy': ['Refund and cancellation policy', c => `
<p>This policy applies to consultations paid for on ${c.site}.</p>
<h2>Before you pay</h2>
<p>You can cancel a request at any time before paying, at no cost, from the Requests page.</p>
<h2>Automatic full refunds</h2>
<ul><li>If the astrologer declines or cancels after you have paid.</li>
<li>If your payment arrives after the request is no longer active.</li></ul>
<p>These refunds start automatically. You will see them on your Payments page.</p>
<h2>Other refunds</h2>
<ul><li>If the consultation does not happen because the astrologer did not attend, write to us within 7 days for a full refund.</li>
<li>If you want to cancel after paying, write to us before the consultation takes place. We will refund in full if the astrologer agrees or has not yet started.</li>
<li>Once a consultation has been completed, it cannot be refunded, because the astrologer’s time has been used.</li></ul>
<h2>How refunds are paid</h2>
<p>Refunds go back to the original payment method (UPI, card, net banking or wallet) through Razorpay. They usually reach you within 5 to 7 working days, depending on your bank.</p>
<h2>How to ask</h2>
<p>Email ${c.email} or call ${c.phone} with your registered email address and the Razorpay payment ID shown on your Payments page. We reply within 2 working days.</p>`],

  contact: ['Contact us', c => `
<p>We’re happy to help with accounts, payments, refunds and consultations.</p>
<div class="card"><dl class="kv">
<dt>Business name</dt><dd>${c.owner}</dd>
<dt>Email</dt><dd>${c.emailRaw ? `<a href="mailto:${esc(c.emailRaw)}">${c.email}</a>` : c.email}</dd>
<dt>Phone</dt><dd>${c.phone}</dd>
<dt>Address</dt><dd>${c.address}</dd>
</dl></div>
<p>We reply within 2 working days. For a payment question, include the Razorpay payment ID from your Payments page.</p>`]
};

const LINKS = [['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/refund-policy', 'Refunds'], ['/contact', 'Contact']];

function render(kind, env, base = '/') {
  const c = cfg(env || {}), [title, body] = PAGES[kind];
  const fix = h => base === '/' ? h : h.replace(/href="\/(terms|privacy|refund-policy|contact)"/g, (m, k) => `href="${base}${k}.html"`).replace('href="/"', `href="${base}index.html"`).replace('href="/css/', `href="${base}css/`);
  return fix(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | ${c.site}</title><link rel="stylesheet" href="/css/style.css">
<style>.legal{max-width:760px;margin:0 auto;padding:28px 20px 48px}.legal h1{margin:0 0 4px}.legal h2{font-size:18px;margin:26px 0 6px}.legal li{margin:4px 0}.legal mark{background:#fff3cd;color:#7a5200;padding:0 4px;border-radius:4px}</style></head><body>
<header class="site-top"><div class="in"><a class="brand" href="/"><span>${c.site}</span></a></div></header>
<main class="legal" id="main"><h1>${title}</h1><p class="small mut">Last updated ${c.updated}</p>${body(c)}</main>
<footer class="site-foot"><div class="in"><span>© ${new Date().getFullYear()} ${c.site}</span><span>${LINKS.map(([h, t]) => `<a href="${h}">${t}</a>`).join(' · ')}</span></div></footer>
</body></html>`);
}

module.exports = { render, kinds: Object.keys(PAGES), LINKS };
