<script setup lang="ts">
const { user, ready, refresh } = useAccount();
const { open } = useAccountEntry();
async function openEntry() {
  await refresh();
  open(user.value ? "profile" : "login");
}
</script>
<template>
  <div class="account-actions" aria-label="账号入口">
    <button
      v-if="user"
      type="button"
      class="account-user"
      :title="user.displayName"
      @click="openEntry"
    >
      <span class="account-avatar" aria-hidden="true">{{
        Array.from(user.displayName)[0]
      }}</span>
      <span class="account-name">{{ user.displayName }}</span>
    </button>
    <template v-else>
      <button
        type="button"
        class="account-login"
        :disabled="!ready"
        @click="open('login')"
      >
        登录
      </button>
      <button
        type="button"
        class="account-register"
        :disabled="!ready"
        @click="open('register')"
      >
        注册
      </button>
    </template>
  </div>
</template>
<style scoped>
.account-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  min-height: 36px;
}
button {
  border: 0;
  min-height: 36px;
  padding: 8px 12px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
button:disabled {
  opacity: 0.55;
  cursor: wait;
}
.account-login,
.account-user {
  background: transparent;
  color: #42674f;
}
.account-login:hover,
.account-user:hover {
  background: #eaf0e4;
}
.account-register {
  background: transparent;
  color: var(--action-text);
  border: 1px solid var(--action-border);
}
.account-register:hover:not(:disabled) { background: var(--action-soft); }
.account-user {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 3px 6px;
}
.account-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #e4eddf;
  font-size: 13px;
}
.account-name {
  max-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
}
button:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 3px;
}
@media (max-width: 760px) {
  .account-actions {
    gap: 2px;
  }
  button {
    padding: 6px 9px;
    font-size: 11px;
  }
  .account-name {
    max-width: 80px;
  }
}
</style>
