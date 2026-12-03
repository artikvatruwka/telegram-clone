import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

function oneLine(pem: string) {
  return pem.trim().replaceAll("\n", "\\n");
}
const kid = process.argv[2] ?? "k1";

console.log(`JWT_KID=${kid}`);
console.log(`JWT_PRIVATE_KEY="${oneLine(privateKey)}"`);
console.log(`JWT_PUBLIC_KEYS='${JSON.stringify({ [kid]: publicKey.trim() })}'`);
