/**
 * Stage 1.5 — File Fingerprint (SHA-256)
 * Computes a deterministic hash of the raw PDF bytes using the Web Crypto API.
 */
export async function computeFileHash(buffer: ArrayBuffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hashHex;
}
