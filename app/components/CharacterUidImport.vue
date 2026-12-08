<script setup lang="ts">
import type { CharacterInput } from '~/domain/my-characters';
import type { CharacterShowcaseResult } from '~/domain/character-showcase';
import { readPublicShowcase, StaticShowcaseError } from '~/services/public-showcase';

const props = defineProps<{
  uid?: string;
  disabled: boolean;
  save: (uid: string, items: CharacterInput[]) => Promise<void>;
}>();
const emit = defineEmits<{saved: [uid: string]}>();
const api = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const input = ref('');
const uidInput = ref<HTMLInputElement>();
const busy = ref(false);
const error = ref('');
const offlineUid = ref('');
const pasted = ref('');
let request: AbortController | undefined;

watch(input, () => { offlineUid.value = ''; pasted.value = ''; error.value = ''; });
onMounted(() => uidInput.value?.focus({preventScroll:true}));
onBeforeUnmount(() => request?.abort());

async function readPasted(uid: string) {
  if (pasted.value.length > 4_000_000) throw new Error('展柜数据过大，请检查粘贴的内容。');
  let raw;
  try { raw = JSON.parse(pasted.value); }
  catch { throw new Error('请粘贴完整的展柜 JSON 数据。'); }
  if (String(raw?.uid) !== uid) throw new Error('展柜数据与输入的 UID 不一致。');
  const { normalizeShowcase } = await import('~/domain/normalize-showcase');
  return normalizeShowcase(raw, uid);
}
async function lookup() {
  if (busy.value || props.disabled) return;
  const uid = props.uid || input.value.trim();
  if (!/^\d{9,10}$/.test(uid)) {
    error.value = '请输入 9 或 10 位数字 UID。';
    uidInput.value?.focus();
    return;
  }
  error.value = '';
  busy.value = true;
  const controller = new AbortController();
  request = controller;
  try {
    const data: CharacterShowcaseResult = offlineUid.value === uid
      ? await readPasted(uid) : await readPublicShowcase(api, uid, controller.signal);
    if (controller.signal.aborted) return;
    const items = data.members.flatMap(member => member.gear ? [{id:member.id, plans:[], showcase:member.gear}] : []);
    if (!items.length) throw new Error('未取得公开角色详情。请在游戏展柜中放入角色并开启「显示角色详情」。');
    await props.save(uid, items);
    if (controller.signal.aborted) return;
    pasted.value = '';
    offlineUid.value = '';
    emit('saved', uid);
  } catch (e) {
    if (controller.signal.aborted) return;
    if (e instanceof StaticShowcaseError) offlineUid.value = uid;
    else error.value = e instanceof TypeError ? '连接失败，请重试。' : (e as Error).message;
  } finally { busy.value = false; }
}
defineExpose({lookup});
</script>

<template>
  <form :class="uid ? 'refresh-form' : 'import-form'" @submit.prevent="lookup">
    <header v-if="uid" class="uid-header">
      <h1><small>UID</small> {{ uid }}</h1>
      <button v-if="!offlineUid" class="showcase-button refresh" :disabled="busy || disabled" :aria-busy="busy" :aria-label="'更新 UID '+uid+' 的展柜'">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6"/></svg>{{ busy ? '更新中' : '更新' }}
      </button>
    </header>
    <template v-else>
      <h1>UID 导入</h1>
      <label for="showcase-uid">游戏 UID</label>
      <input id="showcase-uid" ref="uidInput" v-model.trim="input" inputmode="numeric" enterkeyhint="search" maxlength="10" placeholder="输入 9 或 10 位数字" autocomplete="off" :readonly="busy">
      <p>查询游戏内公开的角色展柜。</p>
    </template>
    <div v-if="offlineUid" class="offline">
      <p>当前站点支持手动导入公开展柜数据。</p>
      <a :href="'https://enka.network/api/uid/'+offlineUid" target="_blank" rel="noopener noreferrer">打开公开展柜数据 ↗</a>
      <label for="showcase-json">展柜数据</label>
      <textarea id="showcase-json" v-model="pasted" rows="4" placeholder="粘贴完整 JSON 数据" :readonly="busy" spellcheck="false"/>
    </div>
    <p v-if="error" class="failure" role="alert">{{ error }}</p>
    <button v-if="!uid || offlineUid" class="submit" :disabled="disabled || busy || (!!offlineUid && !pasted.trim())">{{ busy ? '正在查询…' : offlineUid ? '读取并保存' : '查询并导入' }}</button>
  </form>
</template>

<style scoped>
.uid-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 0 12px;border-bottom:1px solid var(--show-line)}
.uid-header h1{display:flex;align-items:baseline;gap:7px;margin:0;font:600 22px/1.3 "PingFang SC",system-ui,sans-serif;letter-spacing:.015em}
.uid-header small{font:500 12px/1.4 system-ui,sans-serif;letter-spacing:.06em;color:var(--show-muted)}
.refresh{width:68px;gap:4px}.refresh svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.6;fill:none;stroke-linecap:round;stroke-linejoin:round}
.import-form,.offline{display:grid;gap:8px}.import-form h1{margin:0 0 8px;font:600 24px/1.35 var(--serif)}
label{font-size:14px;font-weight:550}.import-form input,textarea{box-sizing:border-box;width:100%;padding:9px 10px;border:1px solid var(--show-line);border-radius:7px;background:var(--show-card);color:inherit;font:inherit}.import-form input{font-size:16px}textarea{resize:vertical}
p,.offline a{margin:0;font-size:12px;color:var(--show-muted)}.offline a{color:var(--green)}.offline{margin-top:10px}.failure{color:#993f35;margin-top:5px}
.submit{width:100%;margin-top:5px;min-height:44px;border:1px solid #c5d3bf;border-radius:8px;color:#405642;background:#e2ebdc;font:inherit;cursor:pointer}.submit:hover:enabled{background:#d6e3ce}
</style>
