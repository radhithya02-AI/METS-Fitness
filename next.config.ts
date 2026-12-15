import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // The Docker image sets NEXT_OUTPUT=standalone for a small self-contained server; `npm start` and Vercel use the default.
  ...(process.env.NEXT_OUTPUT === "standalone" && { output: "standalone" }),
};

export default config;
