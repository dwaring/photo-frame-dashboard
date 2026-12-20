import { readFile, readdir } from "node:fs/promises";
const key = (
  await readFile(
    new URL("../../.private/family-credits-service-key", import.meta.url),
    "utf8",
  )
).trim();
if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(key))
  throw new Error("The ignored server-key file is not configured");
let count = 0;
async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = new URL(entry.name + (entry.isDirectory() ? "/" : ""), dir);
    if (entry.isDirectory()) await scan(file);
    else {
      const data = await readFile(file);
      if (data.includes(Buffer.from(key)))
        throw new Error(
          "A server credential was found in built browser assets. Do not deploy.",
        );
      count++;
    }
  }
}
await scan(new URL("../dist/", import.meta.url));
console.log(`Checked ${count} built browser files: the server key is absent.`);
