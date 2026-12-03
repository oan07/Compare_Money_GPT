const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, options = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (url.origin === location.origin) {
    const headers = new Headers(options.headers || {});
    headers.set('X-CSRF-Token', window.APP_CSRF);
    options = {...options, headers};
  }
  const response = await nativeFetch(input, options);
  if (url.origin === location.origin && response.status === 401) location.replace('login.php');
  return response;
};
async function logout() {
  const response = await fetch('logout.php', {method:'POST'});
  if (!response.ok) return;
  for (const key of Object.keys(localStorage)) if (key.startsWith('cb_')) localStorage.removeItem(key);
  sessionStorage.clear(); location.replace('login.php');
}
