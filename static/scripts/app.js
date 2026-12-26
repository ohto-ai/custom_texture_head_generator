import { buildGiveCommand } from './command.js';
import { createPreview } from './preview.js';
import {
  MC_TEXTURE_HOST,
  buildShareUrl,
  getInitialSkinValue,
  getSkinParam,
  resolveSkinUrl,
} from './skin-url.js';
import { initUpload } from './upload.js';

const targetInput = document.getElementById('target');
const skinInput = document.getElementById('skin_url');
const nameInput = document.getElementById('name');
const paperSelect = document.getElementById('isPaper');
const output = document.getElementById('output');
const copyBtn = document.getElementById('copy-btn');
const fileUpload = document.getElementById('file_upload');
const fileInput = document.getElementById('fileUpload');

const baseUrl = new URL('./', window.location.href);
const preview = createPreview(
  document.getElementById('head-container'),
  document.getElementById('head-preview'),
);

let copyResetTimer = 0;

function syncQuery(info) {
  const nextHref = buildShareUrl(window.location.href, info);
  if (nextHref !== window.location.href) {
    // 使用 replaceState，避免每次修改都产生一条浏览历史
    window.history.replaceState(null, '', nextHref);
  }
}

function generateCommand() {
  const rawSkin = skinInput.value.trim();
  if (!rawSkin) {
    output.textContent = '请填写皮肤纹理URL';
    syncQuery(null);
    return null;
  }

  const skinUrl = resolveSkinUrl(rawSkin, baseUrl);
  if (!skinUrl) {
    output.textContent = '皮肤纹理URL无效';
    syncQuery(null);
    return null;
  }

  syncQuery(getSkinParam(skinUrl, baseUrl));

  const command = buildGiveCommand({
    selector: targetInput.value.trim() || '@p',
    name: nameInput.value.trim(),
    paper: paperSelect.value === 'true',
    textureUrl: skinUrl.href,
    origin: window.location.origin,
  });
  output.textContent = command;
  return command;
}

function updateSkinPreview() {
  const skinUrl = resolveSkinUrl(skinInput.value, baseUrl);
  preview.setSkin(skinUrl ? skinUrl.href : null);
  return generateCommand();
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

  const skinUrl = resolveSkinUrl(skinInput.value, baseUrl);
  if (skinUrl && skinUrl.hostname !== MC_TEXTURE_HOST) {
    alert('非textures.minecraft.net域名下的纹理链接，可能无法被客户端信任');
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
  let online = false;
  try {
    const response = await fetch('/health_check', { cache: 'no-store' });
    const data = await response.json();
    online = response.ok && data?.success === true;
  } catch {
    online = false;
  }
  fileUpload.hidden = !online;
}

targetInput.addEventListener('input', generateCommand);
nameInput.addEventListener('input', generateCommand);
paperSelect.addEventListener('change', generateCommand);
skinInput.addEventListener('change', updateSkinPreview);
copyBtn.addEventListener('click', copyCommand);

initUpload({
  fileInput,
  onUploaded: (url) => {
    skinInput.value = url;
    updateSkinPreview();
  },
});

skinInput.value = getInitialSkinValue(window.location.search, baseUrl);
checkBackend();
updateSkinPreview();
