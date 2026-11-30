import { lockCollectionScroll } from "~/services/collection-scroll-lock";

export function useModalDialog() {
  const dialog = ref<HTMLDialogElement>();
  let trigger: HTMLElement | null = null;
  let unlock: (() => void) | undefined;
  onMounted(() => {
    trigger = document.activeElement as HTMLElement;
    unlock = lockCollectionScroll();
    dialog.value?.showModal();
  });
  onBeforeUnmount(() => {
    dialog.value?.close();
    unlock?.();
    trigger?.focus({ preventScroll: true });
  });
  return dialog;
}
