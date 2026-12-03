#!/usr/bin/env node
// Generates the ADMIN_PASSCODE_HASH value for a passcode.
// Usage: npm run hash-passcode -- "your-long-passcode"
// Format: pbkdf2-sha256$<iterations>$<salt base64url>$<hash base64url>
// (100k iterations is the maximum PBKDF2 iteration count the Workers runtime allows.)
import { webcrypto } from "node:crypto";

const passcode = process.argv[2];
if (!passcode || passcode.length < 8) {
  console.error('Usage: npm run hash-passcode -- "a-passcode-of-at-least-8-characters"');
  process.exit(1);
}

const ITERATIONS = 100_000;
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(passcode), "PBKDF2", false, ["deriveBits"]);
const bits = await webcrypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);

const b64url = (buf) => Buffer.from(buf).toString("base64url");
console.log(["pbkdf2-sha256", ITERATIONS, b64url(salt), b64url(bits)].join("$"));
