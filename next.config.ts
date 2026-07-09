import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A stray package-lock.json in the home directory makes Next mis-infer the
  // workspace root; pin it explicitly.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;
