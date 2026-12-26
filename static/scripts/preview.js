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

function createHeadGeometry(uvMap) {
  const geometry = new THREE.BoxGeometry();
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uvMap.length; i++) {
    uv.setXY(i, uvMap[i][0], uvMap[i][1]);
  }
  uv.needsUpdate = true;
  return geometry;
}

export function createPreview(container, canvas) {
  const ctx = canvas.getContext('2d');

  let renderer = null;
  let scene = null;
  let camera = null;
  let material = null;
  let head = null;
  let headOuter = null;
  let texture = null;
  let loadToken = 0;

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

  function animate() {
    requestAnimationFrame(animate);
    if (head && head.visible) {
      head.rotation.y += 0.01;
      headOuter.rotation.y += 0.01;
    }
    if (renderer) {
      renderer.render(scene, camera);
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
      head = new THREE.Mesh(createHeadGeometry(HEAD_UV_MAP), material);
      headOuter = new THREE.Mesh(createHeadGeometry(HAT_UV_MAP), material);
      headOuter.scale.set(1.1, 1.1, 1.1);
      head.visible = false;
      headOuter.visible = false;
      scene.add(head, headOuter);

      camera.position.set(1.5, 1.5, 2.5);
      camera.lookAt(0, 0, 0);
      requestAnimationFrame(animate);
    } catch (error) {
      console.warn('WebGL 不可用，已禁用 3D 预览', error);
      renderer = null;
      scene = null;
      camera = null;
      material = null;
      head = null;
      headOuter = null;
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

    head.visible = true;
    headOuter.visible = true;
  }

  function reset3D() {
    if (!renderer) return;
    head.visible = false;
    headOuter.visible = false;
    if (texture) {
      texture.dispose();
      texture = null;
    }
    if (material.map) {
      material.map = null;
      material.needsUpdate = true;
    }
  }

  /**
   * 更新预览。href 为解析后的绝对地址；传 null 表示清空预览。
   */
  function setSkin(href) {
    const token = ++loadToken;

    if (!href) {
      clearFacePreview();
      reset3D();
      return;
    }

    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => {
      if (token !== loadToken) return;
      drawFacePreview(image);
      applyTexture(image);
    };
    image.onerror = () => {
      if (token !== loadToken) return;
      clearFacePreview();
      reset3D();
      console.warn('皮肤纹理加载失败:', href);
    };
    image.src = href;
  }

  init3D();
  clearFacePreview();

  return { setSkin };
}
