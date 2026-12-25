<script setup lang="ts">
import { parseCharacterBackup, validateCharacter, type CharacterInput } from '~/domain/my-characters';
import { guestCharacters } from '~/services/character-local';

const { store } = defineProps<{ store: ReturnType<typeof useMyCharacters> }>();
const file = ref<HTMLInputElement>();
const disabled = computed(() => !store.ready.value || store.busy.value);
const message = ref('');
const guestItems = shallowRef<CharacterInput[]>([]);
const confirming = ref(false);

onMounted(async () => {
  if (store.owner.value !== 'guest') {
    try { guestItems.value = await guestCharacters.list(); }
    catch { message.value = '无法读取当前浏览器的角色记录。'; }
  }
});

function exportBackup() {
  const items = store.items.value.map(validateCharacter);
  const data = JSON.stringify({ format: 'teyvat-my-characters', version: 1, items });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  link.download = '月海亭角色备份.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function importItems(source: File | CharacterInput[]) {
  const owner = store.owner.value;
  message.value = '';
  try {
    if (source instanceof File && source.size > 16_000_000) throw new Error('备份文件不能超过 16 MB。');
    const items = Array.isArray(source) ? source : parseCharacterBackup(await source.text());
    if (owner !== store.owner.value) return;
    const result = await store.add(items);
    message.value = `已导入 ${result.added} 位角色，跳过 ${result.skipped} 位已有角色。`;
  } catch (error) {
    message.value = (error as Error).message;
  } finally {
    confirming.value = false;
    if (file.value) file.value.value = '';
  }
}
</script>

<template>
  <details class="character-backup">
    <summary>角色备份</summary>
    <p>包含 UID 展柜和已存圣遗物方案。完整套装单独保存在本机。导入时跳过已有角色。</p>
    <div>
      <button class="collection-button" :disabled="disabled || !store.items.value.length" @click="exportBackup">导出备份</button>
      <button class="collection-button" :disabled="disabled" @click="file?.click()">导入备份</button>
      <button v-if="guestItems.length" class="collection-button" :disabled="disabled" @click="confirming=true">导入本机角色</button>
      <input ref="file" type="file" accept="application/json,.json" hidden @change="file?.files?.[0] && importItems(file.files[0])">
    </div>
    <p v-if="message" role="status">{{ message }}</p>
    <CollectionDialog v-if="confirming" title="导入本机角色到当前账号？" :busy="store.busy.value" @close="confirming=false">
      <p>本机的 {{ guestItems.length }} 位角色会保留，账号中已有的角色会跳过。</p>
      <template #footer>
        <button class="collection-button" :disabled="disabled" @click="confirming=false">取消</button>
        <button class="collection-button primary" :disabled="disabled" @click="importItems(guestItems)">确认导入</button>
      </template>
    </CollectionDialog>
  </details>
</template>

<style scoped>
.character-backup { margin: 20px 0; padding-top: 14px; border-top: 1px solid var(--line); font-size: 12px; line-height: 1.7; color: var(--green); }
summary { cursor: pointer; }
.character-backup > div { display: flex; gap: 8px; flex-wrap: wrap; }
</style>
