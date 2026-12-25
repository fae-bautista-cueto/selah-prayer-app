import { describe, expect, it } from "bun:test";
import { isSitemapRouteIncluded, sitemapXML } from "../lib/sitemap";

describe("public sitemap", () => {
  it("excludes pages beneath a private layout even if individually included", () => {
    const parentRoute = { options: { staticData: { sitemap: "exclude-subtree" } } };
    expect(isSitemapRouteIncluded({ options: { staticData: { sitemap: true } }, parentRoute })).toBe(false);
    expect(isSitemapRouteIncluded({ options: { staticData: { sitemap: true } } })).toBe(true);
  });

  it("uses the published origin without invented modification dates", () => {
    const xml = sitemapXML("https://selah-prayer-app.lovable.app", [{ path: "/truth" }]);
    expect(xml).toContain("<loc>https://selah-prayer-app.lovable.app/truth</loc>");
    expect(xml).not.toContain("<lastmod>");
    expect(() => sitemapXML("https://selah-prayer-app.lovable.app", [{ path: "//other.example/private" }])).toThrow();
  });
});