# Docs to S3

A full-stack export tool that streams **Google Drive files** and **Slack channel messages** into **AWS S3**, with a real-time dashboard UI.

## Features

- **Google Drive → S3** — List, filter, and export Drive files (Docs, Sheets, Slides, PDFs, etc.) to S3
- **Slack → S3** — Export channel messages and file attachments by date range to a separate S3 bucket
- **BullMQ queue** — Resilient background job processing with retries and exponential backoff
- **Real-time progress** — Live export progress polling in the dashboard
- **Bull Board UI** — Visual queue monitor at `http://localhost:3001/queues`
- **Export history** — Persisted in localStorage across page refreshes

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15 (App Router), Tailwind CSS, Apollo Client |
| API | Apollo Server v5 (GraphQL), Next.js Route Handler |
| Queue | BullMQ + Redis Cloud |
| Storage | AWS S3 (PutObject streaming) |
| Google Auth | Service Account + Domain Wide Delegation |
| Slack Auth | Bot Token (`xoxb-*`) |
| Monorepo | npm workspaces |

## Project Structure

```
docs-to-s3/
├── apps/
│   ├── web/                  # Next.js app
│   │   ├── app/              # App Router pages & API routes
│   │   ├── components/       # Dashboard, SlackTab, FileTable, etc.
│   │   ├── graphql/          # Apollo schema + resolvers
│   │   └── lib/              # drive.ts, slack.ts, queue.ts
│   └── worker/               # BullMQ worker process
│       └── processors/       # upload.ts, slack-upload.ts
└── packages/
    └── shared/               # Shared TypeScript types
```

## Environment Variables

Create a `.env` file in the project root:

```env
# Google Service Account (Domain Wide Delegation)
GOOGLE_SERVICE_ACCOUNT_EMAIL=...
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_ADMIN_EMAIL=admin@yourdomain.com

# AWS S3
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=ap-south-1
S3_BUCKET_NAME=your-drive-bucket

# Redis
REDIS_URL=redis://default:password@host:port

# Slack
SLACK_BOT_TOKEN=xoxb-...
SLACK_S3_BUCKET=your-slack-bucket

# App
NEXT_PUBLIC_GRAPHQL_URL=http://localhost:3000/api/graphql
```

## Getting Started

### Prerequisites

- Node.js 18+
- Redis instance (Redis Cloud free tier works)
- AWS S3 buckets (one for Drive, one for Slack)
- Google Cloud project with a Service Account + Domain Wide Delegation
- Slack App with a Bot Token

### Install

```bash
npm install
```

### Run

Open two terminals:

```bash
# Terminal 1 — Next.js web app
npm run dev --workspace=apps/web

# Terminal 2 — BullMQ worker
npm run dev --workspace=apps/worker
```

- Dashboard: [http://localhost:3000](http://localhost:3000)
- Bull Board: [http://localhost:3001/queues](http://localhost:3001/queues)

## Google Drive Setup

1. Create a **Service Account** in Google Cloud Console
2. Enable **Domain Wide Delegation** on the service account
3. In Google Workspace Admin → Security → API Controls, authorize the service account with scope `https://www.googleapis.com/auth/drive.readonly`

## Slack Setup

1. Create a Slack App at [api.slack.com/apps](https://api.slack.com/apps)
2. Add Bot Token Scopes: `channels:read`, `channels:history`, `groups:read`, `groups:history`, `files:read`
3. Install the app to your workspace and copy the **Bot User OAuth Token**
4. Invite the bot to any private channels you want to export: `/invite @YourBotName`

## S3 Output Structure

**Google Drive exports:**
```
s3://your-drive-bucket/drive-exports/{owner-email}/{filename}
```

**Slack exports:**
```
s3://your-slack-bucket/slack-exports/{channel-name}/YYYY-MM-DD.json
s3://your-slack-bucket/slack-exports/{channel-name}/files/{file-id}-{filename}
```

## IAM Policy

The AWS IAM user needs `s3:PutObject` on both buckets:

```json
{
  "Effect": "Allow",
  "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket"],
  "Resource": [
    "arn:aws:s3:::your-drive-bucket/*",
    "arn:aws:s3:::your-slack-bucket/*"
  ]
}
```
