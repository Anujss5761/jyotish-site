# Jyotish Kundli website

A complete website with:
- **Users:** sign up, calculate their kundli, save family profiles, track the daily remedy checklist (saved to their account), browse verified astrologers and send consultation requests.
- **Astrologers:** register, wait for admin approval, then appear on the user page. They accept or decline requests and see the user's phone number only after accepting.
- **Admin:** see total sign-ups, sign-ups today, this week and this month, a 30-day chart, active users, and all users, astrologers and requests. Approve, reject or suspend astrologers. Disable or delete accounts.
- **Razorpay payments:** after an astrologer accepts, the user pays online (UPI, card, net banking). They are then taken straight to their confirmed booking with the astrologer's contact details. Every payment appears in the user's payment history, the astrologer's earnings and the admin's payments page. Refunds are automatic if the astrologer declines after payment.
- **Optional Ask Claude:** users can ask Claude about their chart. Your API key stays on the server.

Everything below can be done from an Android phone in Chrome. It takes about 20 minutes and costs nothing.

---

## Step 1: Create a free database (Neon)
1. Open **neon.tech** and tap **Sign up**. Signing up with Google is easiest.
2. Create a project with any name, for example `jyotish`. Choose the region closest to India (Singapore).
3. On the project dashboard, tap **Connect** and copy the **connection string**. It starts with `postgresql://`.
4. Paste it somewhere safe, like a note to yourself. You need it in Step 3. Treat it like a password.

## Step 2: Put the files on GitHub (with VS Code)
Keep the folders exactly as they are in the zip: `public/css`, `public/js` and the files next to `server.js`.
1. On **github.com**, create a new **empty** repository named `jyotish-site` (Private is fine). Don't add a README.
2. Extract the zip, open the `jyotish-website` folder in VS Code, open **Terminal** and run one line at a time:
   ```
   git init
   git add .
   git commit -m "Jyotish website"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/jyotish-site.git
   git push -u origin main
   ```
3. On GitHub you should see `server.js`, `package.json`, `render.yaml` and a `public` folder containing `css` and `js`.

## Step 3: Put the website online (Render)
1. Open **render.com** and sign up with your **GitHub** account. Allow it to see your `jyotish-site` repository.
2. Tap **New +**, then **Blueprint**, and pick `jyotish-site`. Render reads the `render.yaml` file automatically.
3. It asks for these values:
   - **DATABASE_URL:** paste the Neon connection string from Step 1.
   - **ADMIN_EMAIL:** the email you'll use to log in as admin.
   - **ADMIN_PASSWORD:** a strong password of at least 8 characters.
   - **ANTHROPIC_API_KEY:** leave it empty for now. To switch on Ask Claude later, paste a key from console.anthropic.com.
4. Tap **Apply**. After about 3–5 minutes you get a link like `https://jyotish-kundli.onrender.com`. That's your website.

## Step 4: Use it
- Open your link and log in with your admin email and password. You land on the **admin panel**.
- Share the link. People sign up as **User** or **Astrologer**.
- New astrologers appear in **Admin → Astrologers** as *pending*. Tap **Approve** to show them on the user page.

---

## Step 5: Switch on Razorpay payments
Do this in **Test mode** first. Test payments use fake money, so you can try everything safely.

**A. Get your API keys**
1. Log in to **dashboard.razorpay.com** and switch the toggle at the top to **Test Mode**.
2. Open **Account & Settings → API Keys**, then tap **Generate Test Key**.
3. Copy the **Key ID** (starts with `rzp_test_`) and the **Key Secret**. The secret is shown only once, so save it somewhere safe.

**B. Turn on automatic capture**
- In **Account & Settings → Payment Capture**, choose **Automatic capture**. The website also captures payments itself as a backup.

**C. Add the webhook**
This lets payments be confirmed even if the user closes the browser while paying.
1. Open **Account & Settings → Webhooks**, then **Add New Webhook**.
2. Webhook URL: your website link followed by `/api/razorpay/webhook`, for example `https://jyotish-kundli.onrender.com/api/razorpay/webhook`.
3. Secret: make up a long random password and save it.
4. Tick the events **payment.captured**, **order.paid**, **payment.failed** and **refund.processed**, then save. In test mode, Razorpay may ask for an OTP: it is `754081`.

**D. Put the keys on your website**
1. In Render, open your service, then **Environment**.
2. Add these four:
   - `RAZORPAY_KEY_ID`: your Key ID
   - `RAZORPAY_KEY_SECRET`: your Key Secret
   - `RAZORPAY_WEBHOOK_SECRET`: the webhook secret from step C
   - `PLATFORM_FEE_PERCENT`: your commission, for example `20` to keep 20%, or `0` for none
3. Save. Render restarts the site in about a minute.

**E. Test it**
1. As an astrologer, accept a request. As the user, tap **Pay**.
2. Pay with a Razorpay test method, such as UPI ID `success@razorpay`.
3. Check that the booking turns **confirmed** and that the payment appears in all three dashboards.

**F. Fill in your business details**
Razorpay checks your website before allowing real payments. The site already has **Terms**, **Privacy policy**, **Refund policy** and **Contact us** pages (at `/terms`, `/privacy`, `/refund-policy` and `/contact`, linked at the bottom of the home page). Fill them in by adding these in Render → **Environment**:
   - `OWNER_NAME`: your name or business name, exactly as in your Razorpay KYC
   - `CONTACT_EMAIL`: a support email you check
   - `CONTACT_PHONE`: a support phone number
   - `BUSINESS_ADDRESS`: your business or home address with city and state
Open each page afterwards. Anything highlighted in yellow is still missing. Read the policies and change anything that doesn’t match how you work (they’re in `legal.js`).

**G. Go live with real money**
1. In the Razorpay dashboard, complete **KYC / account activation**: PAN, Aadhaar or business documents, and the **bank account where you want to receive money**. Give your website link when asked. Approval usually takes a few working days.
2. When activated, switch to **Live Mode**, generate **live** API keys (they start with `rzp_live_`), and add a live webhook exactly as in step C.
3. In Render → Environment, replace `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` with the live values. Save.
4. Make one small real payment yourself (for example an astrologer test profile priced at ₹1), then refund it from the admin Payments page.

**How the money moves**
- **Users pay** in the Razorpay window with Google Pay, PhonePe, Paytm or any UPI app (shown first), or by card, net banking or wallet.
- **You receive it**: Razorpay deducts its fee (about 2% + GST on most methods) and settles the rest to your bank account, usually within 2 working days. See the exact fees and settlement dates in your Razorpay dashboard.
- **Astrologers get their share**: each astrologer adds a UPI ID or bank account under **Payments → How you get paid**. In the admin **Payments → Payouts due** list, tap **Pay in UPI app** on your phone (it opens Google Pay, PhonePe, Paytm or BHIM with the amount filled in), or copy the details and pay by bank transfer. Then tap **Mark paid** and enter the UTR/reference number. The astrologer sees it in their dashboard.
- Keep the Razorpay settlement reports and payout references for your accounts and taxes.

**Never share your Key Secret or webhook secret with anyone**, including in chats or screenshots. They belong only in Render's Environment page.

## Good to know
- **Free hosting sleeps:** Render's free plan pauses after 15 minutes without visitors. The next visit takes about a minute to wake it. A paid plan (about $7 a month) keeps it awake.
- **Updating the site:** upload a changed file to GitHub. Render redeploys automatically in a few minutes.
- **Forgot the admin password:** in Render, go to Environment, set a new `ADMIN_PASSWORD`, add `ADMIN_RESET` = `1`, and save. After it restarts, log in, then delete `ADMIN_RESET`.
- **Paying astrologers:** user payments go into your Razorpay account. Pay each astrologer their share yourself (UPI or bank transfer), then tap **Mark paid out** in Admin → Payments. Their dashboard shows it straight away.
- **Personal data:** the site stores names, emails, birth details and phone numbers. Add a privacy policy page saying what you collect and why, and only use the data to run the site. India's DPDP Act applies to this kind of data.
- **Security built in:** passwords are hashed with bcrypt. Logins use secure http-only cookies, and login attempts are rate-limited. Every API route checks the user's role, and phone numbers are shared only after an astrologer accepts.

## Per-minute pricing, live chat and wallet
- **Astrologers** set a base rate in ₹ per minute under **My profile**, tick the categories they offer, and can give any category its own rate. Their phone number is private unless they tick "share my phone number".
- **Booked sessions:** the user picks a category and 10, 15, 30 or 60 minutes, and pays rate × minutes through Razorpay after the astrologer accepts. They then talk in the private in-app chat. The astrologer taps **Start session** to run the timer, and the chat closes when time is up.
- **Chat, voice call or video call:** when booking a session the user picks how to talk. Chat uses the astrologer's chat or category rate; voice and video use the prices the astrologer sets in **My profile** (leave empty to not offer them).
- **In-app calls:** once a voice or video session is paid, both people open it (Requests → **Open chat**) and either one taps **Start voice call / Start video call**. The other phone rings inside the session (Accept / Decline). The call runs in the app itself, phone to phone, with mute, camera on/off, switch camera, and the session time left on screen. The session timer starts when the first call connects. When time is up, the call ends by itself. **‹ Chat** goes back to the messages while the call continues. Calls need the session open on both phones, so agree on the time first.
- **Calls on mobile data (do this once):** some mobile networks block direct phone-to-phone connections. A free relay (TURN) fixes that: Cloudflare dashboard → **Realtime** (also called Calls) → **TURN** → **Create TURN key**, then in Render → Environment add `CF_TURN_KEY_ID` (the key ID) and `CF_TURN_API_TOKEN` (the API token shown once). 1,000 GB a month is free (well over 1,000 hours of relayed video calls). Never share the token in chat. Without it, most Wi-Fi calls still work; the call screen also offers a backup Jitsi room.
- **Live chat (Chat now):** the astrologer taps **Go online** on the Requests page and keeps that page open. Users add money to their **Wallet** (Payments page) and tap **Chat now**. The chat is charged per started minute from the wallet (the first 15 seconds are free) and stops automatically when the money runs out. If someone closes the window, it ends after about 90 seconds and bills only the time both were there.
- **Calls without phone numbers:** every chat has a **Video or voice call** button that opens a free private Jitsi Meet room in a new tab. Jitsi may ask whoever opens the room first to sign in with Google or GitHub.
- **Money:** wallet top-ups come into your Razorpay account like any payment. Live chat earnings appear in the astrologer's earnings and in Admin → Payouts due, like sessions. Admin can refund a live chat back to the user's wallet, or refund an unused top-up to the user's bank or UPI.

## Android app (from your live website)
The website is installable as an app. On Android, Chrome offers **Install app** in its ⋮ menu. To make a real APK or Play Store app:
1. Go to **pwabuilder.com**, enter your Render link (for example `https://jyotish-kundli.onrender.com`) and click **Start**.
2. Click **Package for stores → Android → Generate package**. Keep the suggested package ID or set your own (for example `com.jyotishkundli.app`). Leave "Signing key" as **New** (or **Use mine** if you have one).
3. Download the zip. It contains the **APK** (to install on phones), the **AAB** (for Google Play), your **signing key** and a file `assetlinks.json`. **Keep the signing key and its passwords safe**: you need the same key for every future update.
4. Open `assetlinks.json` and copy the `package_name` and the fingerprint (`XX:XX:...`). In Render → Environment add `TWA_PACKAGE` = the package name and `TWA_SHA256` = the fingerprint, then Save.
5. Check `https://your-link/.well-known/assetlinks.json` shows them. Install the APK: it opens full-screen without a browser bar.
If you publish on Google Play with Play App Signing, also add Play's fingerprint (Play Console → App integrity) to `TWA_SHA256`, separated by a comma.
The app always shows your live website, so website updates appear in the app automatically.

## Running on your own computer (optional)
The pages only work through the website server. Opening `index.html` directly, or with VS Code's Live Server, shows a yellow message instead.
1. Install **Node.js 20 or newer** from nodejs.org.
2. In the project folder, copy `.env.example` to a new file named `.env` and set `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. In VS Code's terminal run `npm install` once, then `npm start`.
4. Open **http://localhost:3000**. Press Ctrl+C in the terminal to stop it.
Without `DATABASE_URL` in `.env`, your computer uses a local file database (`data.sqlite`), which is fine for trying things out. The `.env` file and database are never uploaded to GitHub.

## Kundli calculation notes

- **Rahu and Ketu** use the **true (osculating) lunar node** by default, worked out from the Moon's actual orbit. Users can switch to the **mean node** in the kundli form ("Rahu and Ketu"). The two can differ by up to about 1.5°, so a birth near a sign boundary can show Rahu in neighbouring signs depending on the setting. The report's Birth details table says which one was used.
- **Birth place:** pick a State to list its cities and towns; picking one fills latitude and longitude. Places outside the list can still be typed with their own coordinates.
- **City data:** `public/js/places.js` is the India part of the [Countries States Cities Database](https://github.com/dr5hn/countries-states-cities-database), used under the [Open Database License (ODbL) v1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the credit in the file header and on the kundli form if you change it.

## Career & City Guidance

To hide this section, change `guidance: true` to `guidance: false` in `window.JK_FEATURES` at the top of `public/js/common.js`. Saved data is kept.

A section at the end of **My kundli** ("Career & City" tab). It reuses the chart that `public/js/calc.js` already calculates.

- **Engine:** `public/js/guidance-engine.js`. It uses fixed rules only, with no random numbers and no AI. The same chart, month, inputs and rules version always give the same result. Transits are read on the 1st of each month (IST).
- **Rules:** `guidance-config.json` holds professions, weights, score range, city list, directions and remedies. The admin can edit them under **Admin → Guidance rules**. Each save gets a new version number, and user results recalculate on their next view. **Reset to defaults** reloads this file.
- **Score:** the "Astrological match score" (15–95%) shows how far a profession sits above or below the chart's own average over all professions. It is not a chance of success.
- **Saved data:** the `guidance` table keeps the user's confirmed details and result, plus a fingerprint. Results recalculate only when one of these changes: birth details, node setting, birth-time accuracy, city, field, experience, antardasha, month, rules version or engine version.
- **Privacy:** results are visible only to the user. An astrologer sees them only when the user ticks "Share my Career & City guidance" while booking, or chooses "Share it" on a request in Requests. The admin edits rules but cannot see results. Deleting the account deletes the guidance too.
- **Database:** the tables `guidance` and `guidance_config` and the column `requests.share_guidance` are created automatically when the server starts.

## Mantra counters and readings in the daily checklist

`public/js/mantras.js` reads each checklist task and decides whether it needs a counter ("Chant ... 108 times") or a dropdown reading (Hanuman Chalisa, Saraswati Vandana). Counts are saved with that day's checklist. To add a new text, add it to `READ` and its name to `parse()` in that file.

## Life now

The first section of **My kundli**, plus a card on **Home**. It shows which areas of life may be under pressure today, past periods to compare with real life, and the next 3 years, with remedies.

- **Engine:** `public/js/life-engine.js`, fixed rules only, no AI and no random numbers. It uses the birth chart, Mahadasha / Antardasha / Pratyantar, transits from the Moon and ascendant weighted by Ashtakavarga, Sade Sati and a small numerology part. Results change once a day (India time).
- **Wording:** `public/js/life-text.js` (English). Hindi is in `hi.js`.
- **Calibration:** `node tools/life-calibrate.js write` measures the scores over 400 sample charts and 50 years of planet positions, so "Strong pressure" shows only about 10% of the time. Run it again after changing any rule or weight. This balances the scale; it does not prove that a prediction is true.
- **Answers:** "Yes / Partly / No" is saved in the user's account (`kv`, key `jk-life`). **Admin → Overview** shows totals only. A "No" on a current result lowers that area a little from the next day.
