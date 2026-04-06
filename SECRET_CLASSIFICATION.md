# Secret Classification

## Store as secrets
These should not be committed to git and should be stored in Captain secret/config management.

- `DATABASE_URL`
- `ABACUS_API_KEY`
- `ABACUS_DEPLOYMENT_TOKEN`

## Usually treat as sensitive too
Depending on team practice, keep these in secret/config storage as well.

- `ABACUS_DEPLOYMENT_ID`
- `ABACUS_BASE_URL`

## Normal environment config
These are typically safe as plain env vars.

- `ABACUS_EXTRACTION_MODEL`
- `STORAGE_BUCKET_ENV_PREFIX=BUCKET_DOCUMENTS`
- `S3_FOLDER_PREFIX`
- `AWS_REGION`
- `AWS_DEFAULT_REGION`

## Captain-provided values
These should come from Captain resources, not hardcoded in app code.

### From Postgres resource
- `DATABASE_URL`

### From S3 resource
- `BUCKET_DOCUMENTS_NAME`
- `BUCKET_DOCUMENTS_ARN`
- `BUCKET_DOCUMENTS_KEY_ID`