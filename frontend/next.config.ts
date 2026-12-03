import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Built to static files in out/ and served by FastAPI.
  output: "export",
  // Emit login/index.html rather than login.html so FastAPI's StaticFiles(html=True) serves /login/.
  trailingSlash: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
