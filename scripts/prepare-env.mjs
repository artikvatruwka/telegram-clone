import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, randomBytes } from "node:crypto";

const envUrl = new URL("../.env", import.meta.url);
const exampleUrl = new URL("../.env.example", import.meta.url);

if (!existsSync(envUrl)) {
  copyFileSync(exampleUrl, envUrl);
  console.log("created .env from .env.example");
}

let text = readFileSync(envUrl, "utf8");

function valueOf(name) {
  const match = new RegExp(`^${name}=(.*)$`, "m").exec(text);
  return match?.[1]?.trim() ?? "";
}

function setValue(name, value) {
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, "m");
  if (pattern.test(text)) {
    text = text.replace(pattern, line);
  } else {
    if (!text.endsWith("\n")) text += "\n";
    text += `${line}\n`;
  }
}

let changed = false;

if (!valueOf("AUTH_SECRET")) {
  setValue("AUTH_SECRET", randomBytes(32).toString("base64"));
  changed = true;
}

if (!valueOf("JWT_PRIVATE_KEY") || !valueOf("JWT_PUBLIC_KEYS")) {
  const kid = valueOf("JWT_KID") || "k1";
  const pair = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  setValue("JWT_KID", kid);
  setValue("JWT_PRIVATE_KEY", pair.privateKey.trim().replaceAll("\n", "\\n"));
  setValue("JWT_PUBLIC_KEYS", JSON.stringify({ [kid]: pair.publicKey }));
  changed = true;
}

if (changed) {
  writeFileSync(envUrl, text, { mode: 0o600 });
  console.log("filled AUTH_SECRET and the RS256 key pair in .env");
} else {
  console.log(".env already has AUTH_SECRET and the RS256 key pair");
}

// The file holds a session secret and a private key; keep it owner-only even if it
// already existed with looser permissions.
chmodSync(envUrl, 0o600);
