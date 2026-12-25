// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const NITRO_EXTERNAL_PACKAGES = [
  /^firebase(\/|$)/,
  /^@firebase\//,
  /^@google\/genai(\/|$)/,
  /^ai(\/|$)/,
  /^@ai-sdk\//,
  /^@supabase\//,
  /^@lovable\.dev\//,
  /^@vis\.gl\//,
  /^@googlemaps\//,
  /^@radix-ui\//,
  /^lucide-react(\/|$)/,
  /^recharts(\/|$)/,
  /^d3-/,
  /^topojson-client(\/|$)/,
  /^world-atlas(\/|$)/,
  /^date-fns(\/|$)/,
  /^zod(\/|$)/,
  /^re2js(\/|$)/,
  /^sonner(\/|$)/,
  /^vaul(\/|$)/,
  /^cmdk(\/|$)/,
  /^react(\/|$)/,
  /^react-dom(\/|$)/,
];

function appendNitroExternals(
  existing: unknown,
): (id: string, importer?: string, isResolved?: boolean) => boolean {
  return (id, importer, isResolved) => {
    if (NITRO_EXTERNAL_PACKAGES.some((re) => re.test(id))) {
      return true;
    }
    if (typeof existing === "function") {
      return Boolean(existing(id, importer, isResolved));
    }
    if (Array.isArray(existing)) {
      return existing.some((entry) =>
        entry instanceof RegExp ? entry.test(id) : entry === id,
      );
    }
    if (existing instanceof RegExp) {
      return existing.test(id);
    }
    if (typeof existing === "string") {
      return existing === id;
    }
    return false;
  };
}

// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
// @cloudflare/vite-plugin builds from this — wrangler.jsonc main alone is insufficient.
export default defineConfig({
  tanstackStart: {
    server: { entry: "server" },
  },
  nitro: {
    preset: "node-server",
  },
  vite: {
    build: {
      sourcemap: false,
      reportCompressedSize: false,
    },
    optimizeDeps: {
      entries: ["src/routes/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}"],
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
      configEnvironment(name, config) {
        const build = config.build as
          | {
              sourcemap?: boolean | "inline" | "hidden";
              minify?: boolean | "terser" | "esbuild";
              reportCompressedSize?: boolean;
              rolldownOptions?: Record<string, unknown>;
              rollupOptions?: {
                cache?: boolean;
                external?: unknown;
                maxParallelFileOps?: number;
                onwarn?: (
                  warning: { code?: string; message?: string },
                  warn: (warning: { code?: string; message?: string }) => void,
                ) => void;
                [key: string]: unknown;
              };
            }
          | undefined;
        if (!build) return;

        build.sourcemap = false;
        build.reportCompressedSize = false;
        if (name === "nitro") {
          build.minify = false;
        }

        if (build.rolldownOptions) {
          const { platform: _platform, ...compatibleRolldownOptions } = build.rolldownOptions;
          build.rollupOptions = { ...compatibleRolldownOptions, ...build.rollupOptions };
        }

        const existingOnWarn = build.rollupOptions?.onwarn;
        const existingExternal = build.rollupOptions?.external;
        build.rollupOptions = {
          maxParallelFileOps: 8,
          cache: false,
          ...build.rollupOptions,
          ...(name === "nitro" ? { external: appendNitroExternals(existingExternal) } : {}),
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
