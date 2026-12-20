#!/usr/bin/env bash
set -euo pipefail
: "${AWS_REGION:?}" "${EXPECTED_ACCOUNT_ID:?}" "${ECR_REPOSITORY:?}" "${WEB_SERVICE_ARN:?}" "${RELEASE_TAG:?}" "${STACK_NAME:?}"
[[ "$RELEASE_TAG" =~ ^[a-f0-9]{40}(-[0-9]+)?$ ]] || { echo 'Invalid immutable release tag'; exit 1; }
account=$(aws sts get-caller-identity --query Account --output text)
[[ "$account" == "$EXPECTED_ACCOUNT_ID" ]] || { echo 'Wrong AWS account'; exit 1; }
image="${ECR_REPOSITORY}:${RELEASE_TAG}"
registry="${ECR_REPOSITORY%%/*}"
aws ecr get-login-password --region "$AWS_REGION" | docker login --username AWS --password-stdin "$registry"
trap 'docker logout "$registry" >/dev/null 2>&1 || true' EXIT
docker build --tag "$image" .
docker push "$image"
for worker in monitor notify; do
  (cd "dist/lambda/${worker}" && zip -qr "../../${worker}.zip" .)
  aws lambda update-function-code --function-name "${STACK_NAME}-${worker}" --zip-file "fileb://dist/${worker}.zip" --query '[FunctionName,CodeSha256]' --output json
  aws lambda wait function-updated-v2 --function-name "${STACK_NAME}-${worker}"
done
node scripts/ci/update-web.mjs "$image"
node scripts/ci/wait-for-web.mjs "$image"
