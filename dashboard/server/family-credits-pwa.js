import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
// Cache only built static assets. Never cache API responses, family records or credentials.
export function familyCreditsPwa() {
  return {
    name: "family-credits-pwa",
    async writeBundle(options, bundle) {
      const paths = Object.keys(bundle)
        .filter(
          (p) => p.startsWith("assets/") || p === "family-credits/index.html",
        )
        .map((p) => "/" + p)
        .concat([
          "/family-credits/compat.js",
          "/family-credits/icon.svg",
          "/family-credits/manifest.webmanifest",
        ]);
      const cache =
        "family-credits-" +
        Object.keys(bundle)
          .filter((p) => p.endsWith(".js"))
          .join("-");
      const code = `const CACHE=${JSON.stringify(cache)},ASSETS=${JSON.stringify(paths)};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('family-credits-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;if(e.request.mode==='navigate'&&u.pathname.startsWith('/family-credits/')){e.respondWith(fetch(e.request).catch(()=>caches.match('/family-credits/index.html')));return;}if(ASSETS.includes(u.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`;
      await writeFile(
        resolve(options.dir || "dist", "family-credits/sw.js"),
        code,
      );
    },
  };
}
