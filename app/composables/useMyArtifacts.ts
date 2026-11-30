import { guestArtifacts } from '~/services/artifact-local';
import { validateArtifact, type ArtifactInput, type OwnedArtifact } from '../domain/my-artifacts';
export function useMyArtifacts() {
    const { user, ready: accountReady, refresh: refreshAccount } = useAccount();
    const { $refreshRequests } = useNuxtApp();
    const owner = computed(() => user.value?.id || 'guest');
    const loadedOwner = useState('my-artifacts-owner', () => '');
    const records = useState<OwnedArtifact[]>('my-artifacts-items', () => []);
    const pending = useState('my-artifacts-pending', () => 0);
    const error = useState('my-artifacts-error', () => '');
    const busy = useState('my-artifacts-busy', () => false);
    const requestId = useState('my-artifacts-request', () => 0);
    const items = computed(() => loadedOwner.value === owner.value ? records.value : []);
    const loading = computed(() => pending.value > 0 || !accountReady.value);
    const ready = computed(() => accountReady.value && loadedOwner.value === owner.value);
    function message(e: unknown) {
        const value = e as {
            data?: {
                message?: string;
            };
            message?: string;
        };
        return value?.data?.message || (e instanceof Error && !e.message.includes('[GET]') && !e.message.includes('[POST]') && !e.message.includes('[PUT]') && !e.message.includes('[DELETE]') ? e.message : '操作失败，请检查网络后重试。');
    }
    async function refreshStore(force = false) {
        if (!import.meta.client || !accountReady.value)
            return;
        const scope = owner.value;
        const key = `my-artifacts:${scope}`;
        if (force) $refreshRequests.invalidate(key);
        // Reuse data only for the currently loaded account. Concurrent readers join.
        await $refreshRequests.run(key, loadedOwner.value === scope ? 30_000 : 0, async () => {
            const revision = ++requestId.value;
            pending.value++;
            error.value = '';
            if (loadedOwner.value !== scope) {
                records.value = [];
                loadedOwner.value = '';
            }
            try {
                const list = scope === 'guest' ? await guestArtifacts.list() : (await $fetch<{
                    items: OwnedArtifact[];
                }>('/api/my-artifacts', { cache: 'no-store', retry: 0, timeout: 10000 })).items;
                if (scope === owner.value && revision === requestId.value) {
                    records.value = list;
                    loadedOwner.value = scope;
                }
            }
            catch (e) {
                if (scope === owner.value && revision === requestId.value)
                    error.value = message(e);
                throw e;
            }
            finally {
                pending.value--;
            }
        }).catch(() => { /* The request above exposes its error in the UI. */ });
    }
    const load = () => refreshStore(true);
    async function mutate<T>(operation: (scope: string) => Promise<T>): Promise<T> {
        if (!ready.value)
            throw new Error('仓库尚未加载，请稍后重试。');
        if (busy.value)
            throw new Error('正在保存，请稍后重试。');
        const scope = owner.value;
        busy.value = true;
        error.value = '';
        try {
            const result = await operation(scope);
            if (scope !== owner.value)
                throw new Error('账号已切换，请在当前账号下重新检查。');
            await load();
            return result;
        }
        catch (e) {
            error.value = message(e);
            throw new Error(error.value);
        }
        finally {
            busy.value = false;
        }
    }
    const add = (inputs: ArtifactInput[]) => mutate(scope => {
        const clean = inputs.map(validateArtifact);
        return scope === 'guest' ? guestArtifacts.add(clean) : $fetch<{
            added: number;
            skipped: number;
        }>('/api/my-artifacts', { method: 'POST', body: { items: clean }, retry: 0, timeout: 15000 });
    });
    const update = (input: ArtifactInput, version: number) => mutate(async (scope) => {
        const item = validateArtifact(input);
        if (scope === 'guest')
            return guestArtifacts.update(item, version);
        return (await $fetch<{
            item: OwnedArtifact;
        }>('/api/my-artifacts', { method: 'PUT', body: { item, version }, retry: 0, timeout: 10000 })).item;
    });
    const remove = (item: OwnedArtifact) => mutate(async (scope) => {
        if (scope === 'guest')
            return guestArtifacts.remove(item);
        await $fetch('/api/my-artifacts', { method: 'DELETE', body: { id: item.id, version: item.version }, retry: 0, timeout: 10000 });
    });
    watch([owner, accountReady], () => { void refreshStore(); }, { immediate: import.meta.client });
    const onFocus = async () => {
        if (document.visibilityState !== 'visible') return;
        await refreshAccount();
        await refreshStore();
    };
    onMounted(() => window.addEventListener('focus', onFocus));
    onBeforeUnmount(() => window.removeEventListener('focus', onFocus));
    return { items, owner, ready, loading, busy, error, load, add, update, remove };
}
