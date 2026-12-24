# Tripdesk | Car Rental

[Try Tripdesk in the portfolio](https://meesalarahul.github.io/Portfolio/cars/). The browser demo lets you compare 23 sample cars across seven Indian cities, book dates and manage trips. Use fictional account details. Prices, vehicles, pickup points and payments are simulated.

The [hosted app](https://meesala-rahul-portfolio.closeddell2.chatgpt.site/cars/) uses React, Cloudflare Workers and D1. The server checks availability across users. Demo OTPs appear on screen and test payments never charge a card. Use fictional details. The earlier [browser version](https://meesalarahul.github.io/Portfolio/cars/?local=1) keeps its own data.

The live routes are in worker.mjs and share the same fleet and pricing as the local Express and SQLite server. See [the portfolio hosting code](https://github.com/MeesalaRahul/Portfolio/tree/main/hosting) for authentication, database migrations and tests. The cover and three car images in `assets/` come from BookCars. See [Akram El Assas's MIT license](LICENSE).

## Start a local review

Use Node.js 24. From the repository root, run `npm ci`, `npm run build`, `npm test` and `npm start` in order. Visit http://127.0.0.1:8091/.

1. Pick a city, dates and a car. Choose Create account. Enter a fictional name, test email, 10-digit Indian mobile number and a new test password of at least ten characters.
2. Verify the six-digit practice code shown on screen. No message is sent in local mode. Resending invalidates the old code. After five failed attempts or five minutes, request a new challenge.
3. Compare prices, optional cover and the weekly saving. Choose pay at pickup or simulate UPI, card or net banking. This records a practice transaction without collecting payment credentials.
4. Check My trips, view a receipt, cancel a reservation and book the released dates. Use the profile menu to sign out. Sign back in with either your email or phone plus your password and the OTP. The phone is an unverified login alias.
5. In another browser create a different test account. The server blocks overlapping bookings for the same vehicle and for the same account across cities. A return and a new pickup can occur on the same day.

The server recalculates quotes using India dates. SQLite checks availability and inserts in one write. Data persists in tripdesk.sqlite or the file set in DB_PATH. Secrets and databases must stay outside public directories. Passwords use scrypt with per-user salts. Session cookies expire in seven days. OTP challenges and rate limits are in process memory. A restart clears pending codes.

## Optional provider testing

- To test real email delivery in an authorized development environment set RESEND_API_KEY and OTP_FROM together, using a verified sender. [Resend email API](https://resend.com/docs/api-reference/emails/send-email). The API never returns the OTP when email delivery is enabled. Verify sender and recipient permissions before testing.
- To test hosted checkout set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET together on the server using a test-mode account. The local simulation buttons are then replaced by the Razorpay test checkout. Live keys are rejected. The server reserves inventory for ten minutes and checks the order, signature, amount, currency and capture before confirmation. A cancelled or expired test hold releases inventory. No real funds or refunds are involved. See [Razorpay checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [payment verification](https://razorpay.com/docs/api/payments/fetch-with-id/).
- The review used local verification codes and simulated payments. Signature and amount checks ran against a test fixture. External providers were not contacted. This build is for review. Before a commercial launch, add verified driver identity, persistent abuse controls, payment webhooks, reconciliation and real cancellation and refund handling.

The static dist/index.html uses a separate browser-only practice store. Its authentication can be altered by someone with access to that browser. Use fictional test details only. Use the connected server for shared availability and persistent logins.

## Preview the assembled portfolio locally

With [Portfolio](https://github.com/MeesalaRahul/Portfolio) checked out alongside this repository, follow its rebuild instructions first. Then run `node preview.mjs ../Portfolio/dist` from Car-Rental and open http://127.0.0.1:8094/. This command also starts the rental server on port 8091, so stop any existing Tripdesk server first.
