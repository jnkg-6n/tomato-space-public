const cloudflarePages = process.env.CF_PAGES === "1";

/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  env: { NEXT_PUBLIC_NEXT_LOCAL: cloudflarePages ? "0" : "1" },
  ...(cloudflarePages
    ? { output: "export", pageExtensions: ["tsx", "ts", "jsx"], images: { unoptimized: true } }
    : {}),
};

export default config;
