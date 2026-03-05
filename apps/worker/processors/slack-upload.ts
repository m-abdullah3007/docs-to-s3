import { WebClient } from "@slack/web-api";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import type { SlackUploadJobData } from "../../packages/shared/types";

let _slack: WebClient | null = null;
let _s3: S3Client | null = null;

function getSlack(): WebClient {
  if (!_slack) {
    _slack = new WebClient(process.env.SLACK_BOT_TOKEN!);
  }
  return _slack;
}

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

interface SlackMessage {
  timestamp: string;
  user: string;
  text: string;
  files?: { id: string; name: string; url: string }[];
}

export async function processSlackUpload(data: SlackUploadJobData): Promise<void> {
  const slack = getSlack();
  const { channelId, date, jobGroupId } = data;

  // Resolve channel info and join if not already a member
  const channelInfo = await slack.conversations.info({ channel: channelId });
  const ch = channelInfo.channel as { name?: string; is_private?: boolean; is_member?: boolean };
  const channelName = ch.name ?? channelId;

  if (!ch.is_member) {
    if (ch.is_private) {
      throw new Error(`Bot is not a member of private channel #${channelName}. Please invite the bot manually.`);
    }
    // Public channel — join automatically
    await slack.conversations.join({ channel: channelId });
    console.log(`[SlackWorker] Joined public channel #${channelName}`);
  }

  // Build timestamps for the day (UTC)
  const dayStart = new Date(`${date}T00:00:00.000Z`);
  const dayEnd = new Date(`${date}T23:59:59.999Z`);
  const oldest = String(dayStart.getTime() / 1000);
  const latest = String(dayEnd.getTime() / 1000);

  // Fetch all messages for the day
  const messages: SlackMessage[] = [];
  let cursor: string | undefined;

  do {
    const res = await slack.conversations.history({
      channel: channelId,
      oldest,
      latest,
      limit: 200,
      cursor,
    });

    for (const msg of res.messages ?? []) {
      if (msg.subtype) continue; // skip join/leave system messages

      const slackMsg: SlackMessage = {
        timestamp: msg.ts ?? "",
        user: msg.user ?? msg.bot_id ?? "unknown",
        text: msg.text ?? "",
      };

      // Collect file attachments
      if (msg.files && msg.files.length > 0) {
        slackMsg.files = [];
        for (const f of msg.files) {
          if (f.url_private_download && f.id && f.name) {
            slackMsg.files.push({ id: f.id, name: f.name, url: f.url_private_download });
          }
        }
      }

      messages.push(slackMsg);
    }

    cursor = res.response_metadata?.next_cursor ?? undefined;
  } while (cursor);

  // Upload message JSON to S3
  const bucket = process.env.SLACK_S3_BUCKET!;
  const payload = {
    channel: channelName,
    date,
    exportedAt: new Date().toISOString(),
    jobGroupId,
    messages,
  };
  const jsonBody = Buffer.from(JSON.stringify(payload, null, 2), "utf-8");

  await getS3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `slack-exports/${channelName}/${date}.json`,
      Body: jsonBody,
      ContentLength: jsonBody.length,
      ContentType: "application/json",
    })
  );

  // Download and upload each file attachment
  for (const msg of messages) {
    for (const file of msg.files ?? []) {
      const response = await fetch(file.url, {
        headers: { Authorization: `Bearer ${process.env.SLACK_BOT_TOKEN!}` },
      });
      if (!response.ok) continue;

      const chunks: Buffer[] = [];
      const reader = response.body?.getReader();
      if (!reader) continue;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
      }
      const fileBody = Buffer.concat(chunks);

      await getS3().send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: `slack-exports/${channelName}/files/${file.id}-${file.name}`,
          Body: fileBody,
          ContentLength: fileBody.length,
          ContentType: response.headers.get("content-type") ?? "application/octet-stream",
        })
      );
    }
  }
}
