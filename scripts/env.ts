import { config } from "dotenv";

// Match Next's local-over-base priority, without overriding shell variables.
config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });
