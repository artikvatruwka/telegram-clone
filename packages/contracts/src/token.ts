import { decodeProtectedHeader, importPKCS8, importSPKI, jwtVerify, SignJWT } from "jose";
import type { CryptoKey } from "jose";
import { z } from "zod";
import { AppError } from "./error";

export const SOCKET_TOKEN_TTL_SECONDS = 15 * 60;
export const SOCKET_TOKEN_AUDIENCE = "messaging";
export const SOCKET_TOKEN_ISSUER = "web";
const ALG = "RS256";

const userId = z.uuid();
const keyCache = new Map<string, Promise<CryptoKey>>();

function cached(pem: string, load: () => Promise<CryptoKey>) {
  let key = keyCache.get(pem);
  if (!key) {
    key = load();
    keyCache.set(pem, key);
  }
  return key;
}

function pemFromEnv(value: string): string {
  return value.replaceAll("\\n", "\n");
}

export async function signSocketToken(input: {
  userId: string;
  privateKeyPem: string;
  kid: string;
  now?: number;
}): Promise<{ token: string; expiresAt: string }> {
  const issuedAt = Math.floor((input.now ?? Date.now()) / 1000);
  const expiresAt = issuedAt + SOCKET_TOKEN_TTL_SECONDS;
  const pem = pemFromEnv(input.privateKeyPem);
  const key = await cached(pem, () => importPKCS8(pem, ALG));
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: ALG, kid: input.kid })
    .setSubject(input.userId)
    .setIssuer(SOCKET_TOKEN_ISSUER)
    .setAudience(SOCKET_TOKEN_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
    .sign(key);
  return { token, expiresAt: new Date(expiresAt * 1000).toISOString() };
}

export async function verifySocketToken(
  token: string,
  publicKeysPem: Record<string, string>,
  now: number = Date.now(),
): Promise<{ userId: string; expiresAt: number }> {
  try {
    const { kid } = decodeProtectedHeader(token);
    const pem = kid === undefined ? undefined : publicKeysPem[kid];
    if (pem === undefined || pem === "") throw new Error("unknown kid");
    const normalized = pemFromEnv(pem);
    const key = await cached(normalized, () => importSPKI(normalized, ALG));
    const { payload } = await jwtVerify(token, key, {
      algorithms: [ALG],
      audience: SOCKET_TOKEN_AUDIENCE,
      issuer: SOCKET_TOKEN_ISSUER,
      currentDate: new Date(now),
      requiredClaims: ["exp", "sub"],
    });
    return { userId: userId.parse(payload.sub), expiresAt: Number(payload.exp) * 1000 };
  } catch {
    throw new AppError("UNAUTHENTICATED");
  }
}
