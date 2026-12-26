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

export function buildGiveCommand({ selector, name, paper, textureUrl, origin }) {
  const texturesValue = base64Utf8(JSON.stringify({ textures: { SKIN: { url: textureUrl } } }));
  const lore = escapeSnbtString(JSON.stringify({ text: origin }));
  const nameProp = name ? `,Name:"${escapeSnbtString(name)}"` : '';
  const nbtData =
    `{SkullOwner:{Id:[I;0,0,0,0]${nameProp},Properties:{textures:[{Value:"${texturesValue}"}]}},` +
    `display:{Lore:["${lore}"]}}`;

  if (paper) {
    return `/give ${selector} player_head 1 ${nbtData}`;
  }
  return `/give ${selector} minecraft:player_head${nbtData}`;
}
