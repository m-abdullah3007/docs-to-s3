import { Queue } from "bullmq";
import { v4 as uuidv4 } from "uuid";
import type { UploadJobData, DriveFile, SlackUploadJobData } from "@docs-to-s3/shared/types";

let _uploadQueue: Queue<UploadJobData> | null = null;
let _slackQueue: Queue<SlackUploadJobData> | null = null;

export function getUploadQueue(): Queue<UploadJobData> {
  if (!_uploadQueue) {
    _uploadQueue = new Queue<UploadJobData>("s3-upload", {
      connection: { url: process.env.REDIS_URL! },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: false,
        removeOnFail: false,
      },
    });
  }
  return _uploadQueue;
}

export function getSlackQueue(): Queue<SlackUploadJobData> {
  if (!_slackQueue) {
    _slackQueue = new Queue<SlackUploadJobData>("slack-upload", {
      connection: { url: process.env.REDIS_URL! },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: false,
        removeOnFail: false,
      },
    });
  }
  return _slackQueue;
}

export async function enqueueExportJobs(files: DriveFile[]): Promise<string> {
  const queue = getUploadQueue();
  const jobGroupId = uuidv4();

  const jobs = files.map((file) => {
    const s3Key = `drive-exports/${file.ownerEmail}/${file.name}`;
    const data: UploadJobData = {
      fileId: file.id,
      fileName: file.name,
      mimeType: file.mimeType,
      ownerEmail: file.ownerEmail,
      s3Key,
      jobGroupId,
    };
    return {
      name: "upload-file",
      data,
      opts: { jobId: `${jobGroupId}-${file.id}` },
    };
  });

  await queue.addBulk(jobs);
  return jobGroupId;
}

export async function enqueueSlackJobs(
  channelIds: string[],
  startDate: string,
  endDate: string
): Promise<string> {
  const queue = getSlackQueue();
  const jobGroupId = uuidv4();

  const dates = datesToExport(startDate, endDate);
  const jobs: { name: string; data: SlackUploadJobData; opts: { jobId: string } }[] = [];

  for (const channelId of channelIds) {
    for (const date of dates) {
      const data: SlackUploadJobData = {
        channelId,
        channelName: channelId, // will be resolved by worker
        date,
        jobGroupId,
      };
      jobs.push({
        name: "slack-export",
        data,
        opts: { jobId: `${jobGroupId}-${channelId}-${date}` },
      });
    }
  }

  await queue.addBulk(jobs);
  return jobGroupId;
}

function datesToExport(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const current = new Date(startDate);
  const end = new Date(endDate);
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }
  return dates;
}
