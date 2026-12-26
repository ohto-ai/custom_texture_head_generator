export const MC_TEXTURE_HOST = 'textures.minecraft.net';
export const MC_HASH_RE = /^[a-f0-9]{64}$/i;

const SKIN_PARAMS = ['texture', 't', 'url', 'u'];
const VERSION_PARAM = 'ver';
const MODERN_VERSION = 'modern';

/** 将输入框内容解析为 URL；仅接受 http/https，非法输入返回 null */
export function resolveSkinUrl(raw, baseUrl) {
  const value = raw.trim();
  if (!value) return null;
  // 允许省略协议粘贴，如 textures.minecraft.net/texture/<hash>
  const candidate = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?\//i.test(value) ? `https://${value}` : value;
  try {
    const url = new URL(candidate, baseUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function decodeBase64Utf8(text) {
  const compact = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = compact + '='.repeat((4 - (compact.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

function extractFromJson(obj, depth) {
  if (!obj || typeof obj !== 'object' || depth > 3) return null;

  // Mojang profile 响应：{ id, name, properties: [{ name: "textures", value: "<base64>" }] }
  if (Array.isArray(obj.properties)) {
    for (const prop of obj.properties) {
      if (prop && prop.name === 'textures' && typeof prop.value === 'string') {
        const found = extractFromText(prop.value, depth + 1);
        if (found) {
          return {
            rawUrl: found.rawUrl,
            name: typeof obj.name === 'string' && obj.name ? obj.name : found.name,
          };
        }
      }
    }
  }

  // 纹理 JSON：{ textures: { SKIN: { url: "..." } } }
  if (obj.textures && typeof obj.textures === 'object') {
    const skin = obj.textures.SKIN || obj.textures.skin;
    if (skin && typeof skin.url === 'string') {
      return {
        rawUrl: skin.url,
        name: typeof obj.profileName === 'string' && obj.profileName ? obj.profileName : undefined,
      };
    }
  }
  return null;
}

function extractFromText(text, depth = 0) {
  const value = String(text).trim();
  if (!value || depth > 3) return null;

  if (value.startsWith('{')) {
    try {
      const found = extractFromJson(JSON.parse(value), depth);
      if (found) return found;
    } catch {
      // 不是合法 JSON，继续尝试 Base64
    }
  }

  const compact = value.replace(/\s+/g, '');
  if (compact.length >= 20 && /^[A-Za-z0-9+/=_-]+$/.test(compact)) {
    const decoded = decodeBase64Utf8(compact);
    if (decoded && decoded.trim().startsWith('{')) {
      try {
        const found = extractFromJson(JSON.parse(decoded.trim()), depth + 1);
        if (found) return found;
      } catch {
        // 忽略无法解析的 Base64 内容
      }
    }
  }
  return null;
}

/**
 * 从粘贴的文本中提取皮肤纹理信息，支持：
 * - 纹理 Base64 Value（eyJ0ZXh0dXJlcyI6...）
 * - {"textures":{"SKIN":{"url":"..."}}}
 * - Mojang profile 响应 JSON（含 properties[].value）
 * 返回 { rawUrl, name? } 或 null。
 */
export function extractSkinFromText(raw) {
  return extractFromText(raw, 0);
}

/**
 * 将皮肤 URL 转换为可分享的查询参数：
 * - textures.minecraft.net 的 64 位哈希 -> ?texture=<hash>
 * - 本站上传的纹理 -> ?texture=<md5>
 * - 其他地址 -> ?url=<相对或完整地址>
 */
export function getSkinParam(url, baseUrl) {
  if (url.hostname === MC_TEXTURE_HOST) {
    const id = url.pathname.split('/').filter(Boolean).pop() || '';
    if (MC_HASH_RE.test(id)) return { name: 'texture', value: id };
  }

  if (url.origin === baseUrl.origin) {
    const textureBase = new URL('texture/', baseUrl).pathname;
    if (url.pathname.startsWith(textureBase)) {
      const match = /^([a-f0-9]{32})\.png$/.exec(url.pathname.slice(textureBase.length));
      if (match) return { name: 'texture', value: match[1] };
    }
  }

  let value = url.href;
  if (url.origin === baseUrl.origin && url.href.startsWith(baseUrl.href)) {
    value = url.href.slice(baseUrl.href.length);
  }
  return { name: 'url', value };
}

/** 生成删除旧参数并写入新参数的完整 URL */
export function buildShareUrl(currentHref, info, version = 'legacy') {
  const next = new URL(currentHref);
  for (const key of SKIN_PARAMS) {
    next.searchParams.delete(key);
  }
  if (info) {
    next.searchParams.set(info.name, info.value);
  }
  if (version === MODERN_VERSION) {
    next.searchParams.set(VERSION_PARAM, MODERN_VERSION);
  } else {
    next.searchParams.delete(VERSION_PARAM);
  }
  return next.href;
}

/** 从页面查询参数还原输入框初始值（兼容 texture/t/url/u 四种旧参数） */
export function getInitialSkinValue(search, baseUrl) {
  const params = new URLSearchParams(search);
  const texture = params.get('texture') || params.get('t');
  const inputUrl = params.get('url') || params.get('u');

  if (texture) {
    if (MC_HASH_RE.test(texture)) {
      return `https://${MC_TEXTURE_HOST}/texture/${texture}`;
    }
    return new URL(`texture/${encodeURIComponent(texture)}.png`, baseUrl).href;
  }
  if (inputUrl) {
    return inputUrl;
  }
  return 'ohtoai.png';
}

/** 从页面查询参数还原命令格式版本 */
export function getInitialVersion(search) {
  return new URLSearchParams(search).get(VERSION_PARAM) === MODERN_VERSION ? MODERN_VERSION : 'legacy';
}
