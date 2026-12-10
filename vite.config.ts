import { existsSync, readFileSync } from 'node:fs';
import vinext from "vinext";
import { defineConfig } from "vite";
import { readExecutionProfile } from "./scripts/execution-profile.mjs";
import { configureToolEnvironment } from "./scripts/tool-environment.mjs";
import { sites } from "./scripts/vite/sites-vite-plugin";

// macOS Seatbelt blocks FSEvents, so Codex previews need polling for HMR.
const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const managedLinux = readExecutionProfile() === "managed-linux";

export default defineConfig(async ({ command }) => {
  configureToolEnvironment(process.cwd());

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import("@cloudflare/vite-plugin");

  // Initial account data is available to the server build only.
  const ownerFile = new URL('./.sites-runtime/shop-owner.json', import.meta.url);
  const ownerProfile = process.env.KTP_ADMIN_PROFILE || (existsSync(ownerFile) ? readFileSync(ownerFile, 'utf8') : '');
  return {
    environments: { rsc: { define: { __SHOP_OWNER_PROFILE__: JSON.stringify(ownerProfile) } } },
    server: {
      host: managedLinux ? "0.0.0.0" : "127.0.0.1",
      ...(managedLinux ? { allowedHosts: ["terminal.local"] } : {}),
      strictPort: true,
      fs: {
        deny: [
          ".env",
          ".env.*",
          "*.{crt,pem}",
          "**/.git/**",
          "**/.sites-runtime/**",
        ],
      },
      watch: {
        ignored: ["**/.sites-runtime/**"],
        ...(isCodexSeatbeltSandbox
          ? { useFsEvents: false, usePolling: true }
          : {}),
      },
    },
    plugins: [
      vinext(),
      sites({ portable: !managedLinux }),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        inspectorPort: false,
        config: {
          main: "./worker/index.ts",
          d1_databases: [{binding: "DB", database_name: "khothucpham", database_id: "00000000-0000-4000-8000-000000000002"}],
          ...(command === "serve" ? {vars: {KHO_THUC_PHAM_PREVIEW: "1"}} : {}),
          compatibility_flags: ["nodejs_compat"],
        },
      }),
    ],
  };
});
