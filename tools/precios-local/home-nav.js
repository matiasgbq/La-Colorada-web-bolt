const nav = document.querySelector('.central-nav');
function activePage() {
  const key = ['#lookup', '#counter-order'].includes(location.hash) ? 'new' : 'orders';
  for (const link of nav.querySelectorAll('a')) {
    if (link.dataset.page === key) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
}
activePage();
window.addEventListener('hashchange', activePage);

// Keep a draft at the counter intact while looking something up. Never persist customer data.
nav.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || link.pathname === location.pathname) return;
  const draft = document.querySelector('#order-items li') ||
    Array.from(document.querySelectorAll('.order-customer input, .order-customer select')).some(input => input.value);
  if (draft) {
    link.target = '_blank';
    link.rel = 'noopener';
  } else link.removeAttribute('target');
});
