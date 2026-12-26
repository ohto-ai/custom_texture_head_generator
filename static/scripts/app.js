import { buildGiveCommand } from './command.js';
import { createPreview } from './preview.js';
import {
  MC_TEXTURE_HOST,
  buildShareUrl,
  extractSkinFromText,
  getInitialSkinValue,
  getInitialVersion,
  getSkinParam,
  resolveSkinUrl,
} from './skin-url.js';
import { initUpload } from './upload.js';

const DEFAULT_URL_NOTE =
  '由于客户端信任白名单，请使用textures.minecraft.net域名下的纹理链接，否则可能无法在客户端正常显示';

const targetInput = document.getElementById('target');
const skinInput = document.getElementById('skin_url');
const nameInput = document.getElementById('name');
const paperSelect = document.getElementById('isPaper');
const versionSelect = document.getElementById('version');
const urlNote = document.getElementById('url-note');
const output = document.getElementById('output');
const copyBtn = document.getElementById('copy-btn');
const fileUpload = document.getElementById('file_upload');
const fileInput = document.getElementById('fileUpload');

const baseUrl = new URL('./', window.location.href);
const preview = createPreview({
  canvas: document.getElementById('head-preview'),
  container: document.getElementById('head-container'),
  statusElement: document.getElementById('preview-status'),
  controlsElement: document.getElementById('preview-controls'),
  rotateButton: document.getElementById('toggle-rotation'),
  resetButton: document.getElementById('reset-view'),
});

let copyResetTimer = 0;
let backendOnline = false;

function currentVersion() {
  return versionSelect.value === 'modern' ? 'modern' : 'legacy';
}

/**
 * 解析输入框内容为皮肤信息：
 * 支持直接粘贴 Base64 纹理 Value、纹理 JSON、Mojang profile JSON，或普通 URL。
 */
function resolveSkinInput(raw) {
  const value = raw.trim();
  if (!value) return null;

  const extracted = extractSkinFromText(value);
  if (extracted) {
    const url = resolveSkinUrl(extracted.rawUrl, baseUrl);
    return url ? { url, extracted: true, name: extracted.name } : null;
  }

  const url = resolveSkinUrl(value, baseUrl);
  return url ? { url, extracted: false } : null;
}

function updateUrlNote(rawSkin, skin) {
  urlNote.classList.remove('warn', 'ok', 'error');
  if (!rawSkin) {
    urlNote.textContent = DEFAULT_URL_NOTE;
  } else if (!skin) {
    urlNote.classList.add('error');
    urlNote.textContent = '皮肤纹理URL无效';
  } else if (skin.url.hostname !== MC_TEXTURE_HOST) {
    urlNote.classList.add('warn');
    urlNote.textContent = '⚠ 非 textures.minecraft.net 域名下的纹理链接，客户端可能无法显示';
  } else {
    urlNote.classList.add('ok');
    urlNote.textContent = skin.extracted
      ? '✓ 已从粘贴内容解析出 textures.minecraft.net 纹理链接'
      : '✓ 纹理链接来自 textures.minecraft.net';
  }
}

function syncQuery(info) {
  const nextHref = buildShareUrl(window.location.href, info, currentVersion());
  if (nextHref !== window.location.href) {
    // 使用 replaceState，避免每次修改都产生一条浏览历史
    window.history.replaceState(null, '', nextHref);
  }
}

function generateCommand() {
  const rawSkin = skinInput.value.trim();
  const skin = resolveSkinInput(rawSkin);
  updateUrlNote(rawSkin, skin);

  if (!rawSkin) {
    output.textContent = '请填写皮肤纹理URL';
    syncQuery(null);
    return null;
  }
  if (!skin) {
    output.textContent = '皮肤纹理URL无效';
    syncQuery(null);
    return null;
  }

  syncQuery(getSkinParam(skin.url, baseUrl));

  const command = buildGiveCommand({
    selector: targetInput.value.trim() || '@p',
    name: nameInput.value.trim(),
    paper: paperSelect.value === 'true',
    version: currentVersion(),
    textureUrl: skin.url.href,
    origin: window.location.origin,
  });
  output.textContent = command;
  return command;
}

function updateSkinPreview() {
  const skin = resolveSkinInput(skinInput.value);
  preview.setSkin(skin ? skin.url.href : null);
  return generateCommand();
}

function handleSkinChange() {
  const raw = skinInput.value.trim();
  const extracted = raw ? extractSkinFromText(raw) : null;
  if (extracted) {
    const url = resolveSkinUrl(extracted.rawUrl, baseUrl);
    if (url) {
      skinInput.value = url.href;
      if (extracted.name && !nameInput.value.trim()) {
        nameInput.value = extracted.name;
      }
    }
  }
  updateSkinPreview();
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 降级到 execCommand
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  textarea.style.userSelect = 'text';
  document.body.appendChild(textarea);
  textarea.select();
  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }
  textarea.remove();
  return copied;
}

async function copyCommand() {
  if (!skinInput.value.trim()) {
    alert('请填写皮肤纹理URL');
    return;
  }

  const command = generateCommand();
  if (!command) {
    alert(output.textContent);
    return;
  }

  const copied = await copyText(command);
  if (!copied) {
    alert('复制失败，请手动复制指令');
    return;
  }

  copyBtn.textContent = '复制成功';
  clearTimeout(copyResetTimer);
  copyResetTimer = setTimeout(() => {
    copyBtn.textContent = '复制指令';
  }, 2000);
}

async function checkBackend() {
  try {
    const response = await fetch('/health_check', { cache: 'no-store' });
    const data = await response.json();
    backendOnline = response.ok && data?.success === true;
  } catch {
    backendOnline = false;
  }
  fileUpload.hidden = !backendOnline;
}

targetInput.addEventListener('input', generateCommand);
nameInput.addEventListener('input', generateCommand);
paperSelect.addEventListener('change', generateCommand);
versionSelect.addEventListener('change', generateCommand);
skinInput.addEventListener('change', handleSkinChange);
copyBtn.addEventListener('click', copyCommand);

initUpload({
  fileInput,
  canUpload: () => backendOnline,
  dropOverlay: document.getElementById('drop-overlay'),
  onUploaded: (url) => {
    skinInput.value = url;
    updateSkinPreview();
  },
});

versionSelect.value = getInitialVersion(window.location.search);
skinInput.value = getInitialSkinValue(window.location.search, baseUrl);
checkBackend();
updateSkinPreview();
