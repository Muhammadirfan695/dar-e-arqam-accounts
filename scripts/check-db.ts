import "./env";
import { connectDB, disconnectDB } from "../lib/db";
import { databaseErrorHint } from "../lib/db-errors";

async function main() {
  const connection = await connectDB();
  await connection.connection.db!.command({ ping: 1 });
  console.info("MongoDB connection and ping successful.");
  if (!process.env.SEED_ADMIN_PASSWORD) {
    console.info(
      "SEED_ADMIN_PASSWORD is blank. Set it in .env before creating the first admin (12+ characters, maximum 72 UTF-8 bytes).",
    );
  }
}

main()
  .catch((error) => {
    console.error(`Database check failed: ${databaseErrorHint(error)}`);
    process.exitCode = 1;
  })
  .finally(disconnectDB);
