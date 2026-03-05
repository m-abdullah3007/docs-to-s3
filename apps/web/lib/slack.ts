import { WebClient } from "@slack/web-api";
import type { SlackChannel } from "@docs-to-s3/shared/types";

let _client: WebClient | null = null;

function getSlackClient(): WebClient {
  if (!_client) {
    _client = new WebClient(process.env.SLACK_BOT_TOKEN!);
  }
  return _client;
}

export async function listSlackChannels(): Promise<SlackChannel[]> {
  const client = getSlackClient();
  const channels: SlackChannel[] = [];
  let cursor: string | undefined;

  do {
    const res = await client.conversations.list({
      types: "public_channel,private_channel",
      exclude_archived: true,
      limit: 200,
      cursor,
    });

    for (const ch of res.channels ?? []) {
      channels.push({
        id: ch.id ?? "",
        name: ch.name ?? "",
        isPrivate: ch.is_private ?? false,
        memberCount: ch.num_members ?? 0,
        topic: ch.topic?.value ?? "",
        purpose: ch.purpose?.value ?? "",
      });
    }

    cursor = res.response_metadata?.next_cursor ?? undefined;
  } while (cursor);

  return channels;
}
