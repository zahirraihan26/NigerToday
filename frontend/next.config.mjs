import path from "path";
import { fileURLToPath } from "url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  /* config options here */
  outputFileTracingRoot: rootDir,
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    root: rootDir,
  },
};

export default nextConfig;
