import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createS3Client, getBucketConfig, validateS3Config } from "./aws-config";

function getStorageConfigOrThrow() {
  validateS3Config();

  const s3Client = createS3Client();
  const { bucketName, folderPrefix, region } = getBucketConfig();

  return { s3Client, bucketName, folderPrefix, region };
}

function normalizeFolderPrefix(prefix: string) {
  if (!prefix) return "";
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function detectContentType(fileName: string) {
  const lower = fileName.toLowerCase();

  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".txt")) return "text/plain";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".doc")) return "application/msword";
  if (lower.endsWith(".docx"))
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  return "application/octet-stream";
}

export async function checkBucketAccess() {
  const { s3Client, bucketName } = getStorageConfigOrThrow();

  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucketName }));
    return true;
  } catch (error) {
    console.error("S3 bucket access check failed:", error);
    return false;
  }
}

export async function generatePresignedUploadUrl(
  fileName: string,
  contentType?: string,
  isPublic = false
) {
  const { s3Client, bucketName, folderPrefix } = getStorageConfigOrThrow();

  const timestamp = Date.now();
  const safeFileName = sanitizeFileName(fileName);
  const normalizedPrefix = normalizeFolderPrefix(folderPrefix);
  const baseFolder = isPublic ? "public/uploads" : "uploads";
  const cloudStoragePath = `${normalizedPrefix}${baseFolder}/${timestamp}-${safeFileName}`;

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: cloudStoragePath,
    ContentType: contentType || detectContentType(fileName),
    ContentDisposition: "attachment",
  });

  const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

  return { uploadUrl, cloud_storage_path: cloudStoragePath };
}

export async function getFileUrl(
  cloudStoragePath: string,
  _isPublic: boolean,
  disposition: "attachment" | "inline" = "attachment"
) {
  const { s3Client, bucketName } = getStorageConfigOrThrow();

  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: cloudStoragePath,
    ResponseContentDisposition: disposition,
  });

  return await getSignedUrl(s3Client, command, { expiresIn: 3600 });
}

export async function getFileBuffer(cloudStoragePath: string): Promise<Buffer> {
  const { s3Client, bucketName } = getStorageConfigOrThrow();

  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: cloudStoragePath,
  });

  const response = await s3Client.send(command);
  const byteArray = await response.Body?.transformToByteArray();

  if (!byteArray) {
    throw new Error("Could not read file body as byte array");
  }

  return Buffer.from(byteArray);
}

export async function deleteFile(cloudStoragePath: string) {
  const { s3Client, bucketName } = getStorageConfigOrThrow();

  const command = new DeleteObjectCommand({
    Bucket: bucketName,
    Key: cloudStoragePath,
  });

  await s3Client.send(command);
}