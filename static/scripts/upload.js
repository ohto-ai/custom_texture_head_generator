export function initUpload({ fileInput, onUploaded, canUpload = () => true, dropOverlay = null }) {
  async function uploadFile(file) {
    if (!canUpload()) {
      alert('上传服务不可用');
      return;
    }

    const looksLikePng = file.type === 'image/png' || /\.png$/i.test(file.name);
    if (!looksLikePng) {
      alert('请选择一个有效的PNG文件。');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await fetch('/upload', { method: 'POST', body: formData });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.success && typeof data.url === 'string') {
        onUploaded(new URL(data.url, window.location.origin).href);
      } else {
        alert('上传失败: ' + (data.message || `HTTP ${response.status}`));
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      alert('上传出现错误，请重试。');
    }
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) uploadFile(file);
    // 重置以便可以再次选择同一个文件
    fileInput.value = '';
  });

  // 拖拽 PNG 到页面任意位置上传
  let dragDepth = 0;
  const carriesFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
  const setOverlay = (visible) => {
    if (dropOverlay) dropOverlay.hidden = !visible;
  };

  document.addEventListener('dragenter', (event) => {
    if (!canUpload() || !carriesFiles(event)) return;
    event.preventDefault();
    dragDepth++;
    setOverlay(true);
  });

  document.addEventListener('dragover', (event) => {
    if (!canUpload() || !carriesFiles(event)) return;
    event.preventDefault();
  });

  document.addEventListener('dragleave', (event) => {
    if (dragDepth === 0) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0 || event.relatedTarget === null) {
      dragDepth = 0;
      setOverlay(false);
    }
  });

  document.addEventListener('drop', (event) => {
    if (!canUpload() || !carriesFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    setOverlay(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) uploadFile(file);
  });

  // 直接粘贴剪贴板中的 PNG 图片上传
  document.addEventListener('paste', (event) => {
    if (!canUpload()) return;
    const items = Array.from(event.clipboardData?.items || []);
    const imageItem = items.find((item) => item.kind === 'file' && item.type.startsWith('image/'));
    if (!imageItem) return;

    const active = document.activeElement;
    const editing = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
    const hasText = event.clipboardData.getData('text/plain') !== '';
    if (editing && hasText) return;

    const file = imageItem.getAsFile();
    if (!file) return;
    event.preventDefault();
    uploadFile(file);
  });
}
