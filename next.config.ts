import type { NextConfig } from "next";
import path from "node:path";

const allowedDevOrigins = (process.env.ALLOWED_DEV_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Allow the LAN IP hostname when testing from a phone in dev mode.
  ...(allowedDevOrigins.length > 0 ? { allowedDevOrigins } : {}),
  // Pin the workspace root to this project so a stray lockfile elsewhere
  // (e.g. in the home directory) doesn't get auto-selected.
  turbopack: {
    root: path.resolve(),
  },
};

export default nextConfig;
