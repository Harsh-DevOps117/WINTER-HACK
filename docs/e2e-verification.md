# End-to-end verification

Checked 2026-12-20T14:43:58.797Z. Overall result: **partial**. The live account and persistence flows passed; train monitoring and journey-email delivery remain blocked.

## Automated browser suite

All 14 Playwright tests passed on an isolated production build in demo mode. These exercise signup/code verification, two-user isolation, admin controls, search prefilling, journey mutations, preferences, SSR, mobile navigation, and accessibility structure. This run sends no emails and does not prove live train or SNS integration.

## Real Cognito and DynamoDB browser checks

The separate live run used the authorized user's credentials through non-echoing stdin. No credentials, cookies, OTPs, login trace, or browser storage state were saved in the repository or report.

| Check                                                                   | Result |
| ----------------------------------------------------------------------- | ------ |
| Anonymous access to private pages redirects to login                    | Passed |
| Live login hides demo accounts and codes                                | Passed |
| Real Cognito login opens the server-rendered workspace                  | Passed |
| Live session cookie is HttpOnly and Secure                              | Passed |
| Authenticated account displays the verified email                       | Passed |
| Preferences persist through DynamoDB reload and are restored            | Passed |
| New two-leg journey saves to the live account and survives reload       | Passed |
| Missing train observations remain uncertain rather than falsely on time | Passed |
| Per-journey alert controls update live DynamoDB state                   | Passed |
| Same account sees its saved journey in a second browser session         | Passed |
| Ordinary Cognito account cannot access the admin dashboard              | Passed |
| Test journey monitoring stops and quota is released                     | Passed |
| Mobile layout and navigation work at 390px                              | Passed |
| Logout invalidates the server session and protects saved journeys       | Passed |

14 live checks passed; 0 unexpected browser/test errors. The user had already received and confirmed the real signup email; this run exercised login with that verified account and did not request another signup email.

Live admin mutations were not performed: the supplied account is a traveller and was correctly denied admin access. Admin management passed in the isolated demo suite.

## Blocked stages

- **Live train search:** Train provider is not configured for the current live authentication deployment.
- **Real journey risk checks and SNS email delivery:** Only Cognito and DynamoDB have been deployed; the monitoring worker, EventBridge schedule and SNS delivery infrastructure are pending. No subscription or test email was requested.

These stages cannot be counted as passed. Completing the live train-data provider configuration and deploying the remaining monitoring/SNS resources are prerequisites for a full connection-risk-to-inbox test.

## Test cleanup

The QA-labelled journey was stopped through the UI, returning its active-journey slot. The stopped record remains in journey history until the configured TTL removes it. Original transfer preferences were restored. No email subscription was created, no customer warning was sent, and no account roles were changed.

The private machine-readable report is in ignored `.data/live-e2e/report.json`. The reusable `scripts/test-live-browser.mjs` harness requires a terminal and reads credential JSON over non-echoing stdin. It exits 0 only for a complete pass, 1 for test errors, and 2 for blocked stages. Do not put credentials in command arguments, source files, or CI logs.
