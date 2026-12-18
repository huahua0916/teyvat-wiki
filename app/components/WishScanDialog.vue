<script setup lang="ts">
import { renderSVG } from 'uqr';
import type { SyncCommand, SyncResult, WishRole } from '~/domain/wish-sync';
import { readWishes, type WishArchive } from '~/domain/wishes';

const props = defineProps<{ destination: string; current?: string; scanHost?: string }>();
const endpoint = useRuntimeConfig().app.baseURL + 'api/wish-sync';
const emit = defineEmits<{ close: []; upload: []; preview: [archive: WishArchive] }>();
const phase = ref<'check' | 'disabled' | 'ready' | 'start' | 'scan' | 'select' | 'read' | 'error'>('check');
const host = ref('');
const ticket = shallowRef<Extract<SyncResult, { state: 'scan' }>>();
const roles = shallowRef<WishRole[]>([]);
const selected = ref('');
const error = ref('');
const remaining = ref(0);
const qr = computed(() => ticket.value
  ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(renderSVG(ticket.value.url, { border: 4, ecc: 'M' }))
  : '');
let flow = '';
let epoch = 0;
let pollTimer: ReturnType<typeof setTimeout>;
let clock: ReturnType<typeof setInterval>;
let controller: AbortController | undefined;

function end() {
  epoch++;
  clearTimeout(pollTimer);
  clearInterval(clock);
  controller?.abort();
  if (flow) {
    void $fetch(endpoint, { method: 'POST', body: { action: 'cancel', flow },
      credentials: 'same-origin', retry: 0, keepalive: true }).catch(() => {});
  }
  flow = selected.value = '';
  roles.value = [];
  ticket.value = undefined;
}

function fail(message: string) {
  end();
  error.value = message;
  phase.value = 'error';
}
function countdown(lifetime: number) {
  clearInterval(clock);
  const deadline = Date.now() + lifetime * 1000;
  remaining.value = lifetime;
  clock = setInterval(() => {
    remaining.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    if (!remaining.value) fail('本次授权已过期，请重新获取二维码。');
  }, 1000);
}

async function request(body?: SyncCommand) {
  const current = epoch;
  controller = new AbortController();
  try {
    const result = await $fetch<SyncResult>(endpoint, {
      method: body ? 'POST' : 'GET', body, credentials: 'same-origin', cache: 'no-store',
      retry: 0, timeout: body?.action === 'read' ? 30000 : 22000, signal: controller.signal,
    });
    if (current !== epoch) return;
    if (!result || typeof result !== 'object' || result.state === 'disabled') {
      end();
      phase.value = 'disabled';
    } else if (result.state === 'ready') {
      host.value = result.host;
      phase.value = 'ready';
    } else if (result.state === 'scan' || result.state === 'pending') {
      if (result.state === 'scan') {
        flow = result.flow;
        ticket.value = result;
        countdown(result.lifetime);
        phase.value = 'scan';
      }
      pollTimer = setTimeout(() => { void request({ action: 'poll', flow }); }, result.wait * 1000);
    } else if (result.state === 'select') {
      ticket.value = undefined;
      roles.value = result.roles;
      selected.value = result.roles.find(r => r.uid === props.current)?.uid
        ?? (result.roles.length === 1 ? result.roles[0]!.uid : '');
      countdown(result.lifetime);
      phase.value = 'select';
    } else if (result.state === 'preview') {
      const archive = readWishes({ hk4e: [result.archive] })[0]!;
      if (archive.uid !== selected.value) return fail('收到的记录与所选 UID 不一致。');
      flow = '';
      end();
      emit('preview', archive);
    } else fail('授权已结束，请重新获取二维码。');
  } catch (cause) {
    if (current !== epoch) return;
    const response = (cause as { response?: { status: number; _data?: { message?: string } } }).response;
    if (!body && response?.status === 404) phase.value = 'disabled';
    else fail(response?._data?.message || '暂时无法连接授权服务，请稍后重试。');
  }
}
function start() {
  end();
  phase.value = 'start';
  void request({ action: 'start' });
}
function read() {
  if (!selected.value || phase.value !== 'select') return;
  phase.value = 'read';
  void request({ action: 'read', flow, uid: selected.value });
}
function close() {
  end();
  emit('close');
}
onMounted(() => {
  window.addEventListener('pagehide', close);
  if (props.scanHost === undefined) void request();
  else {
    host.value = props.scanHost;
    phase.value = host.value ? 'ready' : 'disabled';
  }
});
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', close);
  end();
});
</script>

<template>
  <CollectionDialog title="米游社扫码" @close="close">
    <div class="scan-wrap">
      <div v-if="phase === 'disabled'">
        <p class="status">本站暂未开通米游社直连</p>
        <h3>已有非小酋记录？</h3>
        <p>可将已有记录转入月海亭。导出后，下一次更新可重新导入，重复抽数会自动跳过。</p>
        <ol>
          <li>在非小酋打开对应 UID 的报告。访客可在原浏览器选择「导出记录」。</li>
          <li>已登录用户可在账号设置的「导出与备份」中选择「导出 UIGF v4.2」。</li>
          <li>回到这里选择 JSON 文件，核对 UID 和新增抽数后保存到{{ destination }}。</li>
        </ol>
        <a href="https://feixiaoqiu.com/guides/import.html" target="_blank" rel="noopener noreferrer">查看非小酋导出说明 ↗</a>
        <p class="fine">非小酋是独立第三方服务。月海亭不会向它发送你的数据，也不需要你的登录凭据。</p>
      </div>
      <div v-else-if="phase === 'ready'">
        <p class="status">原神国服 · 仅本次读取</p>
        <h3>在米游社确认后，选择要导入的角色</h3>
        <p>授权页面由 <strong>{{ host }}</strong> 提供。请核对域名、核对码和授权范围，仅同意读取角色与祈愿记录。</p>
        <p>月海亭服务端会临时处理本次读取授权和记录。读取结束后清除本次凭据，预览确认后才保存到{{ destination }}。</p>
      </div>
      <div v-else-if="phase === 'scan' && ticket" class="scan-main">
        <div class="qr">
          <img :src="qr" alt="本次授权二维码" width="206" height="206" />
          <small>剩余 {{ remaining }} 秒</small>
        </div>
        <div>
          <h3>请用米游社扫一扫</h3>
          <p>在手机上确认 <strong>{{ host }}</strong> 的授权请求。请勿转发二维码。</p>
          <p>核对码 <b>{{ ticket.code }}</b></p>
          <p class="fine">只有一台手机时，可将二维码截图，在米游社「扫一扫」中从相册选择。确认后返回此页。</p>
        </div>
      </div>
      <fieldset v-else-if="phase === 'select'">
        <legend>选择原神角色</legend>
        <p>仅获取所选角色的祈愿记录，{{ remaining }} 秒内有效。</p>
        <label v-for="role in roles" :key="role.uid" :class="{ chosen: role.uid === selected }">
          <input v-model="selected" name="role" type="radio" :value="role.uid" />
          <span><strong>{{ role.nickname }}</strong><small>{{ role.server }} · UID {{ role.uid }}</small></span>
        </label>
      </fieldset>
      <p v-else-if="phase === 'error'" role="alert">{{ error }} 本次未修改存档。</p>
      <p v-else role="status">{{ phase === 'read' ? '正在读取 UID ' + selected + ' 的祈愿记录…' : phase === 'start' ? '正在获取二维码…' : '正在检查扫码服务…' }}</p>
    </div>
    <template #footer>
      <button class="cancel" @click="close">取消</button>
      <button v-if="phase === 'disabled'" @click="emit('upload')">选择备份文件</button>
      <button v-if="phase === 'ready' || phase === 'scan'" @click="start">{{ phase === 'scan' ? '刷新二维码' : '获取二维码' }}</button>
      <button v-if="phase === 'select'" :disabled="!selected" @click="read">读取并预览</button>
      <button v-if="phase === 'error'" @click="host ? start() : request()">重试</button>
    </template>
  </CollectionDialog>
</template>

<style scoped>
.scan-wrap { max-width: 640px; margin-inline: auto; color: #38554a; font-size: 14px; line-height: 1.7; overflow-wrap: anywhere; }
.status { display: inline-block; background: #e4f0eb; padding: 4px 10px; border-radius: 6px; font-size: 13px; }
h3, legend { font: 600 19px/1.5 var(--serif); }
h3, ol, .fine { margin-block: 12px; }
p, li { margin-block: 6px; }
ol { padding-left: 22px; }
a { text-decoration: underline; text-underline-offset: 3px; }
.fine, small { display: block; font-size: 13px; color: #61756a; }
.scan-main { display: flex; gap: 24px; align-items: center; }
.qr { text-align: center; flex: none; }
.qr img { display: block; max-width: 100%; margin: 0 auto 5px; border-radius: 9px; border: 1px solid #dbe5df; }
b { letter-spacing: .12em; font-size: 18px; }
fieldset { padding: 0; border: 0; min-width: 0; }
label { display: flex; align-items: center; gap: 14px; border: 1px solid var(--line); border-radius: 10px; padding: 12px 16px; margin-top: 10px; cursor: pointer; }
input { accent-color: #396856; }
.chosen { background: #e8f5ee; border-color: #7ca491; }
[role=alert] { color: #90473a; }
button { background: #396856; color: #fff; border-radius: 8px; padding: 10px 16px; min-height: 44px; font-size: 14px; }
button:disabled { opacity: .55; }
.cancel { background: white; border: 1px solid var(--line); color: #365f55; }
@media(max-width: 600px) {
  .scan-main { display: block; }
  .scan-wrap { font-size: 13px; }
  .scan-main h3 { margin-bottom: 4px; }
}
</style>
