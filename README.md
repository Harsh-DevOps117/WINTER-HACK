# Fog Mode

Two trains. One less worry. Fog Mode watches a two-leg train journey, makes uncertainty visible, and alerts the traveller whose connection is at risk, with the next feasible service when data supports it.

**Next.js SSR · Terraform · EventBridge Scheduler · Lambda · DynamoDB · SNS · Cognito**

[Open the deployed app](https://fo-2c25b02323184aa8a40871e8c75672b7.ecs.ap-south-1.on.aws) · [GitHub Actions](https://github.com/Harsh-DevOps117/WINTER-HACK/actions/workflows/deploy.yml) · [Deployment guide](docs/deployment.md)

The deployed app supports real accounts and private journeys. Live train search and automated risk emails remain disabled until a the SDK key is configured and provider/delivery checks pass.

[Verified SDK deployment results and remaining limits](docs/railkit-sdk-verification.md).

## Run locally

Requires Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The default is a working demo with simulated trains. Use a journey's **···** menu to try a delay, stale updates, and recovery. No real emails, train API requests, or AWS writes happen in demo mode.

```bash
npm run build
npm start
# Or run the non-root production container with persistent local demo storage:
docker compose up -d --build
```

## Traveller flow

1. Search **Find a connection** using origin, interchange, destination station codes, and a date. Searching does not subscribe an email or start alerts.
2. Choose a connection to prefill the two-leg form, or enter known trains using **Plan a journey**. Confirm full dates, walking time, and personal buffer before monitoring.
3. Create an account and verify its email. Sign in to retain access to the same journeys across devices. In local demo mode, the verification code is shown on screen and clearly labelled as simulated.
4. In **Preferences**, explicitly enable email alerts. In AWS, SNS sends a separate subscription confirmation email. Confirm it from your inbox, then select **Check confirmation**. Cognito verification proves email ownership; SNS confirmation gives permission to send alerts.
5. Connection warnings are routed only to that traveller's own SNS topic. Turning off email alerts or the journey's alert switch prevents queued messages from being published after the setting is read. A message already in flight cannot be recalled.

Guest browsing is available only in local demo mode, using a signed browser workspace. AWS journey pages require a signed-in, verified Cognito account. Signed-in demo accounts persist across browser sessions in the local data volume. Clearing cookies signs out the browser; it does not delete account-owned journeys. Existing guest demo journeys are not automatically migrated into an account.

The live search previews same-day connections, queries at most four trains per leg, and checks route day offsets for full arrival dates. It does not cover every possible route or overnight interchange date. Known overnight trips can be entered manually. Live search is limited to two requests per signed-in user per minute. Search results are schedules, not ticket availability or bookings.

## Admin dashboard

Open `/admin` after signing in as an administrator. Sections include:

- **Overview:** recent travellers, active connections, delivery counts, and monitoring state.
- **Travellers:** verified account status and individual notification consent; suspend/restore access.
- **Journeys:** inspect connection risk and stop monitoring a selected journey.
- **Delivery log:** pending, published, simulated, and skipped alerts with the reason a message was not sent.
- **System & audit:** pause/resume scheduled checks, inspect configuration, and see operator actions.

Counts and tables describe the latest 100 records per category, not lifetime totals. AWS uses a dedicated DynamoDB index; admin pages do not scan the table. Configuration labels are not probes of AWS service health. CloudWatch remains the source for infrastructure alarms. Pausing is an application switch checked at the start of each worker invocation; an in-flight batch can finish. Suspending an account blocks application access and notification dispatch; workers stop that account's journeys on their next checks. Restoring access does not automatically restart stopped journeys.

**Local demo admin only:**

```text
Email:    admin@fogmode.demo
Password: FogModeDemo!2026
```

These public demo credentials never work in AWS mode. Ordinary signups always get the traveller role, never admin. In AWS, an account administrator must explicitly add a verified Cognito user to the `admins` group. Admin pages and every admin mutation re-check that group against Cognito; a cached token alone cannot retain removed admin privileges.

```bash
POOL_ID=$(python3 scripts/terraform-profile.py fog-mode-live -chdir=terraform output -raw cognito_user_pool_id)
aws cognito-idp admin-add-user-to-group \
  --profile fog-mode-live --region ap-south-1 \
  --user-pool-id "$POOL_ID" \
  --username YOUR_VERIFIED_LOGIN_EMAIL \
  --group-name admins
```

Sign out and back in after a group change to update the navigation. Group membership can be revoked with `admin-remove-user-from-group`. There is no self-service role promotion and no first-signup-becomes-admin rule. Audit events retain an operator ID, action, target, and time. Account suspension and monitoring pause changes are committed atomically with their audit records; stopping a journey records its audit event after the stop succeeds.

## Connection decisions

```text
margin = connecting departure estimate − first arrival estimate − conservative transfer allowance
```

- Allowance = walking time + personal buffer + platform allowance. Different platforms add 5 minutes; unknown platform(s) add 8. Same platform adds zero. These are explicit product heuristics, not measured station walking times.
- The first train's arrival must have a valid source timestamp at most 8 minutes old. Missing timestamps, invalid forecasts, or future timestamps beyond 2 minutes make the connection uncertain. Fetch time never substitutes for an upstream observation timestamp.
- A connecting train that has not reported at all yet (for example, one that starts at the interchange) is judged on its timetable departure, which is a conservative bound because trains do not leave early. The decision says so. A connecting-train report that has gone stale is never replaced by the timetable.
- Before the first train starts, the journey is shown as not started, not as patchy data, and no missing-data alert is sent.
- Scheduled-only times without an explicit forecast or delay never imply a live, on-time train.
- A fresh margin below zero is **at risk**, zero to under 10 minutes is **tight**, and 10 or more is **looking good**. A past estimate without a confirmed departure is uncertain, not a confirmed missed connection.
- Two distinct observations confirm risk. Repeated polling of identical data cannot manufacture confirmation. An at-risk departure within 10 minutes, a reported cancellation, or a confirmed departure before the first train's reported arrival allowed time to change triggers immediately. A connecting train that departs after the traveller had their walking time to change is treated as a made connection, not a missed one.
- After an at-risk or missing-data warning, one all-clear is sent when the connection recovers to looking good (or tight with at least 5 minutes to spare). A missing-data alert is not sent within 15 minutes of another warning.
- Missing data alerts are limited to the 30 minutes before the last expected departure, with a 30-minute grace afterward. The same alert status has a 15-minute cooldown. Tight connections are displayed without generating risk emails.
- Alternatives must be explicitly non-cancelled on the station board and leave enough time for the transfer. Missing cancellation information is unknown. Stale arrival data suppresses claims about feasible services.

Monitoring starts 10 minutes before the first scheduled departure and stops 2 hours after the scheduled final arrival. Journeys expire 24 hours after the final scheduled arrival. Alerts have a 24-hour TTL and are filtered when read. DynamoDB TTL removal is asynchronous. Notification dispatch suppresses alerts older than 10 minutes instead of delivering an outdated warning.

## Architecture and privacy

```mermaid
flowchart LR
  Browser --> Web[Next.js SSR / ECS Express Mode]
  Web --> Cognito[Cognito verified accounts + admins group]
  Web --> DB[(DynamoDB journeys, accounts, sessions, outbox)]
  Timer[EventBridge / every 5 minutes] --> Monitor[Monitoring Lambda]
  Monitor --> Rail[RailKit SDK]
  Monitor --> DB
  DB --> Stream[DynamoDB Stream / alert inserts]
  Stream --> Notify[Notification Lambda]
  Notify --> TopicA[Traveller A private SNS topic]
  Notify --> TopicB[Traveller B private SNS topic]
  TopicA --> EmailA[Traveller A confirmed email]
  TopicB --> EmailB[Traveller B confirmed email]
  Alarms[CloudWatch failures] --> Ops[Separate operations SNS topic]
```

- Cognito manages real signup, verification, sign-in, reset, and its password policies. The app uses Cognito's password API over HTTPS from the server. ID token signatures, issuer, client, token use, and expiry are verified using `aws-jwt-verify`. `GetUser` checks the live access token and verified email. Sessions expire after one hour; refresh tokens are not stored or exposed to the browser.
- Browsers receive only an opaque signed, HttpOnly, SameSite session cookie (Secure in AWS). Token values live in TTL-protected DynamoDB session records encrypted at rest. Logging out deletes the app session. No Cognito tokens or passwords are placed in localStorage. Global token revocation or disabling the Cognito identity invalidates subsequent protected calls.
- Every journey read/mutation derives the owner from the server session. The browser cannot supply a different journey owner. Admin reads and mutations require a separately checked admin role.
- Local account passwords use salted scrypt hashes. Demo email codes expire after 10 minutes and allow five guesses; failed demo sign-in is rate-limited. Demo account handling is never the production identity provider.
- Email destination is taken from the verified account, not from a journey or a form-supplied arbitrary recipient. Runtime SNS topics have the deterministic name `fog-mode-ENV-user-COGNITO_SUB` and KMS encryption. The worker requires an exact owner/topic match, current account access, active journey consent, and one confirmed subscription whose endpoint matches the verified email. Extra topic subscriptions fail closed.
- No global fallback recipient exists for journey alerts. The optional Terraform `alert_email` receives infrastructure alarms only on the separate operations topic.
- Cognito's default email sender is quota-limited. For a public deployment, configure `cognito_ses_source_arn` to an appropriate verified SES identity and check sending quotas. SNS messages remain simple opt-in operational journey notifications; they are not a marketing email system.

DynamoDB's four-shard due-time index supports queries of due journeys without table scans. Conditional leases prevent overlapping claims, and revisions prevent lost updates. Transactions commit connection decisions and notification outbox items together. Active journey quotas are transactional (10 per account). The notification Lambda re-reads the outbox and account before publishing. Previously sent stream replays are skipped.

**Notification delivery is at least once.** A crash after SNS accepts a message but before the delivered flag is stored can cause a duplicate. Every alert has a stable ID. SNS acceptance is not an inbox-delivery receipt. Exhausted retries go to SQS; use the retained pending outbox record to investigate or recover. Operations alarms cover Lambda errors and queued failures.

## SSR and runtime

Dashboard data, route cards, search results, admin tables, delivery history, and connection outlook render on the server. Client code is limited to interactions. No client data-fetch waterfall is needed for initial rendering. Private pages are dynamic, and data is not shared through a public page cache. The overview refreshes once a minute while visible and when the tab becomes visible again.

DM Sans is self-hosted with `font-display: swap`; the font license is in `public/fonts/OFL.txt`. Mobile navigation, keyboard focus, a skip link, labelled dialogs, and reduced motion are supported. The standalone production container runs as a non-root user. Runtime demo files are explicitly excluded from build tracing so local accounts and journey records are not packaged into deployment images.

Local demo storage uses atomic JSON writes serialized within one process in `.data/`. It is unsuitable for multiple instances. AWS uses DynamoDB. The Docker Compose volume persists local demo accounts and journeys. Do not publish a demo instance as a production service.

## Deploy with Terraform and GitHub Actions

The production web app uses ECS Express Mode for managed HTTPS and Next.js standalone SSR. Terraform provisions Cognito, DynamoDB, EventBridge Scheduler, Lambda, SNS, ECR, roles and GitHub OIDC. GitHub Actions runs checks on pull requests and deploys successful `main` commits using short-lived AWS credentials.

See [the deployment guide](docs/deployment.md) for the pipeline, repository variables, remote state, initial setup, costs and rollback. Hosting has ongoing Fargate/load-balancer charges. The current deployment has verified SDK access and enabled five-minute polling. New deployments keep provider access and monitoring off until explicitly configured. No train API credential is included in the repository.

## Route map and assistant

**Ask Fog Mode** is on the landing page and behind the **Ask Fog Mode** button (Ctrl/⌘ K) in the workspace. Travellers can type or speak a question in English, Hindi or Hinglish, for example "Kal Pune se Nashik jaana hai, Kalyan hoke". The assistant pulls out the stations, the change point and the date, shows the route on a map, and links to **Find a connection** with the form filled in. Signed-in travellers can also ask about their own journeys, such as "Will I make my connection?".

- Language and voice: [Groq](https://console.groq.com/docs) handles understanding (`GROQ_MODEL`, default `openai/gpt-oss-120b`) and speech to text (`whisper-large-v3-turbo`). Recordings go straight to transcription and are not stored. Without a Groq key, an offline parser handles typed questions and the mic is hidden.
- Key storage: the Groq key is kept as a SecureString in `${parameter_prefix}/groq-api-key`. Only the web task role can read it. Set `assistant_enabled = false` to turn the assistant off.
- Limits: signed-out visitors get 5 questions per minute and 30 per day, with a shared cap of 1,500 per day. Signed-in users get 12 per minute and 200 per day. Requests from other sites are rejected.
- Map: the route map uses OpenStreetMap tiles (© OpenStreetMap contributors). Signed-in users get route geometry from RailKit, cached for 30 days. Everyone else sees an approximate line between known stations, labelled as such.

## RailKit

The server uses the official `railkit@6.1.0` Node.js SDK, including Free/Pro SDK access. The browser never receives the key. Train schedules are cached for 6 hours, searches for 15 minutes and live records for 2 minutes in DynamoDB. Cached records retain their original upstream observation timestamp. SDK calls share an atomic 5,000-request budget across web tasks and workers, plus a conservative 100 requests per fixed 10-minute window. Cache hits do not consume that budget; failed SDK attempts do. Provider dashboard usage may differ because the SDK also has its own cache.

The budget-cycle ID is explicit rather than resetting at a calendar-month boundary. Change it only after the provider renews the subscription allowance. The current Pro cycle starts 20 December 2026 and renews 19 January 2027. Monitoring runs every 5 minutes during the journey. This shared plan supports a limited workload; the app stops making provider calls when its budget is exhausted instead of spending beyond the configured allowance. Server-side errors distinguish unavailable, busy, timeout and exhausted data; stale observations stay uncertain.

Search uses validated station-pair duration and clock times across midnight. Long, missing or contradictory durations use a bounded route-day lookup. SDK live tracking uses the train-origin date calculated from the boarding stop's route day. Alternative services are suggested only when their live station-board data confirms the required fields.

RailKit is unofficial and does not promise fixed refresh intervals. Its terms restrict redistribution, derivative services, and long-term storage. Confirm permission for a public app's user-facing alerts and temporary caching before live launch. A paid subscription alone does not establish those permissions. References: [docs](https://railkit.in/docs), [freshness](https://railkit.in/guides/live-train-tracking-api), [pricing](https://railkit.in/pricing), [terms](https://railkit.in/terms).

## Verify

```bash
npm run typecheck
npm test
npm run build:worker
npm run build
npx playwright install chromium
npm run test:e2e
npm run test:runtime
npm run format:check
npm audit
terraform -chdir=terraform fmt -check -recursive
terraform -chdir=terraform validate
terraform -chdir=terraform test
```

A separate runtime smoke check ensures an image built without AWS environment variables renders live sign-in/signup correctly when started in AWS mode, without exposing demo credentials. It does not make AWS API calls.

Browser tests run an isolated production server on port 3100 with their own temporary demo data, leaving the local preview on port 3000 alone. They cover verification, cross-browser account persistence, per-user consent, forbidden admin access, suspension/restoration, monitoring pause/audit, search prefilling, SSR, journey mutation, mobile layouts, and accessibility structure. Unit tests cover risk decisions, date validation, account verification and private notification routing, opt-outs, stale alerts, and retries. Terraform uses mocked providers for its tests; no AWS resources are created by those tests.

Current local deployment details and restart commands are in [docs/live-auth.md](docs/live-auth.md).

## Real verification email setup

An on-screen demo code is never an emailed OTP. Set `REQUIRE_REAL_EMAIL=true` to require real delivery: if the AWS authentication configuration is missing, the sign-in/signup UI reports that email is unavailable and the server refuses to fall back to generating a demo code. Docker Compose reads this flag from the ignored root `.env` file or the calling shell. Tests explicitly opt into demo mode.

```bash
npm run auth:check -- --profile fog-mode-live --region ap-south-1
```

First compare the console account ID with `aws sts get-caller-identity --profile PROFILE`. Browser and CLI sessions can refer to different AWS accounts. Use `--expected-account-id ACCOUNT_ID` with the check and set Terraform `expected_account_id` before applying.

If AWS returns `SubscriptionRequiredException: The AWS Access Key Id needs a subscription for the service`, account/service activation is blocking Cognito. Open the [Cognito console](https://ap-south-1.console.aws.amazon.com/cognito/v2/idp/user-pools?region=ap-south-1), complete any account activation prompts, and retry the check. Use AWS account support if the service remains unavailable. Cognito is listed in the new AWS experience's free-plan services; this error alone does not justify upgrading the billing plan. See [AWS service-access troubleshooting](https://repost.aws/knowledge-center/error-access-service) and [supported services](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html).

Once access works, deploy the Cognito pool/client/group and DynamoDB resources and start the app with the AWS environment values described above. Cognito uses its managed `no-reply@verificationemail.com` sender for signup verification. Custom SMTP credentials are not required for this default sender. AWS sending quotas and suppression rules still apply; see [Cognito email configuration](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-email.html).

Existing demo accounts and passwords are not real Cognito accounts and are not automatically migrated. Register again in live mode with a password you choose; then enter the code received in your inbox. The application never needs you to share that password or code with an operator. AWS accepting a delivery request is not proof that a message reached the inbox.

For local development against deployed authentication resources, stop the demo container before binding the same port and run:

```bash
npm run build
# Set TERRAFORM_BIN if Terraform is not on PATH.
npm run start:live-local -- --profile fog-mode-live --expected-account-id YOUR_ACCOUNT_ID
```

This binds only to loopback, verifies the CLI account and deployed pool/client/table, uses your auto-refreshing local AWS profile, and stores only a generated app-session signing secret under ignored `.data/`. It does not export AWS access keys into files or put credentials into the frontend. Use `http://localhost:3000` for local browser access; production hosting uses HTTPS. The existing Cognito pool of another application is never reused or modified by this setup.
