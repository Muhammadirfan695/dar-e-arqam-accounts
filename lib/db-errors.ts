/** Actionable CLI diagnostics without printing driver messages, URIs or credentials. */
export function databaseErrorHint(error: unknown): string {
  const details = error as {
    code?: unknown;
    name?: unknown;
    message?: unknown;
  } | null;
  const message = typeof details?.message === "string" ? details.message : "";
  if (/querySrv|queryTxt/i.test(message)) {
    return "Atlas DNS lookup failed. Check the cluster hostname and DNS resolver. If your network permits public DNS, set MONGODB_DNS_SERVERS=1.1.1.1,8.8.8.8 in .env.";
  }
  if (details?.code === 18 || /authentication failed|bad auth/i.test(message)) {
    return "MongoDB authentication failed. Check the Atlas database user's password and URL-encode special characters in the URI.";
  }
  if (details?.code === 11000)
    return "A unique index conflicts with existing data. Check duplicate emails, names, or record numbers.";
  if (details?.code === 13)
    return "MongoDB permission denied. The database user needs access to the configured school database.";
  if (/MONGODB_URI is required/.test(message))
    return "MONGODB_URI is missing. Set it in the project's .env file.";
  if (
    details?.name === "MongoParseError" ||
    details?.name === "MongoInvalidArgumentError"
  )
    return "Invalid MongoDB connection configuration. Check the URI format and connection options.";
  if (
    details?.name === "MongooseServerSelectionError" ||
    details?.name === "MongoServerSelectionError"
  ) {
    return "MongoDB servers could not be reached. Check Atlas network access for your current IP, cluster availability, and firewall settings.";
  }
  return "Database operation failed. Check MongoDB availability, connection configuration, permissions, and existing indexes.";
}
