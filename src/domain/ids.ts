let last = 0;

/**
 * UUID v7: a millisecond timestamp then random bits, so ids sort by creation time. Clients make the
 * id before the first save, which makes a retried create idempotent. Uses Web Crypto, available in
 * browsers and Node.
 */
export function newId(): string {
  // Strictly increasing, so ids made in the same millisecond still sort in creation order.
  last = Math.max(Date.now(), last + 1);
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ms = BigInt(last);
  for (let i = 5; i >= 0; i--, ms >>= 8n) b[i] = Number(ms & 0xffn);
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
