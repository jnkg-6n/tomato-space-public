const cloudflarePages = process.env.CF_PAGES === "1";

/** @type {import('next').NextConfig} */
const config = {
  devIndicators: false,
  ...(cloudflarePages ? { output: "export", images: { unoptimized: true } } : {}),
};

export default config;
