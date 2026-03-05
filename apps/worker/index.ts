import { config } from "dotenv";
import { resolve } from "path";
config({ path: resolve(__dirname, "../../.env") });
import { Worker, Queue } from "bullmq";
import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import express from "express";
import { processUpload } from "./processors/upload";
import { processSlackUpload } from "./processors/slack-upload";
import type { UploadJobData, SlackUploadJobData } from "../../packages/shared/types";

const REDIS_CONN = { url: process.env.REDIS_URL! };
const DRIVE_QUEUE = "s3-upload";
const SLACK_QUEUE = "slack-upload";
const CONCURRENCY = 5;

// Drive worker
const driveWorker = new Worker<UploadJobData>(
  DRIVE_QUEUE,
  async (job) => {
    console.log(`[DriveWorker] Processing job ${job.id} — ${job.data.fileName} (${job.data.ownerEmail})`);
    await processUpload(job.data);
    console.log(`[DriveWorker] Completed job ${job.id} — uploaded to ${job.data.s3Key}`);
  },
  { connection: REDIS_CONN, concurrency: CONCURRENCY }
);

driveWorker.on("completed", (job) => console.log(`[DriveWorker] ✓ ${job.data.fileName}`));
driveWorker.on("failed", (job, err) => console.error(`[DriveWorker] ✗ ${job?.data.fileName} — ${err.message}`));
driveWorker.on("error", (err) => console.error("[DriveWorker] Error:", err));

// Slack worker
const slackWorker = new Worker<SlackUploadJobData>(
  SLACK_QUEUE,
  async (job) => {
    console.log(`[SlackWorker] Processing job ${job.id} — #${job.data.channelName ?? job.data.channelId} on ${job.data.date}`);
    await processSlackUpload(job.data);
    console.log(`[SlackWorker] Completed job ${job.id}`);
  },
  { connection: REDIS_CONN, concurrency: CONCURRENCY }
);

slackWorker.on("completed", (job) => console.log(`[SlackWorker] ✓ #${job.data.channelName} / ${job.data.date}`));
slackWorker.on("failed", (job, err) => console.error(`[SlackWorker] ✗ ${job?.data.channelName} / ${job?.data.date} — ${err.message}`));
slackWorker.on("error", (err) => console.error("[SlackWorker] Error:", err));

console.log(`[Worker] Started — Drive queue: "${DRIVE_QUEUE}", Slack queue: "${SLACK_QUEUE}" (concurrency: ${CONCURRENCY})`);
console.log(`[Worker] Redis: ${process.env.REDIS_URL?.split("@")[1] ?? "connected"}`);

// Bull Board UI
const driveQueue = new Queue<UploadJobData>(DRIVE_QUEUE, { connection: REDIS_CONN });
const slackQueue = new Queue<SlackUploadJobData>(SLACK_QUEUE, { connection: REDIS_CONN });
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath("/queues");
createBullBoard({
  queues: [new BullMQAdapter(driveQueue), new BullMQAdapter(slackQueue)],
  serverAdapter,
});
const app = express();
app.use("/queues", serverAdapter.getRouter());
app.listen(3001, () => {
  console.log("[Worker] Bull Board → http://localhost:3001/queues");
});
