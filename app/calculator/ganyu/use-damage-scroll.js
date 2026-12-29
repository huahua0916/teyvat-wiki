import { onMounted, onBeforeUnmount, watch } from 'vue';

// One scrolling document. Once the report docks, the sticky controls and the
// moving indicator make the lower part behave like a list without trapping swipes.
export function useDamageScroll(root, tab) {
  const positions = new Map();
  let observer,
    frame,
    stop = 0,
    range = 0,
    height = 0,
    pageRail,
    innerRail;
  let cancelWatch;
  const prop = (key, value) => root.value?.style.setProperty(key, value + 'px');
  function measure() {
    const panels = root.value?.querySelector('.work-panels');
    if (!panels) return;
    const dock = panels.querySelector('.dock');
    const lead = panels.querySelector('.work-heading');
    const tabs = panels.querySelector('.categories,.roll-heading');
    const footer = panels.querySelector('.compare-tools');
    const top = parseFloat(getComputedStyle(dock).top) || 0;
    stop = panels.getBoundingClientRect().top + window.scrollY - top;
    const dockHeight = dock.offsetHeight;
    prop('--dock-h', dockHeight);
    prop('--head-h', lead.offsetHeight);
    height = window.innerHeight - top;
    const bottom = (footer?.offsetHeight || 0) + 10;
    const visible = height - dockHeight - lead.offsetHeight - (tabs?.offsetHeight || 0) - bottom;
    const sim = panels.querySelector('.simulation');
    if (sim && visible > 0) {
      const min = matchMedia('(pointer: coarse)').matches ? 44 : 39;
      const count = Math.max(1, Math.min(10, Math.floor(visible / min)));
      prop('--roll-h', Math.max(min, Math.min(48, Math.floor(visible / count))));
    }
    range = Math.max(0, panels.offsetHeight - height + 8);
    const right = document.documentElement.clientWidth - panels.getBoundingClientRect().right;
    const rail = (viewport, extent, bottom, right) => {
      if (viewport < 36 || extent <= 1) return;
      const track = viewport - 8;
      return { track, extent, bottom, right, thumb: Math.max(22, (track * viewport) / (viewport + extent)) };
    };
    innerRail = rail(visible, range, bottom + 4, right + 3);
    // Desktop browsers with permanent scrollbars already indicate page progress.
    pageRail =
      window.innerWidth === document.documentElement.clientWidth && right >= 6
        ? rail(height, document.documentElement.scrollHeight - window.innerHeight, 4, right - 6)
        : undefined;
    indicate();
  }
  function indicate() {
    if (!root.value) return;
    const offset = window.scrollY - stop;
    // Keep the dock in place when switching from a long list to a short tab.
    // Spare space goes outside the card, after its baseline actions.
    prop('--held', window.scrollY > 0 ? Math.max(0, height - 8 + Math.min(0, offset)) : 0);
    const docked = offset >= -1;
    const rail = docked ? innerRail : pageRail;
    if (!rail) {
      root.value.removeAttribute('data-rail');
      return;
    }
    root.value.dataset.rail = docked ? 'inner' : 'page';
    const { track, extent, thumb, right, bottom } = rail;
    prop('--rail-size', thumb);
    prop('--rail-height', track);
    prop('--rail-bottom', bottom);
    prop('--rail-right', right);
    prop('--rail-offset', Math.max(0, Math.min(1, (docked ? offset : window.scrollY) / extent)) * (track - thumb));
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  }
  function cushion(e) {
    if (
      !e.cancelable ||
      e.ctrlKey ||
      e.target.closest('dialog,[popover],.hit-window') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const gap = stop - window.scrollY;
    if (
      range > 1 &&
      Math.abs(gap) > 1 &&
      Math.sign(e.deltaY) === Math.sign(gap) &&
      Math.abs(e.deltaY) >= Math.abs(gap)
    ) {
      e.preventDefault();
      window.scrollTo({ top: stop, behavior: 'instant' });
    }
  }
  function settle() {
    const distance = Math.abs(stop - window.scrollY);
    if (
      range > 1 &&
      distance > 1 &&
      distance <= 18 &&
      window.scrollY > 0 &&
      !root.value?.querySelector('dialog[open]') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      window.scrollTo({ top: stop, behavior: 'smooth' });
  }
  onMounted(() => {
    observer = new ResizeObserver(schedule);
    for (const el of root.value.querySelectorAll('.profile,.report,.work-panels,.work-heading,.settings'))
      observer.observe(el);
    window.addEventListener('scroll', indicate, { passive: true });
    document.addEventListener('scrollend', settle);
    window.addEventListener('resize', schedule);
    root.value.addEventListener('wheel', cushion, { passive: false });
    measure();
    cancelWatch = watch(
      tab,
      (next, previous) => {
        const offset = window.scrollY - stop;
        positions.set(previous, Math.max(0, offset));
        measure();
        if (offset >= -1)
          window.scrollTo({ top: stop + Math.min(range, positions.get(next) || 0), behavior: 'instant' });
      },
      { flush: 'post' }
    );
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    cancelWatch?.();
    window.removeEventListener('scroll', indicate);
    document.removeEventListener('scrollend', settle);
    window.removeEventListener('resize', schedule);
    root.value?.removeEventListener('wheel', cushion);
  });
}
