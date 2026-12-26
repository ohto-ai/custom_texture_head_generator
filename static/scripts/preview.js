const THREE = window.THREE;

const FACE_UNIT = 8 / 64;

// BoxGeometry 的面顺序为 +x, -x, +y, -y, +z, -z，
// 每个面 4 个 UV：左上、右上、左下、右下
const scaleUv = (map) => map.map(([u, v]) => [u * FACE_UNIT, v * FACE_UNIT]);

const HEAD_UV_MAP = scaleUv([
  [2, 7], [3, 7], [2, 6], [3, 6], // +x 左脸
  [0, 7], [1, 7], [0, 6], [1, 6], // -x 右脸
  [1, 8], [2, 8], [1, 7], [2, 7], // +y 顶面
  [2, 8], [3, 8], [2, 7], [3, 7], // -y 底面
  [1, 7], [2, 7], [1, 6], [2, 6], // +z 正面
  [3, 7], [4, 7], [3, 6], [4, 6], // -z 背面
]);

const HAT_UV_MAP = scaleUv([
  [6, 7], [7, 7], [6, 6], [7, 6], // +x 左脸
  [4, 7], [5, 7], [4, 6], [5, 6], // -x 右脸
  [5, 8], [6, 8], [5, 7], [6, 7], // +y 顶面
  [6, 8], [7, 8], [6, 7], [7, 7], // -y 底面
  [5, 7], [6, 7], [5, 6], [6, 6], // +z 正面
  [7, 7], [8, 7], [7, 6], [8, 6], // -z 背面
]);

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 3;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function createHeadGeometry(uvMap) {
  const geometry = new THREE.BoxGeometry();
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uvMap.length; i++) {
    uv.setXY(i, uvMap[i][0], uvMap[i][1]);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function createPreview({
  canvas,
  container,
  statusElement,
  controlsElement,
  rotateButton,
  resetButton,
}) {
  const ctx = canvas.getContext('2d');

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let renderer = null;
  let scene = null;
  let camera = null;
  let material = null;
  let headGroup = null;
  let texture = null;
  let loadToken = 0;
  let autoRotate = !prefersReducedMotion;
  let needsRender = true;
  let running = false;
  let rafId = 0;
  let inView = true;
  let pageVisible = !document.hidden;
  const pointers = new Map();
  let pinchDistance = 0;

  function setStatus(message) {
    if (!statusElement) return;
    statusElement.textContent = message || '';
    statusElement.hidden = !message;
  }

  function requestRender() {
    needsRender = true;
  }

  function clearFacePreview() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#3a3f4b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawFacePreview(image) {
    const unit = image.naturalWidth / 8;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, unit, unit, unit, unit, 0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, unit * 5, unit, unit, unit, 0, 0, canvas.width, canvas.height);
  }

  function shouldRun() {
    return Boolean(renderer) && inView && pageVisible;
  }

  function animate() {
    if (!running) return;
    if (headGroup && headGroup.visible && autoRotate && pointers.size === 0) {
      headGroup.rotation.y += 0.01;
      needsRender = true;
    }
    if (needsRender) {
      renderer.render(scene, camera);
      needsRender = false;
    }
    rafId = requestAnimationFrame(animate);
  }

  function syncLoop() {
    if (shouldRun()) {
      if (!running) {
        running = true;
        needsRender = true;
        rafId = requestAnimationFrame(animate);
      }
    } else if (running) {
      running = false;
      cancelAnimationFrame(rafId);
    }
  }

  function updateRotateButton() {
    if (!rotateButton) return;
    rotateButton.textContent = autoRotate ? '自动旋转：开' : '自动旋转：关';
    rotateButton.setAttribute('aria-pressed', String(autoRotate));
  }

  function setZoom(value) {
    camera.zoom = clamp(value, MIN_ZOOM, MAX_ZOOM);
    camera.updateProjectionMatrix();
    requestRender();
  }

  function pointerDistance() {
    const values = Array.from(pointers.values());
    if (values.length < 2) return 0;
    return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y);
  }

  function bindControls() {
    const dom = renderer.domElement;

    dom.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        dom.setPointerCapture?.(event.pointerId);
      } catch {
        // 某些环境下指针捕获不可用，不影响拖拽
      }
      if (pointers.size === 2) pinchDistance = pointerDistance();
      event.preventDefault();
    });

    dom.addEventListener('pointermove', (event) => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pointers.size === 1) {
        headGroup.rotation.y += dx * 0.01;
        headGroup.rotation.x = clamp(
          headGroup.rotation.x + dy * 0.01,
          -Math.PI / 2,
          Math.PI / 2,
        );
        requestRender();
      } else if (pointers.size === 2) {
        const distance = pointerDistance();
        if (pinchDistance > 0 && distance > 0) {
          setZoom(camera.zoom * (distance / pinchDistance));
        }
        pinchDistance = distance;
      }
    });

    const endPointer = (event) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinchDistance = 0;
      try {
        if (dom.hasPointerCapture?.(event.pointerId)) {
          dom.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 忽略释放捕获失败
      }
      requestRender();
    };
    dom.addEventListener('pointerup', endPointer);
    dom.addEventListener('pointercancel', endPointer);

    dom.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        setZoom(camera.zoom * Math.exp(-event.deltaY * 0.001));
      },
      { passive: false },
    );

    rotateButton?.addEventListener('click', () => {
      autoRotate = !autoRotate;
      updateRotateButton();
      syncLoop();
    });

    resetButton?.addEventListener('click', () => {
      headGroup.rotation.set(0, 0, 0);
      setZoom(1);
    });
  }

  function initVisibility() {
    document.addEventListener('visibilitychange', () => {
      pageVisible = !document.hidden;
      syncLoop();
    });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        syncLoop();
      });
      observer.observe(container);
    }
  }

  function init3D() {
    if (!THREE) return;
    try {
      scene = new THREE.Scene();
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 100);
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setSize(100, 100);
      container.appendChild(renderer.domElement);

      material = new THREE.MeshBasicMaterial({ transparent: true });
      const head = new THREE.Mesh(createHeadGeometry(HEAD_UV_MAP), material);
      const headOuter = new THREE.Mesh(createHeadGeometry(HAT_UV_MAP), material);
      headOuter.scale.set(1.1, 1.1, 1.1);
      headGroup = new THREE.Group();
      headGroup.add(head, headOuter);
      headGroup.visible = false;
      scene.add(headGroup);

      camera.position.set(1.5, 1.5, 2.5);
      camera.lookAt(0, 0, 0);

      bindControls();
      if (controlsElement) controlsElement.hidden = false;
      updateRotateButton();
      initVisibility();
      syncLoop();
    } catch (error) {
      console.warn('WebGL 不可用，已禁用 3D 预览', error);
      renderer = null;
      scene = null;
      camera = null;
      material = null;
      headGroup = null;
      if (controlsElement) controlsElement.hidden = true;
    }
  }

  function applyTexture(image) {
    if (!renderer) return;

    const nextTexture = new THREE.Texture(image);
    nextTexture.magFilter = THREE.NearestFilter;
    nextTexture.minFilter = THREE.LinearMipMapLinearFilter;
    nextTexture.needsUpdate = true;

    // 从无贴图切换到有贴图时需要重新编译材质
    const needsRecompile = !material.map;
    if (texture) texture.dispose();
    texture = nextTexture;
    material.map = texture;
    if (needsRecompile) material.needsUpdate = true;

    headGroup.visible = true;
    requestRender();
  }

  function reset3D() {
    if (!renderer) return;
    headGroup.visible = false;
    if (texture) {
      texture.dispose();
      texture = null;
    }
    if (material.map) {
      material.map = null;
      material.needsUpdate = true;
    }
    requestRender();
  }

  /**
   * 更新预览。href 为解析后的绝对地址；传 null 表示清空预览。
   */
  function setSkin(href) {
    const token = ++loadToken;

    if (!href) {
      clearFacePreview();
      reset3D();
      setStatus(null);
      return;
    }

    setStatus('加载中…');
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      if (token !== loadToken) return;
      drawFacePreview(image);
      applyTexture(image);
      setStatus(null);
    };
    image.onerror = () => {
      if (token !== loadToken) return;
      clearFacePreview();
      reset3D();
      setStatus('纹理加载失败：链接无法访问或不允许跨域加载');
      console.warn('皮肤纹理加载失败:', href);
    };
    image.src = href;
  }

  init3D();
  clearFacePreview();

  return { setSkin };
}
