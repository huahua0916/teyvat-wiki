<script setup lang="ts">
import { useLoadoutNavigation } from "~/composables/useLoadoutNavigation";
const { loadoutTarget } = useLoadoutNavigation();

const { catalogMeta: meta, wishEntryEnabled } = useAppConfig();
useSeoMeta({
  title: "使用指南与站点说明 · 月海亭",
  description:
    "了解图鉴查询、养成材料与伤害计算的使用方式，以及本站的数据来源和功能范围。",
});
</script>
<template>
  <div class="guide-page">
    <div class="breadcrumb">
      <NuxtLink to="/">首页</NuxtLink><span>/</span>帮助与说明
    </div>
    <article class="guide-document" aria-labelledby="guide-title">
      <h1 id="guide-title">帮助与说明</h1>
      <p class="document-intro">
        月海亭是一座以七星秘书甘雨为主题的原神同人资料站。在这里查阅角色与装备，规划养成材料，比较不同配装的伤害。
      </p>
      <nav class="document-toc" aria-label="说明目录">
        <strong>目录</strong>
        <ul>
          <li><NuxtLink to="/guide#usage" replace>使用指南</NuxtLink></li>
          <li><NuxtLink to="/guide#data" replace>数据说明</NuxtLink></li>
          <li><NuxtLink to="/guide#about" replace>关于月海亭</NuxtLink></li>
        </ul>
      </nav>
      <section id="usage">
        <h2>使用指南</h2>
        <h3>浏览图鉴</h3>
        <p>
          从首页选择需要的图鉴，在列表中搜索名称或按分类筛选，点击条目查看详情。
        </p>
        <ul>
          <li>
            <NuxtLink to="/characters">角色图鉴</NuxtLink
            >：查看属性、天赋技能、命之座与养成材料。
          </li>
          <li>
            <NuxtLink to="/weapons">武器图鉴</NuxtLink
            >：查看武器属性、效果与突破材料。
          </li>
          <li>
            <NuxtLink to="/artifacts">圣遗物图鉴</NuxtLink
            >：查看套装效果与部件信息。
          </li>
          <li>
            <NuxtLink to="/materials">素材图鉴</NuxtLink
            >：查找材料来源、用途与分布，同系列的不同品阶合并展示。
          </li>
          <li>
            <NuxtLink to="/enemies">敌人图鉴</NuxtLink
            >：查看敌人信息、掉落物与刷新位置。
          </li>
        </ul>
        <h3>计算养成材料</h3>
        <ol>
          <li>进入角色或武器详情，找到「养成材料」。</li>
          <li>设置起始与目标等级，查看这段养成所需的材料。</li>
          <li>点击具体材料，继续查看使用角色、武器、掉落敌人与获取位置。</li>
          <li>需要查找地图点位时，先选择地区，再前往米游社大地图。</li>
        </ol>
        <h3>管理我的角色</h3>
        <p>在 <NuxtLink to="/my-characters">我的角色</NuxtLink> 输入 UID 查看公开展柜。点击已保存的 UID 可直接进入展柜，点击「更新」可刷新昵称和角色数据。每位角色只显示最后一次读取的装备和面板。移出游戏展柜后，仍可查看上次记录。</p>
        <h3>角色配装</h3>
        <p>在 <NuxtLink :to="loadoutTarget">角色配装</NuxtLink> 中选择已导入的 UID，点击角色进入「我的套装」。也可以点击「添加角色」，按元素筛选或搜索角色。选择「新建套装」并保存后，角色就会出现在这个 UID 的列表里。</p>
        <p>在「我的角色」或「角色配装」里更新展柜后，新配装会进入对应角色的套装列表。重复的展柜配装只保留一套，原有套装不会因角色移出展柜而消失。本机套装按账号、UID 和角色分别保存，旅行者的不同元素形态独立存放。</p>
        <p>武器名称下方显示当前等级和突破对应的基础攻击力与副词条。展开「被动详情」可查看当前精炼效果，金色边框标出随精炼变化的数值。点击圣遗物部位可更换单件，凑齐套装后可展开「套装效果」查看已激活的效果。</p>
        <p>选择武器、单件圣遗物或整套圣遗物并确认后，角色总面板会自动更新。「整套更换」会保留已有词条，空位按满级主词条补齐。</p>
        <p>角色总面板始终展示基础值、加成和总值。更改队伍或实战条件后，总值直接更新，变化明细显示在对应条件下方。「属性详情」列出特殊加成合计、来源和其他非零属性。</p>
        <p>在「队伍配置」中选择预设，或手动选择三位队友的元素。启用后按已选成员计算组队被动，满四人后计算元素共鸣。关闭队伍加成会保留队友选择。</p>
        <p>在「实战条件」中设置武器层数、生命值等触发条件，查看相对当前队伍的变化。例如，胡桃装备护摩之杖且解锁「血之灶火」后，开启半血条件会同时提高攻击力和火伤加成。实战条件随套装保存，甘雨的伤害计算仍独立设置。</p>
        <p>在「我的套装」中选择一套配装即可编辑。保存展柜配装会另存为本机套装，编辑已有本机套装则会更新原套装。未关联 UID 的旧套装可在这里手动关联。</p>
        <p>之前保存的五件圣遗物方案可在「我的套装」中载入新套装。角色备份可在「我的角色」中导入导出，包含展柜记录和五件圣遗物方案，不含手动保存的本机套装。</p>
        <h3>管理我的圣遗物</h3>
        <p>在 <NuxtLink to="/my-artifacts">我的圣遗物</NuxtLink> 输入 UID，导入公开展柜角色已装备的圣遗物。也可以手动选择四星或五星套装、部位和强化等级，主词条数值会自动填写。副词条按游戏面板录入，保存时会核对强化次数。</p>
        <p>仓库可按部位、套装和主副词条筛选。排序时可依次选择最多三项属性，符合更多项的圣遗物优先。需要编辑、锁定、删除或导入导出备份时，打开 <NuxtLink to="/my-artifacts?view=manage">圣遗物管理与备份</NuxtLink>。</p>
        <p>未登录时圣遗物保存在当前浏览器，清除浏览器数据前请导出备份。登录后使用账号仓库，本机记录可以在管理页确认导入。角色配装时可以按部位选用仓库中的圣遗物。</p>
        <h3>比较伤害与配装</h3>
        <p>
          进入<NuxtLink to="/calculator">单人伤害计算</NuxtLink
          >，选择 UID 和角色，点开套装查看伤害，或选择多套配装对比同一招的伤害。可在<NuxtLink to="/loadouts">角色配装</NuxtLink>中新增和编辑套装。所有角色均可按天赋、命座和装备调整单人伤害。
        </p>
        <p>武器和圣遗物的组队条件可以分别试算。例如千夜浮梦和饰金之梦各自设置同元素、异元素队友人数，每处合计最多 3 人，不含自身。调整或重置「队伍」不会改动这些设置。</p>
        <p>护盾和前后台只在有相关效果时出现在「队伍」。角色和装备的触发条件分别调整。例如胡桃的彼岸蝶舞自动读取生命上限。恰好半血时，打开角色的「生命值不高于 50%」，关闭护摩之杖的「命中时生命值低于 50%」。</p>
        <p>在「配置调整」中点伤害数值查看公式，试换武器或圣遗物后可对照基准查看变化。切到「词条模拟」，选中上方伤害项，按五星副词条均值增减词条。试算不会覆盖原套装，点「全部重置」即可还原。</p>
        <p>伤害按单次命中计算。天赋倍率标出的 ×N 只说明段数，例如夜兰「玄掷玲珑 ×3」显示单发伤害。安柏和久岐忍另列图鉴中的总伤害，按天赋总倍率计算，不计元素反应和单次附加值。</p>
        <p>进入「元素反应」设置命中前附着。选择火附着，可查看玄掷玲珑单发触发蒸发时的伤害。超载、扩散等剧变反应单独列出。有限次的增益按本次命中是否生效设置。</p>
        <template v-if="wishEntryEnabled">
          <h3>查看抽卡记录</h3>
          <p>「米游社扫码」显示未开通时，可导入已有的祈愿备份。若已开通，请先在手机上核对授权页面和核对码，再选择原神国服角色。月海亭只读取本次所选角色，预览确认后保存，下次更新需要重新扫码。</p>
          <p>打开 <NuxtLink to="/wishes">抽卡分析</NuxtLink>，选择或粘贴 <a href="https://uigf.org/zh/standards/UIGF.html" target="_blank" rel="noreferrer">UIGF</a> 格式的 JSON 备份，核对每个 UID 的新增数量后确认导入。可按卡池查看五星历程，也可在「全部记录」搜索角色和武器。</p>
          <p>默认保存在当前浏览器。需要跨设备查看时，登录月海亭并选择「账号」再导入。两个位置的记录相互独立，可按 UID 导出备份或删除。导入不需要米游社密码或验证码。</p>
        </template>
      </section>
      <section id="data">
        <h2>数据说明</h2>
        <h3>资料来源与覆盖</h3>
        <ul>
          <li>
            数据来源：<a
              href="https://github.com/theBowja/genshin-db"
              target="_blank"
              rel="noreferrer"
              >genshin-db ↗</a
            >
          </li>
          <li>基础库版本为 {{ meta.sourceVersion }}，另收录
            <a :href="meta.supplement" target="_blank" rel="noreferrer">7.3 游戏配置 ↗</a>
            和 <a href="https://gi.yatta.moe/" target="_blank" rel="noreferrer">Project Amber 角色资料 ↗</a>。
          </li>
          <li>导入日期：{{ meta.importedAt.slice(0, 10) }}</li>
          <li>覆盖状态：{{ meta.coverage }}</li>
        </ul>
        <p>
          资料可能包含特殊或任务专用条目，收录不代表当前可获取。具体内容请结合游戏内说明确认。
        </p>
        <h3>地图与掉落</h3>
        <p>
          点位来自地图快照。选择地区后可前往米游社大地图查看；点位数不等于可获取数量，掉落预览也不代表每次必定获得。
        </p>
        <h3>伤害计算结果</h3>
        <p>
          计算结果取决于当前配置和已实现的机制，不能代替全部实战场景。请结合角色、敌人和反应设置进行对比。
        </p>
      </section>
      <section id="about">
        <h2>关于月海亭</h2>
        <p>
          月海亭将角色与装备资料、养成材料、敌人掉落和伤害计算放在一起，帮助旅行者从查询资料走到配装与养成。
        </p>
        <p>
          本站为非官方同人资料站，与游戏官方无隶属关系。原神相关名称、图片和游戏内容归各自权利人所有。
        </p>
        <h3>账号服务</h3>
        <p>
          后续计划让养成目标与配装随用户账号保存，方便在不同设备上继续使用。
        </p>
        <blockquote>
          <p>
            现已支持邮箱与密码注册、登录和退出。圣遗物仓库支持账号保存；整套配装按账号分开保存在当前浏览器中，暂未云端同步。当前尚未接入邮箱验证和密码找回。图鉴浏览和已开放的伤害计算功能无需登录即可使用。
          </p>
        </blockquote>
      </section>
    </article>
  </div>
</template>
<style scoped>
.guide-document {
  max-width: 860px;
  margin: 28px auto 40px;
  color: #4f5d4f;
  font-size: 15px;
  line-height: 1.85;
  overflow-wrap: anywhere;
}
.guide-document h1,
.guide-document h2,
.guide-document h3 {
  font-family: inherit;
  font-weight: 600;
  color: var(--ink);
  line-height: 1.4;
  letter-spacing: 0;
}
.guide-document h1 {
  font-size: 32px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
  margin-bottom: 16px;
}
.guide-document h2 {
  font-size: 24px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--line);
  margin: 28px 0 16px;
}
.guide-document h3 {
  font-size: 18px;
  margin: 22px 0 10px;
}
.guide-document p {
  margin: 0 0 14px;
}
.guide-document ul,
.guide-document ol {
  padding-left: 1.7em;
  margin: 0 0 16px;
}
.guide-document ul {
  list-style: disc;
}
.guide-document ol {
  list-style: decimal;
}
.guide-document li {
  margin: 5px 0;
  padding-left: 2px;
}
.guide-document a {
  color: var(--green);
  text-decoration: underline;
  text-decoration-color: #a9baa0;
  text-underline-offset: 3px;
}
.guide-document a:hover {
  text-decoration-color: currentColor;
}
.guide-document a:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 3px;
  border-radius: 2px;
}
.document-toc {
  margin: 22px 0;
}
.document-toc strong {
  display: block;
  margin-bottom: 6px;
  color: var(--ink);
}
.guide-document section {
  scroll-margin-top: 24px;
}
.guide-document blockquote {
  margin: 16px 0 0;
  padding: 0 0 0 16px;
  border-left: 3px solid #cad5c2;
  color: #7c8875;
}
.guide-document blockquote p {
  margin: 0;
}
@media (max-width: 760px) {
  .guide-document {
    margin: 20px 0 28px;
    font-size: 14px;
    line-height: 1.85;
  }
  .guide-document h1 {
    font-size: 28px;
    padding-bottom: 10px;
  }
  .guide-document h2 {
    font-size: 22px;
    margin-top: 26px;
  }
  .guide-document h3 {
    font-size: 17px;
    margin-top: 20px;
  }
  .guide-document section {
    scroll-margin-top: 16px;
  }
  .document-toc {
    margin: 18px 0;
  }
}
</style>
