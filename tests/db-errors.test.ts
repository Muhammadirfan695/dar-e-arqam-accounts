import assert from "node:assert/strict";
import { test } from "node:test";
import { databaseErrorHint } from "../lib/db-errors";

test("database errors give useful hints without exposing connection credentials", () => {
  const secret = "mongodb+srv://user:secret@example.test/school";
  for (const error of [
    new Error(secret),
    { code: 18, message: secret },
    { message: `querySrv ECONNREFUSED ${secret}` },
    null,
  ]) {
    const hint = databaseErrorHint(error);
    assert.ok(!hint.includes(secret));
    assert.ok(!hint.includes("user:secret"));
  }
  assert.match(
    databaseErrorHint({ message: "querySrv ECONNREFUSED" }),
    /MONGODB_DNS_SERVERS/,
  );
  assert.match(databaseErrorHint({ code: 18 }), /authentication failed/);
  assert.match(databaseErrorHint({ code: 11000 }), /unique index/);
});
