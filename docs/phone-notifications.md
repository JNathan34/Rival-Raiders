# Phone alerts

In **Settings → Developer → Phone alerts**, choose builds, research and/or
attacks, then allow notifications in Chrome on Android. Each browser opts in
independently; no one is subscribed automatically. Alerts are generic on lock
screens and open the game. Sign-out removes that session's registration. Browser
or operating-system restrictions can delay or prevent delivery.

Build and research timers come from the last successful Survival cloud save.
Offline-only work, Creative mode and work completed early are not notified.
For attacks, only server-settled incoming player raids count.

## Operator launch checklist (not an automatic deployment)

1. Verify Wrangler's live schedules; append a one-minute Cron Trigger
   without replacing any unrelated trigger. This patch intentionally does not
   overwrite the existing trigger configuration.
2. Apply additive D1 migration 0027 to staging and validate authenticated
   registration, unsubscribe, the timer capture and attack settlement; repeat
   migration for production only after staging passes.
3. Configure PUSH_VAPID_PUBLIC_KEY, PUSH_VAPID_PRIVATE_KEY and
   PUSH_VAPID_SUBJECT via the Worker secret store using an approved Web Push
   key generator. Use a monitored contact URI as the subject. Never save
   secrets in the repo. Keep the key pair stable after subscriptions exist.
4. Deploy the matching build assets and Worker, verify game health, then run
   one authorised Android test for each category, including with the browser
   closed. No actual push sends are made by the automated local tests.

The service worker has no fetch handler and does not affect game caching.
Only HTTPS Chrome FCM subscription endpoints matching the supported push
path are accepted by this first release. Sign-ins cap registration at ten
devices per user. Each server run processes up to twenty deliveries with a
finite retry budget; jobs expire after half an hour. A device's subscription
endpoint and keys are restricted to server storage; they are not logged or
shown in URLs. Push delivery uses the standard browser subscription encryption
and provider transport.
