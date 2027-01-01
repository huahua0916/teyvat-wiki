import { onMounted, onBeforeUnmount, ref, watch } from 'vue';

// Keep a small inset below the header and above the bottom corners.
function thumbMetrics(visible, range) {
  const track = visible - 6 - 8;
  if (range <= 0 || track <= 24) return;
  const size = Math.max(20, Math.min(84, track * visible / (visible + range)));
  return { size, travel: track - size };
}

// Each scroll area has its own idle timer. Re-measuring a list is not a scroll.
function useScrollActivity(target) {
  let idle;
  function hide() {
    clearTimeout(idle);
    target.value?.classList.remove('scrolling');
  }
  function show() {
    target.value?.classList.add('scrolling');
    clearTimeout(idle);
    idle = setTimeout(hide, 300);
  }
  onBeforeUnmount(hide);
  return { show, hide };
}

// The table scrolls natively. Keep its indicator inside the last cell's padding
// so changes to the row count never move the columns or the sticky header.
export function useHitScroll(box) {
  const thumb = ref();
  const scrollable = ref(false);
  const activity = useScrollActivity(thumb);
  let observer, drag;
  let start = 0, travel = 0, range = 0;

  function position() {
    if (!scrollable.value) return;
    const ratio = Math.max(0, Math.min(1, box.value.scrollTop / range));
    thumb.value.style.transform = `translateY(${start + ratio * travel}px)`;
  }
  function measure() {
    const el = box.value;
    if (!el) return;
    const header = el.querySelector('thead').offsetHeight;
    const visible = el.clientHeight - header;
    // After switching to a shorter table the old thumb can still inflate scrollHeight.
    range = el.querySelector('table').offsetHeight - el.clientHeight;
    start = header + 6;
    const metrics = thumbMetrics(visible, range);
    scrollable.value = !!metrics;
    if (!metrics) return activity.hide();
    travel = metrics.travel;
    thumb.value.style.height = metrics.size + 'px';
    position();
  }
  function onScroll() {
    if (!scrollable.value) return;
    position();
    activity.show();
  }
  function startDrag(e) {
    if (e.button !== 0 || !e.isPrimary || e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, y: e.clientY, top: box.value.scrollTop };
  }
  function moveDrag(e) {
    if (drag?.id !== e.pointerId || !scrollable.value || travel <= 0) return;
    box.value.scrollTop = drag.top + (e.clientY - drag.y) * range / travel;
  }
  function stopDrag() {
    drag = undefined;
  }
  onMounted(() => {
    observer = new ResizeObserver(measure);
    observer.observe(box.value);
    observer.observe(box.value.querySelector('table'));
    observer.observe(box.value.querySelector('thead'));
    measure();
  });
  onBeforeUnmount(() => observer?.disconnect());
  return { thumb, scrollable, onScroll, startDrag, moveDrag, stopDrag };
}

// One scrolling document. Once the report docks, the sticky controls and the
// moving indicator make the lower part behave like a list without trapping swipes.
export function useDamageScroll(root, tab) {
  const positions = new Map();
  const activity = useScrollActivity(root);
  let observer,
    frame,
    stop = 0,
    range = 0,
    height = 0,
    travel = 0;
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
    const start = top + dockHeight + 1 + lead.offsetHeight + (tabs?.offsetHeight || 0);
    const visible = window.innerHeight - start - bottom;
    range = Math.max(0, panels.offsetHeight - height + 8);
    const metrics = range > 1 && thumbMetrics(visible, range);
    travel = metrics?.travel || 0;
    if (metrics) {
      prop('--rail-size', metrics.size);
      prop('--rail-top', start + 6);
      prop('--rail-right', document.documentElement.clientWidth - panels.getBoundingClientRect().right + 4);
    }
    indicate();
  }
  function indicate(event) {
    if (!root.value) return;
    const offset = window.scrollY - stop;
    // Keep the dock in place when switching from a long list to a short tab.
    // Spare space goes outside the card, after its baseline actions.
    prop('--held', window.scrollY > 0 ? Math.max(0, height - 8 + Math.min(0, offset)) : 0);
    if (offset < -1 || !travel) {
      root.value.removeAttribute('data-rail');
      activity.hide();
      return;
    }
    root.value.dataset.rail = 'inner';
    prop('--rail-offset', Math.max(0, Math.min(1, offset / range)) * travel);
    if (event) activity.show();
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
