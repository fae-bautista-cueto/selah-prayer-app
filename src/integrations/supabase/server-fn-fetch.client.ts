// Server function Bearer auth headers are attached via `attachSupabaseAuth`
// global functionMiddleware in `src/start.ts`, avoiding unsafe `window.fetch`
// mutation in environments where `window.fetch` is a getter-only property.
export {};
