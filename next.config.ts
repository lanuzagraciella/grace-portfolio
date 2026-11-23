import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Paid files live in /private-files and are only ever streamed by the
  // download route after an order is verified, so make sure they ship with it.
  outputFileTracingIncludes: {
    "/api/download": ["./private-files/**/*"],
  },
};

export default nextConfig;
