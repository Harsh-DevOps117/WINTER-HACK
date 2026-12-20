# Fog Mode — AWS backend foundation

Fog Mode watches a two-train journey and gives its traveller a heads-up when the connection is at risk.

This first contribution contains the shared project setup, connection-risk engine, account/session and train-provider services, Lambda workers, Terraform infrastructure, and backend tests.

The remaining Next.js frontend, server actions, application assets, container setup, and browser tests are supplied as the second collaboration contribution. The complete web app can be built after those files are added.

## Validate this backend contribution

```bash
npm ci
npm test
npm run build:worker
```

## Add the frontend contribution

The second contributor should clone this repository, extract `WINTER-HACK-friend-part.zip` into its root, review the changes, and commit/push using their own Git identity. The frontend archive replaces this temporary README with the complete project documentation.

Credentials, local account data, Terraform state, generated builds, and the original local Git history are excluded. Deployments need an authenticated AWS profile and their own configuration. Never commit `.env` files or Terraform state.
