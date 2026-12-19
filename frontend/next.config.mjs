/** Xeon Net website. /api/* is served by the Cloudflare API Worker on the same domain (route xeonnet.site/api/*). */

const nextConfig = {
  poweredByHeader: false,
  async redirects() {
    return [
      { source: "/admin", destination: "/staff", permanent: false },
      { source: "/contact_page", destination: "/contact", permanent: true },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }, {
      // Software installers (e.g. the Microsoft Store package URL). A versioned file never changes, so cache it for a year.
      source: "/downloads/:path*.exe",
      headers: [
        { key: "Content-Type", value: "application/octet-stream" },
        { key: "Content-Disposition", value: "attachment" },
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
      ],
    }];
  },
};

// Local `next dev`: forward /api to the API Worker running with `wrangler dev` (port 8787).
if (process.env.NODE_ENV === "development") {
  nextConfig.rewrites = async () => [{ source: "/api/:path*", destination: `${process.env.API_URL || "http://127.0.0.1:8787"}/api/:path*` }];
}

export default nextConfig;
