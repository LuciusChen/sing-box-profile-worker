import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import worker from "../src/index.js";
import { subscription } from "./fixture-subscription.js";

const directory = process.argv[2];
if (!directory) throw new Error("Usage: node scripts/generate-profiles.mjs OUTPUT_DIRECTORY");

const baseEnv = {
  ACCESS_TOKEN: "fixture",
  UPSTREAM_URL: "https://subscription.example/config.json",
};
const profiles = [
  ["ios", "config.json", {}],
  ["ios-optional", "config.json", { LOCAL_DNS_SUFFIXES: "lab.example", CN_CDN_SUFFIXES: "cdn.example" }],
  ["linux", "linux.json", {}],
];

// Exercise the same HTTP handler as deployed Workers, using only a synthetic subscription.
globalThis.fetch = async (url) => {
  if (url !== baseEnv.UPSTREAM_URL) throw new Error("Unexpected request in fixture");
  return Response.json(subscription);
};
await mkdir(directory, { recursive: true });
for (const [name, path, options] of profiles) {
  const request = new Request(`https://worker.example/fixture/${path}`);
  const response = await worker.fetch(request, { ...baseEnv, ...options });
  if (!response.ok) throw new Error(`Could not generate ${name}: HTTP ${response.status}`);
  await writeFile(join(directory, `${name}.json`), await response.text());
}
