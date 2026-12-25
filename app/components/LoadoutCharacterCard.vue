<script setup lang="ts">
import type { LoadoutProfile } from '~/calculator/loadout';
import { loadoutSetsLink } from '~/utils/character-tools';

defineProps<{ actor: LoadoutProfile['character']; uid: string; count?: number; known?: boolean; damage?: boolean }>();
</script>

<template>
  <NuxtLink class="tile" :class="['rarity-' + actor.rarity, {known, compact:count === undefined}]"
    :to="damage ? {path: '/calculator', query: {uid, sets: actor.key}} : loadoutSetsLink(uid, actor.key)" :prefetch="false"
    :aria-label="actor.name + (count != null ? '，' + count + ' 套配装' : known ? '，已有配装' : '') + '，查看套装'">
    <span class="face"><ArchiveImage :src="actor.image" alt="" /></span>
    <span class="name" :class="{long:actor.name.length > 5}">{{ actor.name }}<span v-if="known" aria-hidden="true">✓</span></span>
    <span v-if="count != null" class="count">{{ count }} 套配装</span>
  </NuxtLink>
</template>

<style scoped>
.tile{
  --trim:#c1a164;--edge:#e1d5bb;--label:#fffdf7;--field:radial-gradient(ellipse at 50% 75%,#e7dabc,#f0ebdc 80%);
  display:flex;flex-direction:column;align-items:stretch;min-width:0;text-align:center;background:var(--label);
  overflow:hidden;border:1px solid var(--edge);border-radius:10px;box-shadow:0 1px 2px #203b3109;
  line-height:1.3;color:var(--ink);padding-bottom:5px;
}
.rarity-4{--trim:#9f88bc;--edge:#d8cde4;--label:#fdfaff;--field:radial-gradient(ellipse at 50% 75%,#d7cde0,#ece7ef 80%)}
.face{position:relative;isolation:isolate;width:100%;aspect-ratio:1.26;overflow:hidden;background:var(--field);border-bottom:1px solid color-mix(in srgb,var(--trim) 38%,transparent)}
.face::before,.face::after{content:"";position:absolute;left:50%;bottom:-27%;width:72%;aspect-ratio:1;transform:translateX(-50%) rotate(45deg);border:1px solid #ffffff94}
.face::after{width:93%;bottom:-43%;opacity:.8}
.face img{position:absolute;left:50%;bottom:-7%;transform:translateX(-50%);width:100%;height:105%;object-position:center bottom;object-fit:contain}
.name{display:flex;align-items:center;justify-content:center;gap:2px;margin-top:4px;min-height:18px;font-size:13px;font-weight:500;overflow-wrap:anywhere}
.name.long{font-size:11.5px;letter-spacing:-.04em}
.count{font-size:11px;line-height:15px;font-weight:400;color:#576f62;font-variant-numeric:tabular-nums}
.compact{padding-bottom:3px;box-shadow:none}
.compact .face{aspect-ratio:1.34}
.compact .name{font-size:12px;margin-top:3px}
.compact .long{font-size:11px}
.known,.tile:hover{border-color:#83a28b;color:var(--green)}
.known{background:#edf4ec}
.known .name{font-weight:600}
@container(max-width:350px){.name{font-size:12px}.compact .name{font-size:11px;letter-spacing:-.04em}}
</style>
