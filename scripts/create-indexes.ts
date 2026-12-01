import "./env";
import { connectDB, disconnectDB } from "../lib/db";
import { databaseErrorHint } from "../lib/db-errors";
import * as models from "../models";

async function main() {
  await connectDB();
  for (const [name, model] of Object.entries(models)) {
    // Deliberately never syncIndexes(): do not silently drop existing indexes.
    await model.createIndexes();
    console.info(`Indexes ensured: ${name}`);
  }
}

main()
  .catch((error) => {
    console.error(`Index creation failed: ${databaseErrorHint(error)}`);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
