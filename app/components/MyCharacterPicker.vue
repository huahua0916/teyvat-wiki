<script setup lang="ts">
import { characterCatalog } from '../domain/my-characters';
const props = defineProps<{ excluded: string[]; busy?: boolean; error?: string; mode?: 'add' | 'switch' | 'remove'; availableIds?: string[]; currentId?: string }>();
const emit = defineEmits<{ close: []; choose: [id: string] }>();
const query = ref('');
const element = ref('');
const weapon = ref('');
const elements = [...new Set(characterCatalog.map(c => c.element).filter(Boolean))].sort();
const weapons = [...new Set(characterCatalog.map(c => c.weaponType).filter(Boolean))];
function reset() { query.value='';element.value='';weapon.value=''; }
const filtered = computed(() => characterCatalog.filter(c => (!props.availableIds || props.availableIds.includes(c.id)) && `${c.name}${c.element}${c.weaponType}`.includes(query.value.trim()) && (!element.value || c.element === element.value) && (!weapon.value || c.weaponType === weapon.value)));
</script>
<template>
  <CollectionDialog class="character-picker-dialog" :title="mode === 'remove' ? '选择要移除的角色' : mode === 'switch' ? '切换角色' : '添加角色'" :description="mode === 'remove' ? '选择角色后再次确认，其配装方案将一并移除，圣遗物仓库不受影响。' : mode === 'switch' ? '筛选已添加的角色，查看和管理他的配装方案。' : '每个角色可保存多套配装，暂未接入计算的角色也可以使用。'" :busy="busy" @close="emit('close')">
    <div class="picker-tools">
      <input v-model="query" autofocus type="search" aria-label="搜索角色" placeholder="搜索角色名称…">
      <div class="filter-row" role="group" aria-label="元素筛选">
        <span class="filter-label">元素</span><div class="filter-options">
          <button type="button" :class="{selected:!element}" :aria-pressed="!element" @click="element=''">全部</button>
          <button v-for="value in elements" :key="value" type="button" :class="{selected:element===value}" :aria-pressed="element===value" :style="{'--filter-color':elementColors[value] || '#be9963'}" @click="element=value"><i class="element-dot" aria-hidden="true"/>{{value}}</button>
        </div>
      </div>
      <div class="filter-row" role="group" aria-label="武器类型筛选">
        <span class="filter-label">武器</span><div class="filter-options">
          <button type="button" :class="{selected:!weapon}" :aria-pressed="!weapon" @click="weapon=''">全部</button>
          <button v-for="value in weapons" :key="value" type="button" :class="{selected:weapon===value}" :aria-pressed="weapon===value" @click="weapon=value">{{value}}</button>
        </div>
      </div>
    </div>
    <div class="picker-results"><span role="status">{{ filtered.length }} 位角色</span><button v-if="query || element || weapon" type="button" class="collection-link" @click="reset">重置筛选 ↺</button></div>
    <p v-if="error" role="alert" class="collection-error">{{ error }}</p>
    <div class="picker-list">
      <div class="character-options"><button v-for="c in filtered" :key="c.id" :aria-pressed="mode === 'switch' ? currentId === c.id : undefined" :disabled="busy || excluded.includes(c.id)" @click="emit('choose', c.id)"><ArchiveImage :src="c.image" :alt="c.name"/><b>{{ c.name }}</b><small>{{ mode === 'switch' && currentId === c.id ? '当前角色' : excluded.includes(c.id) ? '已添加' : `${c.element} · ${c.weaponType}` }}</small></button></div>
      <p v-if="!filtered.length" class="collection-empty">没有匹配的角色，试试其他筛选条件。</p>
    </div>
  </CollectionDialog>
</template>
<style scoped>
.character-options button[aria-pressed=true]{border-color:#6c9166;background:#edf3e7;box-shadow:inset 0 0 0 1px #6c9166}
.character-picker-dialog{height:min(820px,90dvh)}
.character-picker-dialog :deep(.collection-dialog-body){display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden}
.picker-tools,.picker-results,.collection-error{flex-shrink:0}
.picker-list{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
@media(max-height:600px){.character-picker-dialog :deep(.collection-dialog-body){overflow:auto}.picker-list{flex:none;overflow:visible}}
.picker-tools{margin-bottom:10px}.picker-tools input{box-sizing:border-box;width:100%;min-width:0;border:1px solid #d6dfcc;background:#fff;padding:11px 12px;border-radius:7px;color:var(--ink)}
.picker-tools .filter-row{display:grid;grid-template-columns:36px minmax(0,1fr);align-items:start;gap:6px;margin-top:8px}.picker-tools .filter-label{min-width:0;margin:0;padding-top:12px;font-size:11px;line-height:18px}.picker-tools .filter-options{display:flex;flex-wrap:wrap;gap:4px}.picker-tools .filter-row button{min-height:42px;min-width:42px;padding:6px 10px;border-radius:7px;font-size:12px;background:transparent;cursor:pointer}.picker-tools .filter-row button.selected{background:#e1ebdc;border-color:#aabd9f;color:#365c43;font-weight:600}.picker-tools button:focus-visible{outline:2px solid #456d56;outline-offset:2px}.picker-results{display:flex;align-items:center;justify-content:space-between;min-height:28px;margin-bottom:8px;font-size:11px;color:#84916f}.picker-results button{padding:4px;font-size:11px}
.character-options{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px}.character-options button{padding:0 0 8px;border:1px solid #dde4d2;background:#fffef9;border-radius:8px;overflow:hidden;cursor:pointer;min-width:0;color:var(--green)}.character-options button:not(:disabled):hover{border-color:var(--green);background:#edf3e7}.character-options button:disabled{opacity:.45;cursor:default}.character-options :deep(img){width:100%;aspect-ratio:1;object-fit:cover;background:#eeeadb}.character-options b{display:block;font-size:12px;margin:5px 2px}.character-options small{font-size:10px;color:#84916f}@media(max-width:650px){.character-options{grid-template-columns:repeat(4,minmax(0,1fr))}.picker-tools .filter-row{grid-template-columns:28px minmax(0,1fr)}.picker-tools .filter-label{font-size:10px}.picker-tools .filter-row button{font-size:11px;padding:6px 8px}.element-dot{margin-right:5px}}
</style>
