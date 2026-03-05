import { listAllDriveFiles } from "@/lib/drive";
import { enqueueExportJobs, getUploadQueue, enqueueSlackJobs, getSlackQueue } from "@/lib/queue";
import { listSlackChannels } from "@/lib/slack";
import type { DriveFile, ExportJob } from "@docs-to-s3/shared/types";

interface ExportFileInput {
  id: string;
  name: string;
  mimeType: string;
  ownerEmail: string;
}

async function buildExportStatus(queue: ReturnType<typeof getUploadQueue> | ReturnType<typeof getSlackQueue>, jobGroupId: string): Promise<ExportJob> {
  const jobs = await queue.getJobs(["active", "waiting", "completed", "failed"]);
  const groupJobs = jobs.filter((j) => j.data.jobGroupId === jobGroupId);

  const totalFiles = groupJobs.length;
  const completedJobs = groupJobs.filter((j) => j.returnvalue !== undefined);
  const failedJobs = groupJobs.filter((j) => j.failedReason !== undefined);
  const processedFiles = completedJobs.length;
  const failedCount = failedJobs.length;
  const progress = totalFiles > 0 ? (processedFiles / totalFiles) * 100 : 0;

  let status: ExportJob["status"] = "pending";
  if (processedFiles + failedCount === totalFiles && totalFiles > 0) {
    status = failedCount === totalFiles ? "failed" : "completed";
  } else if (processedFiles > 0 || failedCount > 0) {
    status = "active";
  }

  const failedDetails = failedJobs.map((j) => ({
    fileId: (j.data as { fileId?: string; channelId?: string }).fileId ?? (j.data as { channelId?: string }).channelId ?? "",
    fileName: (j.data as { fileName?: string; channelName?: string }).fileName ?? (j.data as { channelName?: string }).channelName ?? "",
    error: j.failedReason ?? "Unknown error",
  }));

  return { jobGroupId, status, totalFiles, processedFiles, failedFiles: failedCount, progress, failedDetails };
}

export const resolvers = {
  Query: {
    listDriveFiles: async (
      _: unknown,
      { pageSize = 50 }: { pageSize?: number; pageToken?: string }
    ) => {
      const files = await listAllDriveFiles(pageSize);
      return {
        files,
        totalCount: files.length,
        nextPageToken: null,
      };
    },

    getExportStatus: async (_: unknown, { jobGroupId }: { jobGroupId: string }) => {
      return buildExportStatus(getUploadQueue(), jobGroupId);
    },

    listSlackChannels: async () => {
      return listSlackChannels();
    },

    getSlackExportStatus: async (_: unknown, { jobGroupId }: { jobGroupId: string }) => {
      return buildExportStatus(getSlackQueue(), jobGroupId);
    },
  },

  Mutation: {
    startExport: async (
      _: unknown,
      { files }: { files: ExportFileInput[]; batchSize?: number }
    ) => {
      const driveFiles: DriveFile[] = files.map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        ownerEmail: f.ownerEmail,
      }));

      const jobGroupId = await enqueueExportJobs(driveFiles);

      return {
        jobGroupId,
        status: "pending",
        totalFiles: driveFiles.length,
        processedFiles: 0,
        failedFiles: 0,
        progress: 0,
        failedDetails: [],
      };
    },

    startSlackExport: async (
      _: unknown,
      { channelIds, startDate, endDate }: { channelIds: string[]; startDate: string; endDate: string }
    ) => {
      const jobGroupId = await enqueueSlackJobs(channelIds, startDate, endDate);
      const totalJobs = channelIds.length * datesToExport(startDate, endDate).length;

      return {
        jobGroupId,
        status: "pending",
        totalFiles: totalJobs,
        processedFiles: 0,
        failedFiles: 0,
        progress: 0,
        failedDetails: [],
      };
    },
  },
};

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
