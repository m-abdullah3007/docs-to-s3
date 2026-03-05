import { google } from "googleapis";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import type { UploadJobData } from "../../../packages/shared/types";

const SCOPES = ["https://www.googleapis.com/auth/drive.readonly"];

const GOOGLE_MIME_EXPORTS: Record<string, { mime: string; ext: string }> = {
  "application/vnd.google-apps.document": { mime: "application/pdf", ext: ".pdf" },
  "application/vnd.google-apps.spreadsheet": {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ext: ".xlsx",
  },
  "application/vnd.google-apps.presentation": { mime: "application/pdf", ext: ".pdf" },
  "application/vnd.google-apps.form": { mime: "application/zip", ext: ".zip" },
};

let _s3: S3Client | null = null;

function getS3(): S3Client {
  if (!_s3) {
    _s3 = new S3Client({
      region: process.env.AWS_REGION!,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }
  return _s3;
}

function getDriveClient(ownerEmail: string) {
  const auth = new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!,
    key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    scopes: SCOPES,
    subject: ownerEmail,
  });
  return google.drive({ version: "v3", auth });
}

export async function processUpload(data: UploadJobData): Promise<void> {
  const { fileId, fileName, mimeType, ownerEmail, s3Key } = data;
  const drive = getDriveClient(ownerEmail);

  let stream: NodeJS.ReadableStream;
  let contentType: string;
  let finalS3Key = s3Key;

  if (GOOGLE_MIME_EXPORTS[mimeType]) {
    const { mime, ext } = GOOGLE_MIME_EXPORTS[mimeType];
    const res = await drive.files.export(
      { fileId, mimeType: mime },
      { responseType: "stream" }
    );
    stream = res.data as NodeJS.ReadableStream;
    contentType = mime;
    if (!finalS3Key.endsWith(ext)) finalS3Key += ext;
  } else {
    const res = await drive.files.get(
      { fileId, alt: "media" },
      { responseType: "stream" }
    );
    stream = res.data as NodeJS.ReadableStream;
    contentType = mimeType;
  }

  // Buffer the stream so ContentLength is known (required by PutObjectCommand)
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const body = Buffer.concat(chunks);

  await getS3().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET_NAME!,
      Key: finalS3Key,
      Body: body,
      ContentLength: body.length,
      ContentType: contentType,
      Metadata: {
        "original-name": fileName,
        "owner-email": ownerEmail,
      },
    })
  );
}
