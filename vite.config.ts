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
      entries: ["src/routes/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
      include: [
        "lucide-react",
        "@supabase/supabase-js",
        "@lovable.dev/cloud-auth-js",
        "@tanstack/react-query",
        "sonner",
        "date-fns",
        "clsx",
        "tailwind-merge",
        "class-variance-authority",
        "@radix-ui/react-avatar",
        "@radix-ui/react-dialog",
        "@radix-ui/react-slot",
        "@radix-ui/react-switch",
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
          | { rolldownOptions?: Record<string, unknown>; rollupOptions?: Record<string, unknown> }
          | undefined;
        if (build?.rolldownOptions) {
          build.rollupOptions = { ...build.rolldownOptions, ...build.rollupOptions };
        }
      },
    },
  ],
});
