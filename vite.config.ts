// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
// @cloudflare/vite-plugin builds from this — wrangler.jsonc main alone is insufficient.
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: {
    optimizeDeps: {
      holdUntilCrawlEnd: true,
      entries: [
        "src/routes/**/*.{ts,tsx}",
        "src/components/**/*.{ts,tsx}",
        "src/hooks/**/*.{ts,tsx}",
        "src/integrations/firebase/client.ts",
        "src/integrations/supabase/client.ts",
      ],
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "lucide-react",
        "@supabase/supabase-js",
        "@lovable.dev/cloud-auth-js",
        "@tanstack/react-query",
        "firebase/app",
        "firebase/auth",
        "firebase/firestore",
        "sonner",
        "date-fns",
        "clsx",
        "tailwind-merge",
        "class-variance-authority",
        "@radix-ui/react-avatar",
        "@radix-ui/react-dialog",
        "@radix-ui/react-label",
        "@radix-ui/react-separator",
        "@radix-ui/react-slot",
        "@radix-ui/react-switch",
        "@radix-ui/react-toggle",
        "@radix-ui/react-tooltip",
        "d3-geo",
        "topojson-client",
        "@vis.gl/react-google-maps",
        "@googlemaps/markerclusterer",
        "zod",
      ],
    },
  },
  plugins: [
    {
      name: "compat-rolldown-to-rollup-options",
      apply: "build",
      enforce: "post",
      configEnvironment(_name, config) {
        const build = config.build as
          | {
              rolldownOptions?: Record<string, unknown>;
              rollupOptions?: {
                onwarn?: (
                  warning: { code?: string; message?: string },
                  warn: (warning: { code?: string; message?: string }) => void,
                ) => void;
                [key: string]: unknown;
              };
            }
          | undefined;
        if (!build) return;

        if (build.rolldownOptions) {
          const { platform: _platform, ...compatibleRolldownOptions } = build.rolldownOptions;
          build.rollupOptions = { ...compatibleRolldownOptions, ...build.rollupOptions };
        }

        const existingOnWarn = build.rollupOptions?.onwarn;
        build.rollupOptions = {
          ...build.rollupOptions,
          onwarn(warning, defaultHandler) {
            if (
              warning.code === "MODULE_LEVEL_DIRECTIVE" &&
              typeof warning.message === "string" &&
              warning.message.includes('"use client"')
            ) {
              return;
            }
            if (existingOnWarn) {
              existingOnWarn(warning, defaultHandler);
              return;
            }
            defaultHandler(warning);
          },
        };
      },
    },
  ],
});
