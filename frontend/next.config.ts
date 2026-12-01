import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* ── Rewrites: proxy API calls to Django in development ──── */
  async rewrites() {
    return [
      {
        source:      "/api/:path*",
        // This rewrite runs inside the Next container, so it must use the
        // Compose service DNS name rather than the browser-facing localhost URL.
        destination: `${process.env.BACKEND_INTERNAL_URL ?? "http://backend:8000/api/v1"}/:path*`,
      },
    ];
  },

  /* ── General ─────────────────────────────────────────────── */
  reactStrictMode: true,

  /* ── Image optimization domains (if needed later) ─────── */
  images: {
    remotePatterns: [],
  },

  /* ── Disable powered-by header ───────────────────────────── */
  poweredByHeader: false,

  /* ── Output: standalone for Docker deployments ──────────── */
  // output: "standalone",
};

export default nextConfig;



// import type { NextConfig } from "next";

// const nextConfig: NextConfig = {
//   /* config options here */
// };

// export default nextConfig;
