# Minecraft 自定义纹理头颅生成器

一个用于生成 Minecraft 自定义纹理头颅 `give` 命令的小工具。输入皮肤纹理 URL 或上传本地 PNG，即可在网页中预览 3D 头颅模型并生成适用于 Java 版 1.13–1.21.x 的命令（NBT 与 1.20.5+ 物品组件两种格式）。

![screenshot](img/cap.png)

## 功能

- 输入目标选择器（默认 `@p`）、玩家名、皮肤纹理 URL
- 支持 Minecraft 1.13–1.20（NBT）与 1.20.5+ / 1.21（物品组件）两种命令格式
- 头颅 UUID 由纹理内容确定性生成（`UUID.nameUUIDFromBytes` 算法），避免客户端按 UUID 缓存导致的多个头颅串皮肤问题
- 可直接粘贴纹理 Base64 `Value`、纹理 JSON 或 Mojang profile JSON，自动解析出纹理 URL（profile 还会自动填入玩家名）
- 输入框下方实时提示纹理域名是否在客户端信任白名单内
- 上传本地 PNG 皮肤，按 MD5 去重保存到 Cloudflare R2 并返回可访问的纹理地址；支持按钮选择、拖放文件或直接粘贴剪贴板图片
- 使用 three.js 实时预览头颅 3D 模型；支持拖拽旋转、滚轮/双指缩放、自动旋转开关与重置视角，预览离屏或页面隐藏时自动暂停渲染
- 生成原版 / Paper 两种 `give` 命令（分享链接会保留所选版本格式）
- 一键复制命令
- 健康检查接口，便于部署监控

> 生成的命令约 300–360 字符，超过聊天栏 256 字符限制，请粘贴到命令方块、函数文件或服务器控制台中使用。

## 在线使用

<https://head.mc.ohtoai.top/>

> 由于 Minecraft 客户端的纹理信任白名单，纹理链接最好使用 `textures.minecraft.net` 域名下的地址；使用自建域名时，部分客户端可能无法显示纹理。

## 架构

整个站点部署在 Cloudflare Workers 上：

- **前端静态资源**（`static/`）由 Workers Static Assets 直接托管
- **Worker**（`worker/src/index.js`）处理 API 路由：
  - `POST /upload`：校验 PNG 后计算 MD5，写入 R2（binding `SKINS`，bucket `mc-head-skins`）
  - `GET /texture/<md5>.png`：从 R2 读取纹理，带长期不可变缓存
  - `GET/POST /health_check`：健康检查
- 静态资源未命中且不属于上述路由的请求由 Worker 返回 404

## 本地开发

### 环境要求

- Node.js 20+
- 支持 WebGL 的现代浏览器

```bash
npm install
npm run dev
```

打开终端提示的地址（默认 <http://localhost:8787/>）。本地开发时 R2 会使用本地模拟存储，无需提前创建 bucket。

### 预览生产环境配置

```bash
npm run deploy
```

## 部署到 Cloudflare

首次部署前需要：

1. 登录 Wrangler（或配置 `CLOUDFLARE_API_TOKEN`）：

   ```bash
   npx wrangler login
   ```

2. 创建 R2 bucket：

   ```bash
   npx wrangler r2 bucket create mc-head-skins
   ```

3. 确保 `head.mc.ohtoai.top` 所在的 `mc.ohtoai.top` 域名已托管在当前 Cloudflare 账号下。`wrangler.jsonc` 中已配置自定义域名路由，`wrangler deploy` 会自动绑定。

```bash
npx wrangler deploy
```

### GitHub Actions 自动部署

仓库包含 `.github/workflows/deploy.yml`，推送到 `master` 分支时自动部署。需要在仓库 Secrets 中配置：

| Secret | 说明 |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare API Token，需具备 Workers Scripts 编辑、Workers R2 Storage 编辑、Workers Routes 编辑权限 |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID |

### 从旧版迁移

旧版 Flask 后端保存在服务器本地目录（`UPLOAD_FOLDER`）中的历史纹理不会自动迁移到 R2；如需保留，可以逐个上传到 R2：

```bash
npx wrangler r2 object put mc-head-skins/<md5>.png --file <本地文件> --content-type image/png
```

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| `GET` | `/` | 前端页面（静态资源） |
| `POST` | `/upload` | 上传 PNG（multipart 字段 `file`，最大 1 MB），返回 `{ "success": true, "url": "/texture/<md5>.png" }` |
| `GET` | `/texture/<md5>.png` | 获取已上传的纹理 |
| `GET` | `/health_check` | 健康检查，返回 `{ "success": true }` |
| `GET` | `/<path>` | `static/` 下的静态资源 |

上传会校验 PNG 文件头与尺寸（宽高为 8 的倍数，最大 1024×1024），文件名由内容 MD5 生成，重复上传不会产生重复文件。

## 项目结构

```text
wrangler.jsonc              Cloudflare Workers 配置
package.json                npm 脚本与 wrangler 依赖
worker/src/index.js         Worker 后端（上传 / 纹理 / 健康检查）
static/index.html           前端页面
static/scripts/app.js       页面逻辑：事件绑定、命令生成、复制、健康检查
static/scripts/command.js   give 命令、UUID 派生与 SNBT / Base64 构造
static/scripts/skin-url.js  皮肤 URL 解析、粘贴内容提取与查询参数同步
static/scripts/preview.js   2D / 3D 交互式头颅预览
static/scripts/upload.js    上传逻辑（按钮 / 拖放 / 粘贴）
static/styles/index.css     CSS
img/cap.png                 截图
```

## License

[MIT](LICENSE)
