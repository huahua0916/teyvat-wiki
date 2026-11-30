<script setup lang="ts">
const { catalogMeta: meta } = useAppConfig();
const archives = [
  { to: "/characters", name: "角色图鉴" },
  { to: "/weapons", name: "武器图鉴" },
  { to: "/artifacts", name: "圣遗物图鉴" },
  { to: "/materials", name: "素材图鉴" },
  { to: "/enemies", name: "敌人图鉴" },
];
</script>
<template>
  <footer class="website-footer">
    <div class="footer-main">
      <div class="footer-intro">
        <NuxtLink to="/" class="footer-brand"
          ><span aria-hidden="true">✧</span>提瓦特图鉴</NuxtLink
        >
        <p>记录旅途中的每一次相遇。<br />查阅资料，规划养成，探索配装。</p>
        <AccountButton class="footer-account" />
      </div>
      <nav class="footer-group" aria-label="页脚图鉴浏览">
        <h2>图鉴浏览</h2>
        <NuxtLink v-for="item in archives" :key="item.to" :to="item.to">{{
          item.name
        }}</NuxtLink>
      </nav>
      <nav class="footer-group" aria-label="页脚伤害计算">
        <h2>配装与计算</h2>
        <NuxtLink to="/my-artifacts">我的圣遗物</NuxtLink>
        <NuxtLink to="/my-characters">我的角色</NuxtLink>
        <NuxtLink to="/calculator">单人伤害计算</NuxtLink
        ><span class="footer-pending">队伍伤害计算 <small>待开放</small></span>
      </nav>
      <nav class="footer-group" aria-label="页脚帮助与说明">
        <h2>帮助与说明</h2>
        <NuxtLink to="/guide">使用指南</NuxtLink
        ><NuxtLink to="/guide#data">数据说明</NuxtLink
        ><NuxtLink to="/guide#about">关于本站</NuxtLink
        ><a
          href="https://github.com/theBowja/genshin-db"
          target="_blank"
          rel="noreferrer"
          >数据来源 ↗</a
        >
      </nav>
    </div>
    <div class="footer-bottom">
      <p>非官方同人资料站 · 原神相关内容归原权利人所有</p>
      <p>
        genshin-db {{ meta.sourceVersion }} <span>·</span> 导入
        {{ meta.importedAt.slice(0, 10) }} <span>·</span> {{ meta.coverage }}
      </p>
    </div>
  </footer>
</template>
<style scoped>
.website-footer {
  margin-top: 38px;
  border-top: 1px solid var(--line);
  padding: 28px 0 20px;
}
.footer-main {
  display: grid;
  grid-template-columns: 1.6fr 1fr 1.1fr 1fr;
  gap: 28px;
}
.footer-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--serif);
  font-size: 20px;
  color: var(--green);
}
.footer-brand span {
  font-size: 30px;
}
.footer-intro p {
  font-size: 11px;
  color: #87917d;
  line-height: 1.9;
  margin: 8px 0 12px;
}
.footer-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
}
.footer-group h2 {
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  color: #50674c;
  margin: 7px 0 10px;
}
.footer-group a,
.footer-pending {
  font-size: 11px;
  color: #7a8772;
  min-height: 30px;
  line-height: 1.6;
  padding: 6px 0;
}
.footer-group a:hover {
  color: var(--green);
  text-decoration: underline;
}
.footer-pending small {
  font-size: 9px;
  color: #a2a797;
  margin-left: 5px;
  white-space: nowrap;
}
.footer-bottom {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-top: 16px;
  margin-top: 24px;
  border-top: 1px solid var(--line);
  color: #9aa38f;
  font-size: 10px;
  line-height: 1.8;
}
.footer-bottom span {
  margin: 0 4px;
}
@media (max-width: 1000px) {
  .footer-main {
    gap: 18px;
    grid-template-columns: 1.3fr 1fr 1.1fr 1fr;
  }
  .footer-bottom {
    flex-direction: column;
    gap: 3px;
  }
}
@media (max-width: 760px) {
  .website-footer {
    margin-top: 28px;
    padding-top: 20px;
  }
  .footer-main {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px 16px;
  }
  .footer-intro {
    grid-column: 1 / -1;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }
  .footer-intro p {
    margin: 5px 0;
  }
  .footer-group h2 {
    margin: 0 0 6px;
  }
  .footer-group a,
  .footer-pending {
    min-height: 34px;
  }
  .footer-group:last-child {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .footer-group:last-child h2 {
    grid-column: 1 / -1;
  }
  .footer-bottom {
    margin-top: 16px;
    font-size: 9px;
  }
}
</style>
