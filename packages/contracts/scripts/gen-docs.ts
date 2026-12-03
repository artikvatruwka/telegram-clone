import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildOpenApiDocument, renderSocketDocs } from "../src/docs";

const docsDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs");
mkdirSync(docsDir, { recursive: true });
writeFileSync(
  resolve(docsDir, "openapi.json"),
  `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`,
);
writeFileSync(resolve(docsDir, "socket-events.md"), renderSocketDocs());
console.log("wrote docs/openapi.json and docs/socket-events.md");
