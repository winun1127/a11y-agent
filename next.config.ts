import type { NextConfig } from "next";

const files = [
  "./skills/**/*",
  "./src/inpage/*.js",
  "./public/samples/**/*",
  "./node_modules/axe-core/axe.min.js",
  "./node_modules/playwright-core/browsers.json",
  "./node_modules/playwright-core/lib/**/*",
  "./node_modules/@sparticuz/chromium/bin/*",
  "./node_modules/pretendard/dist/public/static/Pretendard-Regular.otf",
  "./node_modules/pretendard/dist/public/static/Pretendard-Bold.otf",
];

const config: NextConfig = {
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium", "axe-core"],
  outputFileTracingIncludes: { "/api/audit": files, "/api/chat": files },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/((?!samples/).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
export default config;
