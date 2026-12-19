/**
 * Zero-dependency Substrate SCALE binary reader & SS58 address encoder for Bittensor Subtensor.
 * Supports Compact<u8/u16/u64/u128>, I32F32, I96F32, Option<T>, Vec<u8>, Vec<Compact<u8>>,
 * and pure-TypeScript Blake2b-512 SS58 encoding (Bittensor prefix 42).
 */

const textDecoder = new TextDecoder("utf-8", { fatal: false });

export class ScaleDecodeError extends Error {
  constructor(message: string, public readonly offset: number) {
    super(`SCALE decode error at byte ${offset}: ${message}`);
    this.name = "ScaleDecodeError";
  }
}

export class ScaleReader {
  private readonly bytes: Uint8Array;
  private offset: number;

  constructor(input: Uint8Array | number[] | string) {
    if (typeof input === "string") {
      const clean = input.startsWith("0x") ? input.slice(2) : input;
      if (clean.length % 2 !== 0) {
        throw new ScaleDecodeError("Invalid hex string length", 0);
      }
      const arr = new Uint8Array(clean.length / 2);
      for (let i = 0; i < arr.length; i++) {
        arr[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      }
      this.bytes = arr;
    } else if (input instanceof Uint8Array) {
      this.bytes = input;
    } else {
      this.bytes = Uint8Array.from(input);
    }
    this.offset = 0;
  }

  get position(): number {
    return this.offset;
  }

  get length(): number {
    return this.bytes.length;
  }

  get remaining(): number {
    return this.bytes.length - this.offset;
  }

  private ensure(n: number): void {
    if (this.offset + n > this.bytes.length) {
      throw new ScaleDecodeError(
        `Unexpected EOF: needed ${n} bytes, only ${this.remaining} remaining`,
        this.offset
      );
    }
  }

  readU8(): number {
    this.ensure(1);
    return this.bytes[this.offset++];
  }

  readBool(): boolean {
    const b = this.readU8();
    if (b !== 0 && b !== 1) {
      throw new ScaleDecodeError(`Invalid bool byte: ${b}`, this.offset - 1);
    }
    return b === 1;
  }

  readBytes(length: number): Uint8Array {
    this.ensure(length);
    const slice = this.bytes.slice(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }

  readCompactBigInt(): bigint {
    this.ensure(1);
    const first = this.bytes[this.offset];
    const mode = first & 0b11;

    if (mode === 0) {
      this.offset += 1;
      return BigInt(first >>> 2);
    }
    if (mode === 1) {
      this.ensure(2);
      const val = ((this.bytes[this.offset + 1] << 8) | first) >>> 2;
      this.offset += 2;
      return BigInt(val);
    }
    if (mode === 2) {
      this.ensure(4);
      const val =
        ((this.bytes[this.offset + 3] << 24) |
          (this.bytes[this.offset + 2] << 16) |
          (this.bytes[this.offset + 1] << 8) |
          first) >>>
        2;
      this.offset += 4;
      return BigInt(val >>> 0);
    }

    // Big-integer mode: upper 6 bits + 4 = byte count
    const byteLen = (first >>> 2) + 4;
    this.offset += 1;
    this.ensure(byteLen);
    let result = 0n;
    for (let i = 0; i < byteLen; i++) {
      result |= BigInt(this.bytes[this.offset + i]) << BigInt(i * 8);
    }
    this.offset += byteLen;
    return result;
  }

  readCompactNumber(): number {
    const val = this.readCompactBigInt();
    if (val > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new ScaleDecodeError(`Compact integer ${val} exceeds MAX_SAFE_INTEGER`, this.offset);
    }
    return Number(val);
  }

  /** Reads Vec<u8> and decodes as UTF-8 string */
  readU8VecString(): string {
    const len = this.readCompactNumber();
    const slice = this.readBytes(len);
    return textDecoder.decode(slice).replace(/\u0000+$/g, "").trim();
  }

  /** Reads Vec<Compact<u8>> (used by Subtensor for subnet_name and token_symbol) */
  readCompactU8VecString(): string {
    const len = this.readCompactNumber();
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      out[i] = this.readCompactNumber() & 0xff;
    }
    return textDecoder.decode(out).replace(/\u0000+$/g, "").trim();
  }

  /** Reads signed little-endian integer of `byteLen` bytes as BigInt */
  readSignedLE(byteLen: number): bigint {
    this.ensure(byteLen);
    let val = 0n;
    for (let i = 0; i < byteLen; i++) {
      val |= BigInt(this.bytes[this.offset + i]) << BigInt(i * 8);
    }
    this.offset += byteLen;
    const signBit = 1n << BigInt(byteLen * 8 - 1);
    if (val >= signBit) {
      val -= 1n << BigInt(byteLen * 8);
    }
    return val;
  }

  /** Reads substrate_fixed::types::I32F32 (64-bit signed fixed point, 32 fractional bits) */
  readI32F32(): number {
    const raw = this.readSignedLE(8);
    return Number(raw) / 4294967296;
  }

  /** Reads substrate_fixed::types::I96F32 (128-bit signed fixed point, 32 fractional bits) */
  readI96F32(): number {
    const raw = this.readSignedLE(16);
    // Split into integer + fractional part for full precision around typical dTAO prices
    const scale = 4294967296n;
    const intPart = raw / scale;
    const fracPart = raw % scale;
    return Number(intPart) + Number(fracPart) / 4294967296;
  }

  readOption<T>(decoder: (reader: ScaleReader) => T): T | null {
    const tag = this.readU8();
    if (tag === 0) return null;
    if (tag === 1) return decoder(this);
    throw new ScaleDecodeError(`Invalid Option tag: ${tag}`, this.offset - 1);
  }
}

// ============================================================================
// Pure-TypeScript Blake2b-512 + Base58 SS58 Address Encoder (Zero Dependencies)
// ============================================================================

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

const BLAKE2B_IV = [
  0x6a09e667f3bcc908n,
  0xbb67ae8584caa73bn,
  0x3c6ef372fe94f82bn,
  0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n,
  0x9b05688c2b3e6c1fn,
  0x1f83d9abfb41bd6bn,
  0x5be0cd19137e2179n,
];

const BLAKE2B_SIGMA = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
  [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
  [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
  [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
  [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
];

const MASK64 = 0xffffffffffffffffn;

function rotr64(x: bigint, n: bigint): bigint {
  return ((x >> n) | ((x << (64n - n)) & MASK64)) & MASK64;
}

function blake2b512(input: Uint8Array): Uint8Array {
  const h = BLAKE2B_IV.slice();
  // Parameter block: digest_length=64, key_length=0, fanout=1, depth=1
  h[0] ^= 0x01010040n;

  const blockLen = 128;
  const totalLen = input.length;
  const blocks = Math.max(1, Math.ceil(totalLen / blockLen));

  const m = new Array<bigint>(16).fill(0n);
  const v = new Array<bigint>(16).fill(0n);

  for (let b = 0; b < blocks; b++) {
    const start = b * blockLen;
    const isLast = b === blocks - 1;
    const t = BigInt(isLast ? totalLen : start + blockLen);

    for (let i = 0; i < 16; i++) {
      let word = 0n;
      for (let j = 0; j < 8; j++) {
        const idx = start + i * 8 + j;
        if (idx < totalLen) {
          word |= BigInt(input[idx]) << BigInt(j * 8);
        }
      }
      m[i] = word;
    }

    for (let i = 0; i < 8; i++) {
      v[i] = h[i];
      v[i + 8] = BLAKE2B_IV[i];
    }
    v[12] ^= t & MASK64;
    v[13] ^= t >> 64n;
    if (isLast) v[14] ^= MASK64;

    const G = (a: number, bIdx: number, c: number, d: number, x: bigint, y: bigint) => {
      v[a] = (v[a] + v[bIdx] + x) & MASK64;
      v[d] = rotr64(v[d] ^ v[a], 32n);
      v[c] = (v[c] + v[d]) & MASK64;
      v[bIdx] = rotr64(v[bIdx] ^ v[c], 24n);
      v[a] = (v[a] + v[bIdx] + y) & MASK64;
      v[d] = rotr64(v[d] ^ v[a], 16n);
      v[c] = (v[c] + v[d]) & MASK64;
      v[bIdx] = rotr64(v[bIdx] ^ v[c], 63n);
    };

    for (let r = 0; r < 12; r++) {
      const s = BLAKE2B_SIGMA[r % 10];
      G(0, 4, 8, 12, m[s[0]], m[s[1]]);
      G(1, 5, 9, 13, m[s[2]], m[s[3]]);
      G(2, 6, 10, 14, m[s[4]], m[s[5]]);
      G(3, 7, 11, 15, m[s[6]], m[s[7]]);
      G(0, 5, 10, 15, m[s[8]], m[s[9]]);
      G(1, 6, 11, 12, m[s[10]], m[s[11]]);
      G(2, 7, 8, 13, m[s[12]], m[s[13]]);
      G(3, 4, 9, 14, m[s[14]], m[s[15]]);
    }

    for (let i = 0; i < 8; i++) {
      h[i] ^= v[i] ^ v[i + 8];
    }
  }

  const out = new Uint8Array(64);
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      out[i * 8 + j] = Number((h[i] >> BigInt(j * 8)) & 0xffn);
    }
  }
  return out;
}

function encodeBase58(bytes: Uint8Array): string {
  let num = 0n;
  for (const b of bytes) {
    num = (num << 8n) | BigInt(b);
  }
  let encoded = "";
  while (num > 0n) {
    const rem = Number(num % 58n);
    encoded = BASE58_ALPHABET[rem] + encoded;
    num /= 58n;
  }
  for (const b of bytes) {
    if (b === 0) encoded = "1" + encoded;
    else break;
  }
  return encoded;
}

const SS58_PREFIX_BYTES = new TextEncoder().encode("SS58PRE");

/** Encodes a 32-byte Substrate AccountId into an SS58 address (default prefix 42 for Bittensor) */
export function encodeSS58(pubkey: Uint8Array, prefix = 42): string {
  if (pubkey.length !== 32) {
    throw new Error(`Expected 32-byte AccountId, got ${pubkey.length} bytes`);
  }
  const payload = new Uint8Array(1 + 32);
  payload[0] = prefix & 0x3f;
  payload.set(pubkey, 1);

  const hashInput = new Uint8Array(SS58_PREFIX_BYTES.length + payload.length);
  hashInput.set(SS58_PREFIX_BYTES, 0);
  hashInput.set(payload, SS58_PREFIX_BYTES.length);
  const checksum = blake2b512(hashInput);

  const full = new Uint8Array(payload.length + 2);
  full.set(payload, 0);
  full[payload.length] = checksum[0];
  full[payload.length + 1] = checksum[1];
  return encodeBase58(full);
}

export function bytesToHex(bytes: Uint8Array): string {
  let hex = "0x";
  for (const b of bytes) {
    hex += b.toString(16).padStart(2, "0");
  }
  return hex;
}
