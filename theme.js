(() => {
  'use strict';
  const key = 'arbolado-theme';
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const valid = value => value === 'dark' || value === 'light';
  let choice;
  try { choice = localStorage.getItem(key); } catch { /* Storage can be unavailable. */ }
  const current = () => valid(choice) ? choice : preference.matches ? 'dark' : 'light';
  function apply() {
    const theme = current();
    document.documentElement.dataset.theme = theme;
    const button = document.getElementById('theme-toggle');
    if (button) button.setAttribute('aria-pressed', String(theme === 'dark'));
    window.dispatchEvent(new CustomEvent('arbolado-theme', { detail: theme }));
  }
  apply();
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('theme-toggle');
    if (!button) return;
    button.addEventListener('click', () => {
      choice = current() === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, choice); } catch { /* Retain the choice for this page. */ }
      apply();
    });
    button.setAttribute('aria-pressed', String(current() === 'dark'));
    button.hidden = false;
  });
  preference.addEventListener('change', () => { if (!valid(choice)) apply(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) {
      choice = event.newValue;
      apply();
    }
  });
})();
