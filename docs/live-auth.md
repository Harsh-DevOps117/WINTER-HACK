# Live local authentication template

Configure your own AWS environment using the placeholders below. Personal deployment identifiers and all credentials were omitted from this handoff.

Provisioned with Terraform on 20 December 2026:

| Resource          | Value                                              |
| ----------------- | -------------------------------------------------- |
| AWS account       | `YOUR_AWS_ACCOUNT_ID`                                     |
| Region            | `ap-south-1`                                       |
| CLI profile       | `fog-mode-live`                                    |
| Cognito pool      | `YOUR_COGNITO_USER_POOL_ID` (`fog-mode-dev-travellers`) |
| Public app client | `YOUR_COGNITO_APP_CLIENT_ID`                       |
| Admin group       | `admins` (no automatic membership)                 |
| DynamoDB table    | `fog-mode-dev`                                     |

These resource IDs are configuration identifiers, not passwords or AWS credentials. Secrets, sessions, and Terraform state remain excluded from Git. The pre-existing Cognito pool belongs to another application and was not modified.

The original `fog-mode` profile uses a different AWS account (`OTHER_AWS_ACCOUNT_ID`). Use `fog-mode-live` for these resources. The local ignored Terraform variables pin `expected_account_id` to the correct account so an accidental deployment with another profile fails before changing resources.

The running local server is a transient user service named `fog-mode-live.service`, bound to `127.0.0.1:3000`. Open **http://localhost:3000/signup**, reload the page, and create a real account using a password entered only in the browser. Old demo credentials do not migrate. Cognito sends the verification code from its default managed sender; enter it in the app, never share it with an operator.

```bash
systemctl --user status fog-mode-live.service
journalctl --user -u fog-mode-live.service --no-pager -n 30
systemctl --user stop fog-mode-live.service
```

To start it manually after a reboot (or after stopping the service):

```bash
npm run start:live-local -- \
  --profile fog-mode-live \
  --expected-account-id YOUR_AWS_ACCOUNT_ID \
  --terraform /tmp/fog-terraform/terraform
```

Install Terraform on PATH or update the `--terraform` argument if the temporary installation is removed. The server uses the local AWS login profile, which refreshes temporary credentials until the login session expires. Re-authenticate when necessary. Credentials are not embedded into the Next.js bundle, container, or repository. The local session-signing secret is stored with mode 0600 in ignored `.data/`.

Only authentication resources and the data table were applied. EventBridge scheduling, monitoring Lambdas, SNS journey delivery, and App Runner hosting are still pending their separate full deployment. Actual email verification does not imply that live train monitoring or journey notifications are already running.
