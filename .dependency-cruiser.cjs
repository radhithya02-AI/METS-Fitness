/** Module boundaries from the Phase 1 design: every dependency points inward to domain/. */
const layer = (name) => `^src/${name}/`;
const TESTS = ["\\.test\\.ts$", "^src/test/"];

module.exports = {
  forbidden: [
    { name: "domain-is-pure", severity: "error",
      comment: "domain/ imports nothing from the app and no I/O, React or ORM packages.",
      from: { path: layer("domain"), pathNot: TESTS },
      to: { pathNot: [layer("domain"), "node_modules/zod/"] } },
    { name: "data-only-domain", severity: "error",
      from: { path: layer("data"), pathNot: TESTS },
      to: { path: [layer("ai"), layer("server"), layer("ui"), layer("app")] } },
    { name: "ai-only-domain", severity: "error",
      comment: "ai/ never writes to the DB and never renders UI.",
      from: { path: layer("ai"), pathNot: TESTS },
      to: { path: [layer("data"), layer("server"), layer("ui"), layer("app"), "node_modules/drizzle-orm/", "node_modules/postgres/"] } },
    { name: "server-no-ui", severity: "error",
      from: { path: layer("server"), pathNot: TESTS },
      to: { path: [layer("ui"), layer("app")] } },
    { name: "ui-no-backend", severity: "error",
      comment: "UI reaches data and models only through the HTTP API.",
      from: { path: [layer("ui")], pathNot: TESTS },
      to: { path: [layer("data"), layer("ai"), layer("server"), "node_modules/drizzle-orm/", "node_modules/postgres/"] } },
    { name: "app-pages-no-backend", severity: "error",
      comment: "Only API route files under app/api may import server/.",
      from: { path: layer("app"), pathNot: "^src/app/api/" },
      to: { path: [layer("data"), layer("ai"), layer("server")] } },
    { name: "app-api-only-server", severity: "error",
      from: { path: "^src/app/api/" },
      to: { path: [layer("data"), layer("ai"), layer("ui")] } },
    { name: "no-test-code-in-app", severity: "error",
      comment: "Test helpers and test-only packages never ship.",
      from: { pathNot: TESTS },
      to: { path: ["^src/test/", "node_modules/vitest/", "node_modules/@electric-sql/pglite/"] } },
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default"] },
  },
};
