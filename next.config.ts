import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  typedRoutes: true,
  outputFileTracingIncludes: {
    "/api/documents": [
      "./workers/pdf.mts",
      "./node_modules/pdfjs-dist/legacy/build/pdf{,.worker}.mjs",
      "./node_modules/pdfjs-dist/{cmaps,standard_fonts}/**/*",
      "./node_modules/@napi-rs/canvas*/**/*",
    ],
  },
};

export default nextConfig;
