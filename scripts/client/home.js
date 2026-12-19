(() => {
  const form = document.querySelector('.cover-search');
  if (form) {
    form.hidden = false;
    const { when, from, to } = form.elements;
    function syncDate() {
      const choose = when.value === 'range';
      from.closest('label').hidden = from.disabled = to.disabled = !choose;
      to.value = from.value;
    }
    when.addEventListener('change', () => {
      syncDate();
      if (!from.disabled) from.focus();
    });
    from.addEventListener('input', syncDate);
    window.addEventListener('pageshow', syncDate);
    form.addEventListener('submit', syncDate);
    syncDate();
    form.addEventListener('formdata', ({ formData }) => {
      const selection = form.querySelector('#home-pref option:checked');
      if (selection?.hasAttribute('data-region')) {
        formData.set('region', selection.value);
        formData.delete('pref');
      }
      for (const key of ['q', 'pref', 'when']) {
        const value = String(formData.get(key) || '').trim();
        if (value) formData.set(key, value);
        else formData.delete(key);
      }
    });
  }

  const pages = [...document.querySelectorAll('.pocket-month')];
  const controls = document.querySelector('.month-switch');
  if (!controls || pages.length < 2) return;
  let pos = 0;
  const [prev, next] = controls.querySelectorAll('button');
  function select(i) {
    pos = Math.max(0, Math.min(i, pages.length - 1));
    pages.forEach((month, n) => { month.hidden = n !== pos; });
    prev.disabled = !pos;
    next.disabled = pos === pages.length - 1;
  }
  prev.addEventListener('click', () => { select(pos - 1); if (prev.disabled) next.focus(); });
  next.addEventListener('click', () => { select(pos + 1); if (next.disabled) prev.focus(); });
  controls.hidden = false;
  select(0);
})();
