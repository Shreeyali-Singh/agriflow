# Deployment Notes

## App setup completed
- [x] `.env` removed from repo
- [x] `.env.example` created
- [x] `.gitignore` updated
- [x] `app/api/chat/route.ts` updated to use env vars
- [x] `app/api/upload/presigned/route.ts` updated
- [x] `app/api/upload/complete/route.ts` updated
- [x] `lib/aws-config.ts` updated for Captain bucket env vars
- [x] `lib/s3.ts` updated
- [x] `prisma/schema.prisma` cleaned up
- [x] duplicate Prisma wrapper removed
- [x] `Dockerfile` created
- [x] `.captain.yml` created
- [x] `.vela.yml` created
- [x] `app/api/healthz/route.ts` created
- [x] `sql/V1__initial_schema.sql` created

## Still to validate
- [ ] Prisma generation in Vela
- [ ] Captain database connection injection
- [ ] Captain secret/env setup
- [ ] Abacus outbound connectivity from Captain
- [ ] S3 bucket env injection (`BUCKET_DOCUMENTS_NAME`)
- [ ] First Vela build success
- [ ] First Captain deploy success

## Required runtime values
- `DATABASE_URL`
- `ABACUS_BASE_URL`
- `ABACUS_API_KEY`
- `ABACUS_DEPLOYMENT_TOKEN`
- `ABACUS_DEPLOYMENT_ID`
- `ABACUS_EXTRACTION_MODEL`
- `STORAGE_BUCKET_ENV_PREFIX=BUCKET_DOCUMENTS`
- `S3_FOLDER_PREFIX` (optional)
- `AWS_REGION` / `AWS_DEFAULT_REGION` if needed