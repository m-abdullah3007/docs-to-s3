export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  ownerEmail: string;
}

export interface ExportJob {
  jobGroupId: string;
  status: "pending" | "active" | "completed" | "failed";
  totalFiles: number;
  processedFiles: number;
  failedFiles: number;
  progress: number;
  failedDetails?: FailedFile[];
}

export interface FailedFile {
  fileId: string;
  fileName: string;
  error: string;
}

export interface UploadJobData {
  fileId: string;
  fileName: string;
  mimeType: string;
  ownerEmail: string;
  s3Key: string;
  jobGroupId: string;
}

export interface SlackChannel {
  id: string;
  name: string;
  isPrivate: boolean;
  memberCount: number;
  topic: string;
  purpose: string;
}

export interface SlackUploadJobData {
  channelId: string;
  channelName: string;
  date: string; // YYYY-MM-DD
  jobGroupId: string;
}
