/** 转义 SNBT 双引号字符串中的特殊字符 */
export function escapeSnbtString(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/** 将 UTF-8 字符串编码为 Base64（btoa 不支持非 Latin1 字符） */
export function base64Utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

const MD5_SHIFTS = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];

const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
}

function md5Bytes(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const length = bytes.length;
  const bitLength = length * 8;
  const paddedLength = (((length + 8) >>> 6) + 1) << 6;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLength - 8, bitLength >>> 0, true);
  view.setUint32(paddedLength - 4, Math.floor(bitLength / 4294967296), true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const words = new Uint32Array(16);
  const rotl = (x, c) => ((x << c) | (x >>> (32 - c))) >>> 0;

  for (let offset = 0; offset < paddedLength; offset += 64) {
    for (let i = 0; i < 16; i++) {
      words[i] = view.getUint32(offset + i * 4, true);
    }
    let a = a0;
    let b = b0;
    let c = c0;
    let d = d0;
    for (let i = 0; i < 64; i++) {
      let f;
      let g;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) % 16;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) % 16;
      }
      f = (f + a + MD5_K[i] + words[g]) >>> 0;
      a = d;
      d = c;
      c = b;
      b = (b + rotl(f, MD5_SHIFTS[i])) >>> 0;
    }
    a0 = (a0 + a) >>> 0;
    b0 = (b0 + b) >>> 0;
    c0 = (c0 + c) >>> 0;
    d0 = (d0 + d) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

/**
 * 等价于 Java 的 UUID.nameUUIDFromBytes(UTF-8 bytes)：MD5 + 版本 3 + 变体 2。
 * Minecraft 客户端按 GameProfile（UUID）缓存皮肤，固定全零 UUID 会让不同头颅串皮肤；
 * 这里用纹理 payload 派生确定性 UUID，也与 Paper 服务端的处理方式一致。
 */
export function uuidIntsFromText(text) {
  const hash = md5Bytes(text);
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const view = new DataView(hash.buffer, hash.byteOffset, 16);
  return [view.getInt32(0), view.getInt32(4), view.getInt32(8), view.getInt32(12)];
}

export function buildGiveCommand({ selector, name, paper, version = 'legacy', textureUrl, origin }) {
  const texturesValue = base64Utf8(JSON.stringify({ textures: { SKIN: { url: textureUrl } } }));
  const uuidInts = uuidIntsFromText(texturesValue);
  const uuidArray = `[I;${uuidInts.join(',')}]`;
  const escapedName = name ? escapeSnbtString(name) : '';

  if (version === 'modern') {
    // 1.20.5+ / 1.21.x 物品组件格式
    const nameField = escapedName ? `name:"${escapedName}",` : '';
    const profile =
      `{${nameField}id:${uuidArray},` +
      `properties:[{name:"textures",value:"${texturesValue}"}]}`;
    const components = `profile=${profile},lore=[{text:"${escapeSnbtString(origin)}"}]`;
    if (paper) {
      return `/give ${selector} player_head[${components}] 1`;
    }
    return `/give ${selector} minecraft:player_head[${components}]`;
  }

  // 1.13–1.20 NBT 格式
  const nameProp = escapedName ? `,Name:"${escapedName}"` : '';
  const lore = escapeSnbtString(JSON.stringify({ text: origin }));
  const nbtData =
    `{SkullOwner:{Id:${uuidArray}${nameProp},Properties:{textures:[{Value:"${texturesValue}"}]}},` +
    `display:{Lore:["${lore}"]}}`;

  if (paper) {
    return `/give ${selector} player_head 1 ${nbtData}`;
  }
  return `/give ${selector} minecraft:player_head${nbtData}`;
}
