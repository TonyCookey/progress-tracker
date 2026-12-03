import { S3Client } from "@aws-sdk/client-s3";

export const r2 = new S3Client({
  region: "auto",
  // Otherwise the SDK signs presigned PUT urls with the CRC32 of an empty body, which
  // can't match the photo the browser then uploads.
  requestChecksumCalculation: "WHEN_REQUIRED",
  endpoint: process.env.R2_ENDPOINT!,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY!,
    secretAccessKey: process.env.R2_SECRET_KEY!,
  },
});
