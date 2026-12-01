import { SignJWT, jwtVerify } from "jose";
function key() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32)
    throw new Error(
      "Set AUTH_SECRET to at least 32 random bytes in the environment.",
    );
  return new TextEncoder().encode(secret);
}
export async function signSession(id: string, version: number) {
  return new SignJWT({ version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(id)
    .setIssuedAt()
    .setExpirationTime("8h")
    .setIssuer("dar-e-arqam")
    .setAudience("school-admin")
    .sign(key());
}
export async function verifySession(token: string) {
  const { payload } = await jwtVerify(token, key(), {
    algorithms: ["HS256"],
    issuer: "dar-e-arqam",
    audience: "school-admin",
  });
  if (
    !payload.sub ||
    !/^[a-f\d]{24}$/i.test(payload.sub) ||
    !Number.isSafeInteger(payload.version)
  )
    throw new Error("Invalid session");
  return { id: payload.sub, version: payload.version as number };
}
