import type { AccountMode } from "~/services/account";

export function useAccountEntry() {
  const mode = useState<AccountMode | null>("account-entry", () => null);
  return {
    mode: readonly(mode),
    open: (value: AccountMode) => {
      mode.value = value;
    },
    close: () => {
      mode.value = null;
    },
  };
}
