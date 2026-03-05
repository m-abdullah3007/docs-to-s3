import { google } from "googleapis";
import type { DriveFile } from "@docs-to-s3/shared/types";

const SCOPES = [
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/admin.directory.user.readonly",
];

function getServiceAccountAuth(impersonateEmail: string) {
  return new google.auth.JWT({
    email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!,
    key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
    scopes: SCOPES,
    subject: impersonateEmail,
  });
}

export async function listAllOrgUsers(): Promise<string[]> {
  const auth = getServiceAccountAuth(process.env.GOOGLE_ADMIN_EMAIL!);
  const admin = google.admin({ version: "directory_v1", auth });

  const users: string[] = [];
  let pageToken: string | undefined;

  do {
    const res = await admin.users.list({
      customer: "my_customer",
      maxResults: 100,
      pageToken,
      projection: "basic",
    });

    const batch = res.data.users ?? [];
    batch.forEach((u) => {
      if (u.primaryEmail) users.push(u.primaryEmail);
    });

    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return users;
}

export async function listFilesForUser(
  userEmail: string,
  pageSize = 100
): Promise<DriveFile[]> {
  const auth = getServiceAccountAuth(userEmail);
  const drive = google.drive({ version: "v3", auth });

  const files: DriveFile[] = [];
  let pageToken: string | undefined;

  do {
    const res = await drive.files.list({
      pageSize: Math.min(pageSize, 100),
      pageToken,
      fields: "nextPageToken, files(id, name, mimeType, size, modifiedTime)",
      q: "trashed = false",
    });

    const batch = res.data.files ?? [];
    batch.forEach((f) => {
      files.push({
        id: f.id!,
        name: f.name!,
        mimeType: f.mimeType!,
        size: f.size ?? undefined,
        modifiedTime: f.modifiedTime ?? undefined,
        ownerEmail: userEmail,
      });
    });

    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);

  return files;
}

export async function listAllDriveFiles(pageSize = 50): Promise<DriveFile[]> {
  const users = await listAllOrgUsers();

  const CONCURRENCY = 5;
  const allFiles: DriveFile[] = [];

  for (let i = 0; i < users.length; i += CONCURRENCY) {
    const batch = users.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map((email) => listFilesForUser(email, pageSize))
    );

    results.forEach((result) => {
      if (result.status === "fulfilled") {
        allFiles.push(...result.value);
      }
    });
  }

  return allFiles;
}

export async function downloadFile(
  fileId: string,
  mimeType: string,
  ownerEmail: string
): Promise<{ stream: NodeJS.ReadableStream; exportMimeType: string; extension: string }> {
  const auth = getServiceAccountAuth(ownerEmail);
  const drive = google.drive({ version: "v3", auth });

  const GOOGLE_MIME_EXPORTS: Record<string, { mime: string; ext: string }> = {
    "application/vnd.google-apps.document": {
      mime: "application/pdf",
      ext: ".pdf",
    },
    "application/vnd.google-apps.spreadsheet": {
      mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ext: ".xlsx",
    },
    "application/vnd.google-apps.presentation": {
      mime: "application/pdf",
      ext: ".pdf",
    },
    "application/vnd.google-apps.form": {
      mime: "application/zip",
      ext: ".zip",
    },
  };

  if (GOOGLE_MIME_EXPORTS[mimeType]) {
    const { mime, ext } = GOOGLE_MIME_EXPORTS[mimeType];
    const res = await drive.files.export(
      { fileId, mimeType: mime },
      { responseType: "stream" }
    );
    return { stream: res.data as NodeJS.ReadableStream, exportMimeType: mime, extension: ext };
  }

  const res = await drive.files.get(
    { fileId, alt: "media" },
    { responseType: "stream" }
  );

  const ext = "." + (mimeType.split("/")[1] ?? "bin");
  return { stream: res.data as NodeJS.ReadableStream, exportMimeType: mimeType, extension: ext };
}
