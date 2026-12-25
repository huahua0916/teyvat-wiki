import { mountGanyuCalculator } from './calculator.js';
import { showcaseSetId } from './showcase-build.js';
import { loadoutLibrary } from './loadout-store.js';
import { validateBuild, validateEnemy } from '../engine.ts';

export function mountLoadoutWorkspace(
  root,
  { owner, uid, records, showcase, profile, imageUrl, navigate, onScreen },
) {
  const { avatarKey } = profile;
  const q = (selector) => root.querySelector(selector);
  const editor = q('[data-editor]');
  const nameField = q('[data-name]');
  const saveSheet = q('[data-save-sheet]');
  const pop = q('.s-confirm');
  const events = new AbortController();
  const get = id => id === showcaseSetId ? showcase : records.find(r => r.id === id);
  let editingVersion, activeLocation, pendingLeave, routeId;
  let saving = false, savedInPlace = false;
  let screen = '', routePage = '', notice = '';
  let calculator = null, editId = null, initial = '', editName = '';

  function suggestName() {
    let n = records.length + 1;
    while (records.some((s) => s.name === '套装' + n)) n++;
    return '套装' + n;
  }
  function stopEditor() {
    calculator?.destroy();
    calculator = null;
    q('.df-body').replaceChildren();
  }
  function openSet(source, mode) {
    editingVersion = source?.version;
    const reading = mode === 'inspect';
    stopEditor();
    screen = reading ? 'inspect' : 'edit';
    editId = source && mode !== 'copy' && source.id !== showcaseSetId ? source.id : null;
    editName = editId ? source.name : suggestName();
    nameField.value = editName;
    q('[data-cmd="open-save"]').hidden = reading;
    q('[data-saved]').hidden = true;
    const title = q('[data-read-title]');
    title.textContent = mode === 'copy' ? editName : source?.name || '新建套装';
    title.title = title.textContent;
    title.hidden = false;
    const actions = q('[data-read-actions]');
    actions.hidden = !reading;
    if (reading) for (const button of actions.querySelectorAll('button')) button.dataset.id = source.id;
    editor.hidden = false;
    window.scrollTo(0, 0);
    q('[data-error]').hidden = true;
    calculator = mountGanyuCalculator(q('#ganyu-calculator'), imageUrl, {
      initial: source?.snapshot, profile,
      managed: true,
      readOnly: reading,
      onDraftChange() {
        const status = q('[data-saved]');
        if (!status.hidden && calculator && initial !== JSON.stringify(calculator.snapshot())) status.hidden = true;
      },
    });
    if (!reading) initial = JSON.stringify(calculator.snapshot());
  }
  async function saveEntry() {
    const name = nameField.value.trim(),
      snap = calculator.snapshot();
    const problem = !name
      ? '请填写套装名称。'
      : (showcase?.name === name || records.some((s) => s.id !== editId && s.name === name))
        ? '这个名称已在使用，请换一个。'
        : [...validateBuild(snap.a, profile), ...validateEnemy(snap.enemy)][0];
    if (problem) {
      q('[data-name-error]').textContent = problem;
      q('[data-name-error]').hidden = false;
      return;
    }
    snap.a.name = name;
    if (!(await commit([{ id: editId, version: editId ? editingVersion : undefined, name, snapshot: snap }]))) return;
    const saved = records.find(r => r.name === name);
    editId = saved.id;
    editingVersion = saved.version;
    editName = nameField.value = name;
    initial = JSON.stringify(calculator.snapshot());
    saveSheet.close();
    q('[data-read-title]').textContent = q('[data-read-title]').title = name;
    q('[data-saved]').textContent = '套装已保存到本机';
    q('[data-saved]').hidden = false;
    q('[data-error]').hidden = true;
    if (routePage !== 'edit' || routeId !== editId) {
      // Canonicalize the URL while retaining the current editor.
      savedInPlace = true;
      navigate('edit', editId);
    } else onScreen('edit');
  }
  function show(page, id) {
    const key = [page, id, id === showcaseSetId ? showcase?.edition : ''].join('/');
    if (key === activeLocation) return;
    const keepEditor = savedInPlace && page === 'edit' && id === editId && calculator;
    if (saveSheet.open) saveSheet.close();
    savedInPlace = false;
    activeLocation = key;
    routePage = page;
    routeId = id;
    const source = get(id);
    if (['inspect','edit','copy'].includes(page) && !source) {
      notice = id === showcaseSetId ? '未找到对应展柜配装，请检查 UID 或重新导入。' : '当前角色没有这套配装，已打开新配装。';
      navigate('new');
      return;
    }
    q('[data-save-error]').hidden = true;
    onScreen(page);
    if (keepEditor) return;
    openSet(source, page);
    if (notice) {
      q('[data-error]').textContent = notice;
      q('[data-error]').hidden = false;
      notice = '';
    }
  }
  root.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-cmd]');
    if (!button || button.disabled) return;
    const cmd = button.dataset.cmd,
      id = Number(button.dataset.id);
    if (cmd === 'stay' || cmd === 'discard') {
      pop.close();
      pendingLeave?.(cmd === 'discard');
      return;
    }
    if (saving) return;
    if (cmd === 'open-save') {
      nameField.value = editName;
      q('[data-name-error]').hidden = true;
      saveSheet.showModal();
      nameField.focus(); nameField.select();
    } else if (cmd === 'close-sheet') button.closest('dialog')?.close();
    else if (['edit', 'copy'].includes(cmd) && get(id)) {
      if (routePage !== cmd || routeId !== id) navigate(cmd, id);
      else if (await canLeave()) openSet(get(id), cmd);
    } else if (cmd === 'save' && screen === 'edit') await saveEntry();
  }, { signal: events.signal });

  async function commit(changes) {
    saving = true;
    const save = q('[data-cmd="save"]');
    save.disabled = true;
    q('[data-save-error]').hidden = true;
    try {
      const updated = await loadoutLibrary(owner, changes, avatarKey, uid);
      if (events.signal.aborted) return false;
      records = updated;
      return true;
    } catch (error) {
      if (!events.signal.aborted) {
        const message = q('[data-save-error]');
        message.textContent = error.message;
        message.hidden = false;
        if (saveSheet.open) {
          q('[data-name-error]').textContent = error.message;
          q('[data-name-error]').hidden = false;
        }
      }
      return false;
    } finally {
      saving = false;
      save.disabled = false;
    }
  }
  // Reload records changed in another tab without interrupting an open draft.
  window.addEventListener(
    'focus',
    async () => {
      if (events.signal.aborted || saving) return;
      try {
        const updated = await loadoutLibrary(owner, [], avatarKey, uid);
        if (events.signal.aborted || saving) return;
        const different =
          updated.length !== records.length ||
          updated.some((item, i) => item.version !== records[i]?.version || item.id !== records[i]?.id);
        if (!different) return;
        records = updated;
      } catch {
        /* Keep the last successful read. Save failures are reported by commit. */
      }
    },
    { signal: events.signal },
  );
  function canLeave(nextPage) {
    if (saving) return false;
    if (savedInPlace && nextPage === 'edit') return true;
    if (screen !== 'edit' || !calculator || initial === JSON.stringify(calculator.snapshot())) return true;
    if (pendingLeave) return false;
    pop.showModal();
    return new Promise((resolve) => {
      pendingLeave = (value) => {
        pendingLeave = null;
        resolve(value);
      };
    });
  }
  pop.addEventListener('cancel', () => pendingLeave?.(false), { signal: events.signal });
  return {
    show,
    canLeave,
    updateShowcase(record) {
      showcase = record;
    },
    applyArtifacts(pieces) {
      if (screen === 'edit') calculator?.applyArtifacts(pieces);
    },
    destroy() {
      events.abort();
      pendingLeave?.(false);
      if (pop.open) pop.close();
      if (saveSheet.open) saveSheet.close();
      stopEditor();
    },
  };
}
