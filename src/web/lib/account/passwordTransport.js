import { API_BASE, extractError } from "@/lib/api/config";

function decodePublicKey(pem) {
  const encoded = pem
    .replace("-----BEGIN PUBLIC KEY-----", "")
    .replace("-----END PUBLIC KEY-----", "")
    .replace(/\s/g, "");
  const binary = globalThis.atob(encoded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeCiphertext(ciphertext) {
  const bytes = new Uint8Array(ciphertext);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

export async function securePasswordPayload(payload, fields) {
  const res = await fetch(`${API_BASE}/authn/public-key/`, {
    credentials: "include",
  });
  if (!res.ok) throw new Error(await extractError(res));
  const config = await res.json();
  if (!config.password_encryption_required) return payload;

  try {
    const key = await globalThis.crypto.subtle.importKey(
      "spki",
      decodePublicKey(config.public_key),
      { name: "RSA-OAEP", hash: "SHA-256" },
      false,
      ["encrypt"],
    );
    const secured = { ...payload, key_id: config.key_id };
    for (const field of fields) {
      const ciphertext = await globalThis.crypto.subtle.encrypt(
        { name: "RSA-OAEP" },
        key,
        new TextEncoder().encode(String(secured[field])),
      );
      secured[field] = encodeCiphertext(ciphertext);
    }
    return secured;
  } catch {
    throw new Error("Unable to secure password for transmission.");
  }
}
