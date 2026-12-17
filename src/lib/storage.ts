import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Form-video storage (Neon Object Storage, S3-compatible). Private bucket:
 * the browser uploads with a short-lived presigned PUT and plays back with a presigned GET.
 * Video features switch off when the STORAGE_* variables are missing.
 */
const env = {
  endpoint: process.env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION,
  accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
  secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY,
  bucket: process.env.STORAGE_BUCKET,
};

export const videoUploadsEnabled = Object.values(env).every(Boolean);
export const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
/** Form videos are deleted this many days after upload (keeps the free storage plan free). */
export const VIDEO_RETENTION_DAYS = 30;

let client: S3Client | null = null;
function s3() {
  if (!videoUploadsEnabled) throw new Error("Video storage is not configured");
  client ??= new S3Client({
    endpoint: env.endpoint,
    region: env.region,
    credentials: { accessKeyId: env.accessKeyId!, secretAccessKey: env.secretAccessKey! },
    forcePathStyle: true,
    // Don't sign a checksum of an empty body into presigned PUTs (it would reject real uploads).
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  return client;
}

export function presignVideoUpload(key: string, contentType: string) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: env.bucket, Key: key, ContentType: contentType }), {
    expiresIn: 15 * 60,
  });
}

export function presignVideoView(key: string) {
  return getSignedUrl(s3(), new GetObjectCommand({ Bucket: env.bucket, Key: key }), { expiresIn: 6 * 60 * 60 });
}

export async function deleteVideo(key: string) {
  if (!videoUploadsEnabled) return;
  await s3().send(new DeleteObjectCommand({ Bucket: env.bucket, Key: key }));
}

/** Delete every object older than the cutoff. Returns the deleted keys. */
export async function deleteVideosOlderThan(cutoff: Date) {
  const old: string[] = [];
  let token: string | undefined;
  do {
    const page = await s3().send(new ListObjectsV2Command({ Bucket: env.bucket, ContinuationToken: token }));
    for (const o of page.Contents ?? []) if (o.Key && o.LastModified && o.LastModified < cutoff) old.push(o.Key);
    token = page.NextContinuationToken;
  } while (token);
  for (let i = 0; i < old.length; i += 1000) {
    await s3().send(
      new DeleteObjectsCommand({
        Bucket: env.bucket,
        Delete: { Objects: old.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }
  return old;
}
