import { createHash } from 'node:crypto';

const MAX_UPLOAD_BYTES = 1024 * 1024; // 1 MiB
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const TEXTURE_PATH_RE = /^\/texture\/([a-f0-9]{32}\.png)$/;
const TEXTURE_CACHE_CONTROL = 'public, max-age=31536000, immutable';

function json(data, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  headers.set('x-content-type-options', 'nosniff');
  return new Response(JSON.stringify(data), { ...init, headers });
}

function methodNotAllowed(allow) {
  return json(
    { success: false, message: 'Method Not Allowed' },
    { status: 405, headers: { allow } },
  );
}

/**
 * 校验上传内容是否为结构合法的 Minecraft 皮肤 PNG：
 * 检查 PNG 文件头与 IHDR 尺寸，尺寸需为 8 的倍数且在合理范围内。
 */
function isValidSkinPng(bytes) {
  if (bytes.byteLength < 33) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunkType = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunkType !== 'IHDR') return false;

  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return (
    width >= 64 &&
    height >= 32 &&
    width % 8 === 0 &&
    height % 8 === 0 &&
    width <= 1024 &&
    height <= 1024
  );
}

async function handleUpload(request, env) {
  if (request.method !== 'POST') return methodNotAllowed('POST');

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ success: false, message: 'Invalid form data' }, { status: 400 });
  }

  const file = form.get('file');
  if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
    return json({ success: false, message: 'No file part' }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return json({ success: false, message: 'File too large (max 1 MB)' }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isValidSkinPng(bytes)) {
    return json({ success: false, message: 'Invalid PNG file' }, { status: 400 });
  }

  // 以内容 MD5 作为文件名，天然去重，且与旧版 URL 格式保持兼容
  const md5 = createHash('md5').update(bytes).digest('hex');
  const filename = `${md5}.png`;
  await env.SKINS.put(filename, bytes, {
    httpMetadata: {
      contentType: 'image/png',
      cacheControl: TEXTURE_CACHE_CONTROL,
    },
  });

  return json({ success: true, url: `/texture/${filename}` });
}

async function handleTexture(request, env, filename) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return methodNotAllowed('GET, HEAD');
  }

  const object = await env.SKINS.get(filename);
  if (!object) {
    return new Response('Not Found', {
      status: 404,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
    });
  }

  const headers = new Headers({
    'content-type': 'image/png',
    'cache-control': TEXTURE_CACHE_CONTROL,
    etag: object.httpEtag,
    'x-content-type-options': 'nosniff',
    'access-control-allow-origin': '*',
  });

  if (request.headers.get('if-none-match') === object.httpEtag) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

function handleHealth(request) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    return methodNotAllowed('GET, POST');
  }
  return json({ success: true });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    try {
      if (pathname === '/upload') return await handleUpload(request, env);
      if (pathname === '/health_check') return handleHealth(request);

      const textureMatch = TEXTURE_PATH_RE.exec(pathname);
      if (textureMatch) return await handleTexture(request, env, textureMatch[1]);

      return new Response('Not Found', {
        status: 404,
        headers: { 'x-content-type-options': 'nosniff' },
      });
    } catch (error) {
      console.error('Unhandled error', error);
      return json({ success: false, message: 'Internal Server Error' }, { status: 500 });
    }
  },
};
