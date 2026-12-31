// WEALTH_DEV_HOST: this machine's address when the app is opened by IP in development (lets hot reload through). Unset on Vercel.
const devHost = process.env.WEALTH_DEV_HOST;

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // A public page may be shown inside the blog, and nowhere else. It is the same for everyone, so Vercel keeps a ready copy: new every 2 minutes, made in the background.
  async headers() {
    return [
      { source: "/open/:path*", headers: [{ key: "Vercel-CDN-Cache-Control", value: "max-age=120, stale-while-revalidate=86400" }, { key: "Content-Security-Policy", value: "frame-ancestors 'self' https://rupeekanakku-in.blogspot.com" }] },
      // The blog's script: kept 5 minutes in the visitor's browser, then renewed in the background.
      { source: "/blog-theme/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }] },
    ];
  },
  async redirects() {
    return [
      { source: "/movies", destination: "/relax", permanent: false },
      { source: "/party-watch", destination: "/relax-party", permanent: false },
    ];
  },
  ...(devHost ? { allowedDevOrigins: [devHost] } : {}),
};

export default nextConfig;
