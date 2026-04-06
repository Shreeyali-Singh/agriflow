import { S3Client } from "@aws-sdk/client-s3";

const STORAGE_BUCKET_ENV_PREFIX =
  process.env.STORAGE_BUCKET_ENV_PREFIX ?? "BUCKET_DOCUMENTS";

export function getBucketConfig() {
  const bucketName = process.env[`${STORAGE_BUCKET_ENV_PREFIX}_NAME`] ?? "";
  const folderPrefix = process.env.S3_FOLDER_PREFIX ?? "";
  const region =
    process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1";

  return {
    bucketName,
    folderPrefix,
    region,
  };
}

export function createS3Client() {
  return new S3Client({
    region:
      process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION ?? "us-east-1",
  });
}

export function validateS3Config() {
  const { bucketName } = getBucketConfig();

  if (!bucketName) {
    throw new Error(
      "Missing S3 bucket configuration. Expected Captain bucket env var such as BUCKET_DOCUMENTS_NAME."
    );
  }
}