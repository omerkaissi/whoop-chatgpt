const encoder = new TextEncoder();

export async function matches(actual: string, expected: string) {
  const hash = (text: string) =>
    crypto.subtle.digest('SHA-256', encoder.encode(text));
  const [a, b] = await Promise.all([hash(actual), hash(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

export function randomState() {
  // Six bytes encode to exactly eight unpadded base64url characters.
  return encode(crypto.getRandomValues(new Uint8Array(6)))
    .replaceAll('+', '-')
    .replaceAll('/', '_');
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}

function decode(value: string) {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

export function importKey(secret: string) {
  const bytes = decode(secret);
  if (bytes.length !== 32) throw new Error('Invalid encryption key');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
}

export interface Sealed {
  iv: string;
  ciphertext: string;
}

export async function seal(key: CryptoKey, value: string): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(value),
  );
  return { iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
}

export async function open(key: CryptoKey, value: Sealed) {
  const result = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(value.iv) },
    key,
    decode(value.ciphertext),
  );
  return new TextDecoder().decode(result);
}
