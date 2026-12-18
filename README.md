# 月海亭

《原神》非官方中文资料站。[打开在线图鉴](https://huahua0916.github.io/teyvat-wiki/) · [甘雨伤害计算器](https://huahua0916.github.io/teyvat-wiki/calculator/)

- 浏览角色、武器、圣遗物、素材和敌人图鉴，查看天赋倍率、装备效果和素材来源。
- 选择角色、天赋或武器的当前等级和目标等级，计算养成所需的材料与摩拉。
- 记录自己的角色与圣遗物，用甘雨单人计算器比较两套配装的伤害。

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

## 构建与发布

部署到 `yuehaiting.wiki` 时，在构建和运行环境中设置 `NUXT_PUBLIC_ICP_NUMBER=湘ICP备2026062126号-1`。首页会预渲染，修改备案号后需要重新构建。其他域名留空时，页脚会隐藏备案链接。

运行 `npm run generate` 生成静态站，输出目录为 `.output/public`。推送到 `main` 后，GitHub Actions 会自动发布到 GitHub Pages。[部署工作流](.github/workflows/pages.yml)

## 数据与素材

图鉴的基础数据来自 genshin-db，其代码采用 MIT 许可。游戏文本、角色与图片归原权利人所有。[genshin-db](https://github.com/theBowja/genshin-db) · [图片来源清单](public/data/image-cache.json)

当前使用 genshin-db 5.2.15 和 [7.3 正式服配置](https://gitlab.com/Dimbreath/animegamedata2/-/tree/6e217d1791464f5ed4b1d821aa4ab61018dbb3ce)。[7.3 补充快照](scripts/data/source-supplement-7.3.json)包含新增图鉴条目和养成数据，角色档案另参考 [Project Amber](https://gi.yatta.moe/)。基础库已有相同 ID 时优先采用基础库记录。

运行 `npm run data:sync` 可从本地快照重新生成图鉴、养成、计算器和圣遗物仓库数据。同步后运行 `npm run data:check`、`npm run resources:check` 和 `npm run images:check`。如有对应版本的原始配置目录，可将它作为参数传给 `scripts/check-material-release.mjs`、`scripts/check-material-usage-release.mjs` 和 `scripts/check-artifact-release.mjs`，核对材料、消耗和套装。
