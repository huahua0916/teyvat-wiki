let locks = 0;
let previous = '';
// Nested dialogs can unmount in any order (for example after an account switch).
export function lockCollectionScroll() {
  if (locks++ === 0) {
    previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) document.body.style.overflow = previous;
  };
}
