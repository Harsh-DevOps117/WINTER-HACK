# Deployment verification — 20 December 2026

This is the initial hosting snapshot. For the subsequent SDK activation and live-data checks, see [RailKit SDK verification](railkit-sdk-verification.md).

Application commit: `c6c34b6091325698f1bb85cb96ef1fccba2c1339`.

The linked GitHub Actions run completed successfully: both checks and deployment passed. The expected image is the only active web revision, one desired task is running, and public HTTPS health/login/signup checks passed. The post-release Terraform plan reports no changes.

- [Public HTTPS app](https://fo-2c25b02323184aa8a40871e8c75672b7.ecs.ap-south-1.on.aws)
- [GitHub Actions release](https://github.com/Harsh-DevOps117/WINTER-HACK/actions/runs/50648735843)
- [Deployment and rollback guide](deployment.md)

The AWS deployment uses Mumbai (`ap-south-1`), Next.js standalone on ECS Express Mode, ECR, Cognito, DynamoDB, two Lambda functions, EventBridge Scheduler, SNS, failure handling and CloudWatch alarms. Terraform state and bootstrap state are stored in private, encrypted, versioned S3 objects with native locking. Existing Cognito users and DynamoDB data were preserved.

## Checks

- 55 unit tests, including a regression for the actual ECS canary response shape.
- 14 Playwright checks against an isolated production demo server in CI.
- 3 mocked Terraform tests, Terraform validation/format checks, production build and runtime authentication smoke checks.
- 14 real AWS browser checks passed; 2 train-provider/delivery stages remained blocked. Coverage: Cognito login, Secure/HttpOnly cookies, verified-account display, DynamoDB preferences and journey persistence, second-browser access, per-journey controls, denied admin access for a traveller, mobile navigation and logout.
- Runtime secrets remain in SSM. GitHub uses OIDC temporary credentials restricted to this repository's immutable identity and `main`; no AWS access-key secrets were configured in GitHub.
- IAM Access Analyzer found no policy errors or security warnings. The OIDC trust emits a `CONFIRM_AUDIENCE_CLAIM_TYPE` suggestion; its audience is already checked with single-value `StringEquals` and no set qualifier.

The browser test used an isolated synthetic Cognito account created with email delivery suppressed. Its password stayed in memory. The account and its own DynamoDB records were removed afterward. These checks do not prove inbox delivery of a new verification email; the existing Cognito managed sender was retained.

One journey-page request timed out during the first canary-period browser test. Diagnostic and post-rollout runs passed all 14 account/journey checks, and no application error appeared in the queried server logs. The exact cause of that isolated navigation timeout was not reproduced.

## Intentionally pending

Live train search and automated risk/SNS delivery were not exercised. The scheduler is disabled and the web provider is `disabled` until valid RailKit REST access is configured. A traveller must also explicitly opt in and confirm their own SNS email subscription. No journey-alert email was requested by these tests.

Hosting, load balancing, storage and other AWS resources are billable. The web service normally keeps one task and can scale to two. During a release, ECS temporarily runs the old and new tasks for canary checks.
