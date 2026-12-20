# AWS deployment and GitHub Actions

Fog Mode runs Next.js standalone SSR on **ECS Express Mode**, with a managed public HTTPS endpoint. EventBridge Scheduler invokes the monitor Lambda; DynamoDB Streams invokes the SNS notification Lambda. Cognito handles real account verification emails.

ECS Express Mode provisions Fargate tasks, an Application Load Balancer, networking and HTTPS. These resources have ongoing charges even when nobody visits. The web service starts with 0.25 vCPU / 512 MiB, one task, and a maximum of two tasks. This is a small deployment, not a multi-task availability guarantee. No NAT gateway is requested by this configuration. See [AWS Express Mode documentation](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html).

## What happens after a push

```mermaid
flowchart LR
  A[Push main] --> B[TypeScript + unit tests]
  B --> C[Production build + Playwright]
  C --> D[Terraform validate + mocked tests]
  D --> E[GitHub OIDC temporary AWS session]
  E --> F[Immutable Docker image in ECR]
  F --> G[Update Lambda bundles]
  G --> H[ECS web release]
  H --> I[Wait for expected image + HTTPS smoke checks]
```

The workflow is [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml). Pull requests run checks without AWS credentials. A push to `main` deploys only after checks pass. Main releases are serialized; a newer push cannot interrupt an in-progress deployment. Actions are pinned to commit SHAs. Deployments time out instead of reporting success while an old image is still serving.

The role trusts only `repo:Harsh-DevOps117@217444297/WINTER-HACK@1504458743:ref:refs/heads/main`, with audience `sts.amazonaws.com`. GitHub requests short-lived credentials; there are no AWS access-key secrets in GitHub. The immutable IDs match this repository and its owner; see [GitHub OIDC subject documentation](https://docs.github.com/en/actions/reference/security/oidc#immutable-subject-claims). Its permissions cover this ECR repository, the two existing Lambda functions, this web service, creating ECS task revisions, and passing only the existing application roles. It cannot change IAM policies, Cognito pools, or DynamoDB infrastructure.

Repository **Settings → Secrets and variables → Actions → Variables**:

| Variable              | Purpose                                   |
| --------------------- | ----------------------------------------- |
| `AWS_REGION`          | Deployment region                         |
| `AWS_ACCOUNT_ID`      | Expected account guard                    |
| `AWS_DEPLOY_ROLE_ARN` | Terraform `github_deploy_role_arn` output |
| `ECR_REPOSITORY`      | Terraform `ecr_repository_url` output     |
| `WEB_SERVICE_ARN`     | Terraform `web_service_arn` output        |

Watch **GitHub → Actions → Check and deploy Fog Mode**. The successful deploy job summary links to the app. Re-run a failed workflow from Actions after fixing its cause; immutable image tags include the commit SHA and run attempt.

## Infrastructure ownership and state

Terraform owns infrastructure, runtime settings and role policies. GitHub deploys application images and worker code. Terraform intentionally ignores the web image attribute after initial provisioning, so a later infrastructure change does not restore an old image. Worker code is not ignored: before an infrastructure apply, check out the currently deployed application commit and rebuild the worker bundles. Review code changes shown in the plan.

The root state is in a private, encrypted, versioned S3 bucket with native S3 lock files (`use_lockfile=true`). State, plans, backend configuration, `.tfvars`, `.data` and credentials are excluded from Git and Docker builds. The separate `terraform/bootstrap` configuration owns the state bucket; `prevent_destroy` protects it. Preserve bootstrap state too.

With the `aws login` credential type, older Terraform S3 backends cannot read the AWS CLI sign-in cache directly. The helper below configures a temporary credential process so Terraform can refresh AWS CLI sessions during long deployments. Its temporary configuration contains no access keys:

```bash
aws sts get-caller-identity --profile fog-mode-live
export AWS_REGION=ap-south-1
# Optional when Terraform is not on PATH:
# export TERRAFORM_BIN=/path/to/terraform
python3 scripts/terraform-profile.py fog-mode-live -chdir=terraform output web_url
```

For a new account, first authenticate, then initialize/apply `terraform/bootstrap` with your verified `expected_account_id`. Create an ignored `terraform/dev.backend.hcl`:

```hcl
bucket       = "fog-mode-terraform-ACCOUNT_ID-ap-south-1"
key          = "dev/terraform.tfstate"
region       = "ap-south-1"
encrypt      = true
use_lockfile = true
```

Initialize the root backend with `terraform init -backend-config=dev.backend.hcl`; use `-migrate-state` when preserving an existing local state. Never initialize a fresh empty state over existing resources. Copy `terraform.tfvars.example` to the ignored `terraform.tfvars`, set the account guard, leave monitoring disabled, and build worker bundles before planning. Initially provision with `enable_web=false`, publish a bootstrap Docker image to ECR, create the session secret, then enable the web service with that existing image tag. IAM policies must be resolved and validated before application; initial provisioning may require separate plans for policy dependencies.

```bash
AWS_PROFILE=fog-mode-live node scripts/configure-session-secret.mjs dev
npm run build:worker
python3 scripts/terraform-profile.py fog-mode-live -chdir=terraform plan -out=tfplan
# Plans contain private data. Save JSON under ignored .data, not a public artifact.
mkdir -p .data
chmod 700 .data
python3 scripts/terraform-profile.py fog-mode-live -chdir=terraform show -json tfplan > .data/plan.json
AWS_PROFILE=fog-mode-live node scripts/ci/validate-policies.mjs .data/plan.json
# Review the plan, then apply the same saved plan.
python3 scripts/terraform-profile.py fog-mode-live -chdir=terraform apply tfplan
```

`validate-policies.mjs` invokes IAM Access Analyzer on changed identity/resource/trust policies, refuses unresolved documents, rejects errors/security warnings and dangerous IAM permission patterns. Suggestions are reported. Runtime IAM analysis was also checked with IAM Policy Autopilot before provisioning. Terraform plans are not uploaded by CI.

## Train data and delivery

The current deployment has SDK search and five-minute monitoring enabled; see [verified SDK results](railkit-sdk-verification.md). The following defaults describe a fresh deployment.

**Deployment does not imply live train monitoring is enabled.** The deployed scheduler starts disabled and the web uses `TRAIN_PROVIDER=disabled` until a valid RailKit SDK key is configured. Account signup, real verification emails, login, private journey storage and user preferences can work independently. Do not advertise real connection warnings until the provider and end-to-end SNS delivery have been checked.

Store the provider key in `/fog-mode/dev/railkit-api-key` as an SSM SecureString using the hidden prompt in `scripts/configure-secrets.py --profile fog-mode-live --expected-account-id YOUR_ACCOUNT_ID`. The script preserves the web session secret unless `--rotate-session-secret` is explicitly supplied. Set `railkit_request_budget=5000`, `railkit_budget_cycle` to the actual billing cycle, and `monitor_interval_seconds=300`. The shared budget does not auto-reset; update the cycle only after actual provider renewal. Confirm the plan and then set `railkit_enabled=true` for SDK search and scoped provider-secret access, and `monitoring_enabled=true` for scheduled checks. Search and monitor both need this credential. Never put keys in GitHub variables, client JavaScript or Terraform values.

Traveller notifications require both a verified Cognito email and explicit SNS subscription confirmation by that traveller. The optional operations email receives infrastructure alarms only. CloudWatch log groups retain 14 days; worker failures go to the failure queue with alarms. The account's initial Lambda concurrency quota is low, so functions use the shared account pool rather than invalid reserved concurrency; worker leases and conditional writes handle overlapping attempts. Check CloudWatch for throttling and request a quota increase before higher traffic.

## Failed deployment and rollback

A failing check blocks deployment. A deployment failure may leave some worker bundles updated; inspect the failed step before retrying. ECS manages web deployment health and canary rollback. The workflow additionally verifies that the expected image is the only active revision; a rollback to an old image is a failed release, not success.

For a web rollback, use a known previous ECR image from a successful Actions run, with an authenticated AWS profile and `WEB_SERVICE_ARN` set:

```bash
export AWS_PROFILE=fog-mode-live AWS_REGION=ap-south-1
export WEB_SERVICE_ARN=YOUR_TERRAFORM_WEB_SERVICE_ARN
node scripts/ci/update-web.mjs YOUR_PREVIOUS_ECR_IMAGE_WITH_TAG
node scripts/ci/wait-for-web.mjs YOUR_PREVIOUS_ECR_IMAGE_WITH_TAG
```

For a complete application rollback, revert the application change on `main` and push. The pipeline rebuilds that source as a new immutable release and redeploys both workers and web. Review data-format compatibility before reverting. Infrastructure changes are reviewed/applied separately with Terraform; automatic app deployments do not run `terraform destroy` or replace accounts/tables.

## SDK verification

The official SDK is kept as an external server package for Next.js and is shipped unchanged under `node_modules/railkit` in each Lambda ZIP. Build workers before planning, because Terraform archives `dist/lambda/monitor` and `dist/lambda/notify` including the package.

```bash
AWS_PROFILE=fog-mode-live AWS_REGION=ap-south-1 DATA_MODE=aws \
TRAIN_PROVIDER=railkit-sdk DYNAMODB_TABLE=fog-mode-dev \
RAILKIT_SECRET_PARAMETER=/fog-mode/dev/railkit-api-key \
RAILKIT_REQUEST_BUDGET=5000 RAILKIT_BUDGET_CYCLE=YOUR_ACTUAL_CYCLE \
npx tsx scripts/check-railkit.ts 12124 --live --search
```

This uses the stored key without printing it. It checks a real train route, source-reported live timestamp, a two-leg search and repeated-read caching. It consumes a small number of provider requests. The admin system view shows the app-side budget counter. This is not a replacement for the provider's billing dashboard.

After replacing an existing RailKit key in SSM, redeploy the web image and both workers so their cached SDK configuration reloads the key.
