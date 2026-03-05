import type { NextConfig } from "next";
import { config } from "dotenv";
import { resolve } from "path";

// Load root .env for monorepo (Next.js only looks in apps/web/ by default)
config({ path: resolve(__dirname, "../../.env") });

const nextConfig: NextConfig = {
  serverExternalPackages: ["bullmq", "ioredis", "googleapis"],
};

export default nextConfig;
