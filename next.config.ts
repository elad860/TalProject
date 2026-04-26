import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Hides the floating Next.js route/dev indicator in development.
   * Production (`next build` / `next start`) is unchanged.
   */
  devIndicators: false,

  /**
   * Turbopack: suppress issues from surfacing in the CLI and the dev “issue” badge / overlay.
   * Uses a broad rule for stakeholder UI reviews; remove or narrow `ignoreIssue` when debugging bundler output.
   */
  turbopack: {
    ignoreIssue: [{ path: /.+/ }],
  },

  experimental: {
    /** Hides the Instant Navigation toggle from the dev tools menu (Next 16). */
    instantNavigationDevToolsToggle: false,
  },
};

export default nextConfig;
