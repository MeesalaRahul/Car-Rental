# Tripdesk | Car Rental

Tripdesk is the self-drive booking app in quickstart/. It uses React, Express and SQLite. The original BookCars frontend, backend, admin and mobile software are separate. The bundled cover and three illustrative car images are from BookCars. See LICENSE for Akram El Assas's MIT license. The 23 listings describe a sample fleet in seven Indian cities. Prices, vehicles and pickup points are fictional.

## Start a local review

Use Node 24 in quickstart/. Run npm ci, npm run build, npm test and npm start in order. Visit http://127.0.0.1:8091/. The equivalent root scripts are demo:install, demo:build, demo:test and demo:start.

1. Pick a city, dates and a car. Choose Create account. Enter a fictional name, test email, 10-digit Indian mobile number and a new test password of at least ten characters.
2. Verify the six-digit practice code shown on screen. No message is sent in local mode. Resending invalidates the old code. After five failed attempts or five minutes, request a new challenge.
3. Compare prices, optional cover and the weekly saving. Choose pay at pickup or simulate UPI, card or net banking. This records a practice transaction without collecting payment credentials.
4. Check My trips, view a receipt, cancel a reservation and book the released dates. Use the profile menu to sign out. Sign back in with either your email or phone plus your password and the OTP. The phone is an unverified login alias.
5. In another browser create a different test account. The server blocks overlapping bookings for the same vehicle and for the same account across cities. A return and a new pickup can occur on the same day.

The server recalculates quotes using India dates. SQLite checks availability and inserts in one write. Data persists in tripdesk.sqlite or the file set in DB_PATH. Secrets and databases must stay outside public directories. Passwords use scrypt with per-user salts. Session cookies expire in seven days. OTP challenges and rate limits are in process memory. A restart clears pending codes. The new account database is independent of the older guest demo.

## Optional provider testing

- To test real email delivery in an authorized development environment set RESEND_API_KEY and OTP_FROM together, using a verified sender. [Resend email API](https://resend.com/docs/api-reference/emails/send-email). The API never returns the OTP when email delivery is enabled. Verify sender and recipient permissions before testing.
- To test hosted checkout set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET together on the server using a test-mode account. The local simulation buttons are then replaced by the Razorpay test checkout. Live keys are rejected. The server reserves inventory for ten minutes and checks the order, signature, amount, currency and capture before confirmation. A cancelled or expired test hold releases inventory. No real funds or refunds are involved. See [Razorpay checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [payment verification](https://razorpay.com/docs/api/payments/fetch-with-id/).
- The review used local verification codes and simulated payments. Signature and amount checks ran against a test fixture. External providers were not contacted. This build is for review. Before a commercial launch, add verified driver identity, persistent abuse controls, payment webhooks, reconciliation and real cancellation and refund handling.

The static dist/index.html uses a separate browser-only practice store. Its authentication can be altered by someone with access to that browser. Use fictional test details only. Use the connected server for shared availability and persistent logins.

## Original BookCars installation

The existing full installation needs MongoDB, CDN, mail, provider and service settings. The local supplier seed requires BC_DEMO_MODE=true and a unique BC_DEMO_SUPPLIER_PASSWORD of at least 14 characters in a dedicated development database. It refuses production mode. Production admin and mobile services were not deployed or exercised.
