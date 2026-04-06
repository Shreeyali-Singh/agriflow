# Runtime Environment Matrix

## Required in all environments

### Database
- `DATABASE_URL`
  - Postgres connection string provided by Captain-managed database

### Abacus
- `ABACUS_BASE_URL`
- `ABACUS_API_KEY`
- `ABACUS_DEPLOYMENT_TOKEN`
- `ABACUS_DEPLOYMENT_ID`
- `ABACUS_EXTRACTION_MODEL`

### S3 / Storage
- `STORAGE_BUCKET_ENV_PREFIX=BUCKET_DOCUMENTS`
- `S3_FOLDER_PREFIX` (optional)
- `AWS_REGION` (only if needed)
- `AWS_DEFAULT_REGION` (only if needed)

## Expected Captain-provided bucket env vars
Because `.captain.yml` defines:

```yaml
storage:
  s3:
    documents: