# 月海亭

《原神》非官方中文资料站。[打开在线图鉴](https://huahua0916.github.io/teyvat-wiki/) · [角色伤害计算器](https://huahua0916.github.io/teyvat-wiki/calculator/)

- 浏览角色、武器、圣遗物、素材和敌人图鉴，查看天赋倍率、装备效果和素材来源。
- 选择角色、天赋或武器的当前等级和目标等级，计算养成所需的材料与摩拉。
- 记录自己的角色与圣遗物，用单人伤害计算器比较同一角色的多套配装。全角色均可调整角色、装备和反应条件，查看[单人伤害配置与复验说明](./docs/damage-calculator/configuration.md)。

「抽卡分析」入口暂时关闭，由 `nuxt.config.ts` 中的 `appConfig.wishEntryEnabled` 控制。原页面保留 [UIGF](https://uigf.org/zh/standards/UIGF.html) 祈愿备份导入、统计和导出功能。

抽卡记录默认保存在浏览器的 IndexedDB。登录月海亭后可切到账号存档，确认导入时才上传 UID、时区和祈愿明细。本机与账号记录独立，不收集游戏登录凭据。Node 版首次使用时自动创建 `user_wishes` 表，静态版只支持本机存档。

在线版将个人角色、圣遗物和配装保存在当前浏览器。「我的角色」按 UID 保存展柜。Node 服务可直接查询 UID，GitHub Pages 端可按页面提示粘贴 Enka 的公开展柜数据。账号登录和跨设备保存需要单独部署服务端与数据库。

更换站点域名后，旧站的本机记录仍保存在旧域名下。已有备份可在新站的「我的角色」和「我的圣遗物」中分别导入。

## 本地运行

项目使用 Nuxt 4、Vue 3 和 TypeScript。安装 Node.js 24.15 或更高版本后，在项目根目录运行以下命令。

```bash
npm ci
npm run auth:setup  # 首次运行，生成本地密钥并初始化账号数据库
npm run dev
```

启动后访问 [本地图鉴](http://127.0.0.1:3100)。

首页展示全站累计浏览量。本地开发和正式站共用 `NUXT_PUBLIC_SITE_URL` 指定的计数地址，默认是本项目的 GitHub Pages 地址。打开页面、刷新或切换到另一个页面均计一次。

## 祈愿扫码导入

扫码直连默认关闭。当前仓库没有米游社授权服务或真实接入凭据。未开通时可在抽卡页查看[非小酋已有记录的导出方法](https://feixiaoqiu.com/guides/import.html)，用 UIGF 备份导入。无需向月海亭提交游戏账号、验证码、Cookie 或祈愿链接。

Node 端提供了可选的只读接入层，授权流程参考 [RFC 8628](https://www.rfc-editor.org/rfc/rfc8628.html)。下表是月海亭要求适配服务提供的接口约定，未在米游社或非小酋验证。只有具备获准访问国服角色和祈愿数据的兼容服务时才能启用。将 `BETTER_AUTH_URL` 设为本站源，`WISH_SYNC_ISSUER` 设为该服务的 HTTPS 源，`WISH_SYNC_VERIFY_ORIGIN` 设为受信任的扫码确认页源（默认同服务），`WISH_SYNC_CLIENT_ID` 设为登记的公开客户端编号。仅本机联调允许 HTTP 回环地址。不要把外部站点首页填写为服务地址。

| 适配服务接口 | 约定 |
| --- | --- |
| `POST /oauth/device_authorization` | 表单请求 `client_id` 和 `scope=wishes.read`。返回设备授权响应，需包含核对码、完整验证地址和有效秒数。 |
| `POST /oauth/token` | 按服务指定的最小间隔轮询。只接受带有效期且范围恰为 `wishes.read` 的 Bearer 令牌，拒绝刷新令牌。 |
| `GET /v1/roles` | 以本次只读授权返回 `roles` 数组，每项包含字符串 `uid`、`nickname` 和 `server`。 |
| `GET /v1/roles/{uid}/wishes` | 返回所选单个 UID 的完整可查询记录，使用 UIGF 的 `hk4e` 数组。由适配服务完成分页。 |

本次读取由用户发起。扫码会话和读取凭据只在 Node 进程内保留，每阶段最长 5 分钟。多实例部署需要将同一会话路由至同一进程。读取完成、取消或超时会清理临时会话。月海亭不会后台刷新，关闭弹窗不会撤销上游账号登录。导入前会校验角色和记录，只有用户确认后才会写入选中的存档。

运行 `npm run test:wishes` 用虚构数据检查授权状态、越权拒绝、取消和导入。测试不会向外部服务发送请求。

## 构建与发布

部署到 `yuehaiting.wiki` 时，在构建和运行环境中设置 `NUXT_PUBLIC_ICP_NUMBER=湘ICP备2026062126号-1`。首页会预渲染，修改备案号后需要重新构建。其他域名留空时，页脚会隐藏备案链接。

运行 `npm run generate` 生成静态站，输出目录为 `.output/public`。推送到 `main` 后，GitHub Actions 会自动发布到 GitHub Pages。[部署工作流](.github/workflows/pages.yml)

## 数据与素材

图鉴的基础数据来自 genshin-db，其代码采用 MIT 许可。游戏文本、角色与图片归原权利人所有。[genshin-db](https://github.com/theBowja/genshin-db) · [图片来源清单](public/data/image-cache.json)

当前使用 genshin-db 5.2.15 和 [7.3 正式服配置](https://gitlab.com/Dimbreath/animegamedata2/-/tree/6e217d1791464f5ed4b1d821aa4ab61018dbb3ce)。[7.3 补充快照](scripts/data/source-supplement-7.3.json)包含新增图鉴条目和养成数据，角色档案另参考 [Project Amber](https://gi.yatta.moe/)。基础库已有相同 ID 时优先采用基础库记录。

运行 `npm run data:sync` 可从本地快照重新生成图鉴、养成、计算器和圣遗物仓库数据。同步后运行 `npm run data:check`、`npm run resources:check` 和 `npm run images:check`。如有对应版本的原始配置目录，可将它作为参数传给 `scripts/check-material-release.mjs`、`scripts/check-material-usage-release.mjs` 和 `scripts/check-artifact-release.mjs`，核对材料、消耗和套装。
