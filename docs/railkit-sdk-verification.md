# RailKit SDK activation — 20 December 2026

Application commit: `8bbed899e4cedb4b6740ac4b94bc6eaba4455917`.

The linked GitHub Actions run completed successfully: both checks and deployment are green. ECS has one running task on the expected SDK image, no pending tasks, and one completed deployment.

- [Public connection search](https://fo-2c25b02323184aa8a40871e8c75672b7.ecs.ap-south-1.on.aws/search)
- [GitHub Actions release](https://github.com/Harsh-DevOps117/WINTER-HACK/actions/runs/50653138553)

The application now uses the official `railkit@6.1.0` Node.js SDK with the configured Pro key. The key is stored as an SSM SecureString and loaded by server workloads. It is not committed, sent to browsers, or stored in Terraform state. Adding the provider key preserved the existing web session-signing secret.

## Verified behavior

- Real SDK train-information request: train 12124 returned four route stops, from PUNE to CSMT. Repeating it used the shared cache and did not consume another app-side request allowance.
- Real live-tracking response: train 12137 returned a source-reported update timestamp and a 276-point timeline.
- Actual two-leg search returned six Pune → Kalyan → Nashik connection options. The deployed SSR page also returned scheduled connections for a separate date.
- The deployed monitoring Lambda processed an isolated synthetic journey, obtained both source timestamps through the SDK, and advanced its DynamoDB revision from 0 to 1. Test alerts were off, and its synthetic records were removed.
- 66 unit tests passed, including SDK errors, timeouts, secret redaction, caching, concurrent refresh leases, budget exhaustion and overnight timetable parsing.
- 14 isolated production-demo Playwright checks passed in CI.
- Four mocked Terraform tests and production build/runtime checks passed.
- Sixteen public AWS browser checks passed: real Cognito login, secure session cookies, private account/journey persistence, second-browser access, admin access restriction, real connection search, cached reload without additional provider usage, mobile navigation and logout.
- IAM Access Analyzer validated the changed web permissions with no findings. The post-activation Terraform plan reported no changes.

The first public SDK test used a broad ARIA alert selector that also matched Next.js's route announcer. The test was narrowed to the application's search-error panel; its rerun passed. This was a test selector issue, and connection results were already rendering.

## Runtime limits

EventBridge Scheduler is enabled at five-minute intervals. Web tasks and the worker share an atomic 5,000 SDK-call allowance for the configured billing-cycle ID, plus 100 requests per fixed ten-minute window. Failed SDK attempts count conservatively; dashboard billing usage can differ because the official SDK also caches data.

Schedules are cached for six hours, searches for fifteen minutes and live records for two minutes. The source's update timestamp is preserved, so caching never makes old observations appear current. Unsupported or stale data remains uncertain.

The current cycle is `pro-2026-12-20`. Change the cycle only after the provider actually renews the allowance; it does not automatically reset on the first day of a calendar month. The user's reported renewal is 19 January 2027.

## Email delivery

The inbox-delivery stage was not exercised. Browser checks used a synthetic Cognito account with signup-email delivery suppressed, and journey alerts were not sent. Real travellers must verify their own account email, enable notifications, and confirm the separate SNS subscription email. SDK/worker verification is not a claim that a real journey-alert email was delivered.
