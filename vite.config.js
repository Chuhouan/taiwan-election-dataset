import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { defineConfig } from "vite";
export default defineConfig({
  define: { __ATLAS_MAINLAND__: "false" },
  plugins: [{
    name: "local-election-data",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = decodeURIComponent((req.url || "").split("?")[0]);
        if (["/", "/explore", "/explore/", "/about", "/about/"].includes(path)) {
          try {
            let html = await readFile(resolve("index.html"), "utf8");
            html = html.replace("<head>", '<head><base href="/" />');
            try {
              const built = await readFile(resolve("dist/index.html"), "utf8");
              const cover = built.match(/<section hidden id="result-cover"[\s\S]*?id="cover-rounds"[\s\S]*?<\/script>\s*<\/section>/);
              if (path === "/" && cover) html = html.replace("<!-- RESULT_COVER -->", cover[0]);
              const snapshot = built.match(/<section id="home-summary"[^>]*>([\s\S]*?)<\/section>/);
              if (snapshot) html = html.replace("<!-- HOME_SNAPSHOT -->", snapshot[1]);
            } catch {}
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.end(await server.transformIndexHtml(req.url, html));
          } catch (error) { next(error); }
          return;
        }
        if (!path.endsWith(".json")) return next();
        const base = resolve("dist"), file = resolve(base, "." + path);
        if (!file.startsWith(base + sep)) return next();
        try {
          const bytes = await readFile(file);
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(bytes);
        } catch { next(); }
      });
    },
  }],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: "hidden",
    target: "es2022",
    rollupOptions: {
      // Both the async results route and the analysis workspace use this layout.
      // Keep it independent of the entry module that awaits the results route.
      output: { manualChunks: {
        "vendor-d3": ["d3", "topojson-client"],
        "chamber-layout": ["./src/data/chambers.js"],
      } },
    },
  },
  test: { include: ["tests/unit/**/*.test.js"], environment: "node" },
});
