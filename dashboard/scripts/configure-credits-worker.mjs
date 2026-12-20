// Prepare or apply the three server-only connector settings. Never print values.
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const [url, publishable, mode = "--preview"] = process.argv.slice(2);
if (
  !url ||
  !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) ||
  !publishable?.startsWith("sb_publishable_") ||
  !["--preview", "--apply"].includes(mode)
)
  throw new Error(
    "Provide the project URL, publishable key and --preview or --apply",
  );
const keyFile = new URL(
  "../../.private/family-credits-service-key",
  import.meta.url,
);
if (!(await stat(keyFile)).size)
  throw new Error("The ignored server-key file is empty");
if (mode === "--preview") {
  console.log(
    "Ready to set SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY on home-dashboard. No values printed or uploaded.",
  );
} else {
  const secret = (await readFile(keyFile, "utf8")).trim();
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(secret))
    throw new Error("The server-key file must contain only the secret key");
  const cli = fileURLToPath(
    new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url),
  );
  const cwd = fileURLToPath(new URL("../", import.meta.url));
  const child = spawnSync(
    process.execPath,
    [cli, "secret", "bulk", "--name", "home-dashboard"],
    {
      cwd,
      input: JSON.stringify({
        SUPABASE_URL: url,
        SUPABASE_PUBLISHABLE_KEY: publishable,
        SUPABASE_SECRET_KEY: secret,
      }),
      encoding: "utf8",
    },
  );
  if (child.status !== 0) {
    const redacted=(String(child.stdout||'')+'\n'+String(child.stderr||''))
      .split(secret).join('[redacted server key]')
      .split(publishable).join('[publishable key]')
      .replace(/sb_secret_[A-Za-z0-9_-]+/g,'[redacted server key]');
    console.error(redacted.slice(-5000));
    throw new Error('Server-setting upload failed; the CLI diagnostics above were redacted.');
  }
  console.log(
    "The three server connection settings were uploaded. Values were not printed.",
  );
}
