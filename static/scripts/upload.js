export function initUpload({ fileInput, onUploaded }) {
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    const looksLikePng = file.type === 'image/png' || /\.png$/i.test(file.name);
    if (!looksLikePng) {
      alert('请选择一个有效的PNG文件。');
      fileInput.value = '';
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
    } finally {
      // 重置以便可以再次选择同一个文件
      fileInput.value = '';
    }
  });
}
