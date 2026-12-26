export const MC_TEXTURE_HOST = 'textures.minecraft.net';
export const MC_HASH_RE = /^[a-f0-9]{64}$/i;

const SKIN_PARAMS = ['texture', 't', 'url', 'u'];

/** 将输入框内容解析为 URL；仅接受 http/https，非法输入返回 null */
export function resolveSkinUrl(raw, baseUrl) {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(value, baseUrl);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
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
export function buildShareUrl(currentHref, info) {
  const next = new URL(currentHref);
  for (const key of SKIN_PARAMS) {
    next.searchParams.delete(key);
  }
  if (info) {
    next.searchParams.set(info.name, info.value);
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
