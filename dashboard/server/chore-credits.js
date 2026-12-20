import { readFile } from "node:fs/promises";
import { localTodoistMiddleware, todoistCredentials } from "./todoist.js";
import { choreCredits } from "../worker/chore-credits.js";
const keyFile = new URL(
  "../../.private/family-credits-service-key",
  import.meta.url,
);
export function localChoreCredits() {
  function configure(server) {
    const env = server.config.env;
    server.middlewares.use(
      localTodoistMiddleware(
        async () => ({
          ...(await todoistCredentials()),
          SUPABASE_URL: env.VITE_SUPABASE_URL,
          SUPABASE_PUBLISHABLE_KEY: env.VITE_SUPABASE_PUBLISHABLE_KEY,
          SUPABASE_SECRET_KEY: (await readFile(keyFile, "utf8")).trim(),
        }),
        choreCredits,
        {
          paths: ["/api/family-credits/chores"],
          authorization: true,
          maxBytes: 65536,
          unavailable:
            "The Chores credit connector needs its ignored server-key file and Todoist configuration.",
        },
      ),
    );
  }
  return {
    name: "family-credits-chores",
    configureServer: configure,
    configurePreviewServer: configure,
  };
}
