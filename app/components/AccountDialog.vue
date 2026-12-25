<script setup lang="ts">
import { useLoadoutNavigation } from "~/composables/useLoadoutNavigation";
import { readAccountSubmission } from "~/utils/account-form";
const { loadoutTarget } = useLoadoutNavigation();
const { mode, open, close } = useAccountEntry();
const { user, busy, error, notice, refresh, authenticate, logout } =
  useAccount();
const dialog = ref<HTMLDialogElement>();
const firstInput = ref<HTMLInputElement>();
const statusElement = ref<HTMLElement>();
const route = useRoute();
const email = ref("");
const displayName = ref("");
const password = ref("");
const confirmation = ref("");
const showPassword = ref(false);
const registration = computed(() => mode.value === "register");
let channel: BroadcastChannel | undefined;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

function clearSecrets() {
  password.value = "";
  confirmation.value = "";
  showPassword.value = false;
}
watch(mode, async (value, previous) => {
  clearSecrets();
  error.value = "";
  if (!previous) {
    email.value = "";
    displayName.value = "";
  }
  await nextTick();
  if (value) {
    if (!dialog.value?.open) dialog.value?.showModal();
    if (value !== "profile") firstInput.value?.focus();
  } else if (dialog.value?.open) dialog.value.close();
});
watch(() => route.fullPath, close);
watch(notice, (value) => {
  clearTimeout(noticeTimer);
  if (value)
    noticeTimer = setTimeout(() => {
      notice.value = "";
    }, 4500);
});
watch(user, (value) => {
  if (!value && mode.value === "profile") close();
});
async function showError(message: string) {
  error.value = message;
  await nextTick();
  statusElement.value?.focus();
}
async function submit(event: SubmitEvent) {
  if (busy.value) return;
  error.value = "";
  const form = event.currentTarget as HTMLFormElement;
  // Snapshot before authenticate disables the fieldset (disabled fields are
  // intentionally omitted from FormData by browsers).
  const fields = new FormData(form);
  const submission = readAccountSubmission(fields, registration.value);
  if (submission.error) return showError(submission.error);
  const input = submission.input!;
  // Keep displayed fields aligned after a failed request too, without logging
  // credentials or normalizing/trimming the password.
  email.value = "identifier" in input ? input.identifier : input.email;
  password.value = input.password;
  if ("displayName" in input) {
    displayName.value = input.displayName;
    confirmation.value = String(fields.get("confirm-password") || "");
  }
  const success = await authenticate(input);
  if (success) close();
  else {
    await nextTick();
    statusElement.value?.focus();
  }
}
async function signOut() {
  if (await logout()) close();
}
function focusRefresh() {
  void refresh();
}
onMounted(() => {
  void refresh();
  window.addEventListener("focus", focusRefresh);
  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("teyvat-account");
    channel.onmessage = () => {
      void refresh({ force: true });
    };
  }
});
onBeforeUnmount(() => {
  window.removeEventListener("focus", focusRefresh);
  channel?.close();
  clearTimeout(noticeTimer);
  dialog.value?.close();
  close();
});
</script>
<template>
  <div
    class="account-notice"
    role="status"
    aria-live="polite"
    :class="{ visible: notice }"
  >
    {{ notice }}
  </div>
  <dialog
    ref="dialog"
    class="account-dialog"
    aria-labelledby="account-title"
    aria-describedby="account-description"
    @close="close"
    @cancel="close"
  >
    <div class="account-content">
      <button
        type="button"
        class="account-close"
        aria-label="关闭账号窗口"
        @click="close"
      >
        ×
      </button>
      <span class="account-symbol" aria-hidden="true">✧</span>
      <div class="account-eyebrow">YUEHAITING ACCOUNT</div>
      <template v-if="mode === 'profile' && user">
        <h2 id="account-title">你好，{{ user.displayName }}</h2>
        <p id="account-description">欢迎回到月海亭。</p>
        <dl class="account-details">
          <dt>邮箱</dt>
          <dd>{{ user.email }}</dd>
          <dt>昵称</dt>
          <dd>{{ user.displayName }}</dd>
        </dl>
        <NuxtLink to="/my-artifacts?view=manage" class="account-note" @click="close">我的圣遗物 · 管理与备份 ↗</NuxtLink>
        <NuxtLink :to="loadoutTarget" class="account-note" @click="close">角色配装 · 我的套装 ↗</NuxtLink>
        <p class="account-note">圣遗物仓库已支持账号保存；养成目标与整套配装暂未云端同步。</p>
        <p v-if="error" class="account-error" role="alert">{{ error }}</p>
        <button
          type="button"
          class="account-submit"
          :disabled="busy"
          @click="signOut"
        >
          {{ busy ? "正在退出…" : "退出登录" }}
        </button>
      </template>
      <template v-else>
        <h2 id="account-title">
          {{ registration ? "注册月海亭账号" : "登录月海亭" }}
        </h2>
        <p id="account-description">
          {{
            registration
              ? "用邮箱注册，保存你的圣遗物收藏。"
              : "使用邮箱和密码登录月海亭。"
          }}
        </p>
        <form
          :key="registration ? 'register' : 'login'"
          :name="registration ? 'register' : 'login'"
          :aria-busy="busy"
          @submit.prevent="submit"
        >
          <fieldset :disabled="busy">
            <label v-if="registration" for="account-name">昵称</label>
            <input
              v-if="registration"
              id="account-name"
              v-model="displayName"
              name="name"
              autocomplete="nickname"
              placeholder="怎么称呼你？"
              minlength="2"
              maxlength="24"
              required
            />
            <label for="account-email">邮箱</label>
            <input
              id="account-email"
              ref="firstInput"
              v-model="email"
              type="email"
              name="email"
              autocomplete="username"
              inputmode="email"
              autocapitalize="none"
              :spellcheck="false"
              placeholder="输入邮箱地址"
              maxlength="254"
              required
            />
            <label for="account-password">密码</label>
            <div class="password-field">
              <input
                id="account-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                name="password"
                :autocomplete="
                  registration ? 'new-password' : 'current-password'
                "
                :minlength="registration ? 8 : undefined"
                maxlength="128"
                :placeholder="registration ? '设置 8–128 位密码' : '输入密码'"
                :aria-describedby="registration ? 'password-hint' : undefined"
                required
              />
              <button
                type="button"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? "隐藏" : "显示" }}
              </button>
            </div>
            <template v-if="registration">
              <p id="password-hint" class="field-hint">
                建议使用较长的密码，并避免与其他网站重复。
              </p>
              <label for="account-confirm">确认密码</label>
              <input
                id="account-confirm"
                v-model="confirmation"
                :type="showPassword ? 'text' : 'password'"
                name="confirm-password"
                autocomplete="new-password"
                placeholder="再次输入密码"
                minlength="8"
                maxlength="128"
                required
              />
            </template>
            <p
              v-if="error"
              ref="statusElement"
              class="account-error"
              role="alert"
              tabindex="-1"
            >
              {{ error }}
            </p>
            <button type="submit" class="account-submit" :disabled="busy">
              {{
                busy
                  ? registration
                    ? "正在注册…"
                    : "正在登录…"
                  : registration
                    ? "注册并登录"
                    : "登录"
              }}
            </button>
          </fieldset>
        </form>
        <button
          type="button"
          class="account-switch"
          :disabled="busy"
          @click="open(registration ? 'login' : 'register')"
        >
          {{ registration ? "已有账号？去登录" : "还没有账号？立即注册" }}
        </button>
      </template>
    </div>
  </dialog>
</template>
<style scoped>
.account-dialog {
  margin: auto;
  padding: 0;
  width: min(420px, calc(100vw - 32px));
  max-height: calc(100dvh - 32px);
  overflow: auto;
  border: 1px solid #dce3d4;
  border-radius: 18px;
  background: #fcfcf7;
  color: var(--ink);
  box-shadow: 0 24px 80px #24382a26;
}
.account-dialog::backdrop {
  background: #20332966;
  backdrop-filter: blur(3px);
}
.account-content {
  position: relative;
  padding: 28px;
  text-align: center;
}
.account-close {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #52694f;
  font-size: 25px;
  cursor: pointer;
}
.account-close:hover {
  background: #edf2e7;
}
.account-symbol {
  display: block;
  color: var(--green);
  font:
    36px Georgia,
    serif;
}
.account-eyebrow {
  font-size: 8px;
  letter-spacing: 2px;
  color: #77876d;
  margin: 4px 0;
}
.account-content h2 {
  font-size: 25px;
  margin: 10px 0 8px;
  overflow-wrap: anywhere;
}
.account-content > p {
  color: #64715c;
  font-size: 12px;
  line-height: 1.7;
  margin: 0 0 20px;
}
fieldset {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
  text-align: left;
}
label {
  display: block;
  margin: 14px 0 7px;
  font-size: 12px;
  color: #52664a;
}
input {
  display: block;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  height: 44px;
  padding: 0 12px;
  background: #fffefa;
  border: 1px solid #ced9c7;
  border-radius: 7px;
  color: var(--ink);
  font: inherit;
  font-size: 14px;
}
input:focus {
  outline: 2px solid #739269;
  outline-offset: 1px;
}
input::placeholder {
  color: #8b9585;
}
.password-field {
  position: relative;
}
.password-field input {
  padding-right: 60px;
}
.password-field button {
  position: absolute;
  right: 4px;
  top: 2px;
  height: 40px;
  min-width: 48px;
  padding: 0 6px;
  border: 0;
  background: none;
  color: #53734e;
  font-size: 11px;
  cursor: pointer;
}
.field-hint {
  margin: 7px 0 0;
  font-size: 11px;
  color: #74836a;
  line-height: 1.6;
}
.account-submit {
  width: 100%;
  min-height: 44px;
  margin-top: 20px;
  border: 0;
  border-radius: 7px;
  color: white;
  background: var(--green);
  cursor: pointer;
  font-size: 14px;
}
button:disabled {
  cursor: wait;
  opacity: 0.6;
}
button:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 3px;
}
.account-switch {
  margin-top: 12px;
  padding: 10px 0;
  min-height: 40px;
  font-size: 12px;
  border: 0;
  background: transparent;
  color: #52704c;
  cursor: pointer;
}
.account-error {
  color: #9d3d35;
  background: #fcf0eb;
  border-radius: 6px;
  padding: 9px 10px;
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.6;
  text-align: left;
}
.account-details {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 12px 16px;
  text-align: left;
  font-size: 13px;
  padding: 16px;
  background: #f0f4eb;
  border-radius: 8px;
  margin: 20px 0 12px;
}
.account-details dt {
  color: #6c7c61;
}
.account-details dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.account-content .account-note {
  margin: 12px 0 0;
  font-size: 11px;
}
.account-notice {
  position: fixed;
  z-index: 100;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100vw - 32px);
  box-sizing: border-box;
  padding: 12px 18px;
  border: 1px solid #d5e1cb;
  border-radius: 10px;
  background: #fcfcf7;
  box-shadow: 0 8px 30px #24382a20;
  color: var(--green);
  font-size: 13px;
  pointer-events: none;
  visibility: hidden;
}
.account-notice.visible {
  visibility: visible;
}
@media (max-width: 760px) {
  .account-content {
    padding: 24px 20px 18px;
  }
  .account-content h2 {
    font-size: 23px;
  }
  input {
    font-size: 16px;
  }
  .account-notice {
    top: max(12px, env(safe-area-inset-top));
  }
}
</style>
