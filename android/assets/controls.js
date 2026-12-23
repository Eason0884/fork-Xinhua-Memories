(() => {
  if (window.project99Android) return;
  const offline = document.documentElement.dataset.edition === 'archive';
  const send = action => { location.href = 'project99-app://' + action; };
  const share = document.getElementById('shareSite');
  if (share) {
    const switcher = document.createElement('button');
    switcher.className = 'musicLink';
    switcher.type = 'button';
    switcher.textContent = offline ? '返回在线版' : '打开离线回忆录';
    switcher.onclick = () => send(offline ? 'online' : 'reader');
    share.before(switcher);
  }
  document.addEventListener('click', event => {
    const el = event.target.closest('#shareSite,#visitorAccount,#loginInline,#openLive,[data-act="wall-post"]');
    if (!el) return;
    const command = el.id === 'shareSite' ? 'share' : offline ? 'online'
      : ['visitorAccount','loginInline'].includes(el.id) ? 'signin' : null;
    if (!command) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    send(command);
  }, true);
  window.project99Android = {
    back() {
      const dialog = document.querySelector('dialog[open]');
      if (dialog) { dialog.close(); return true; }
      if (!location.hash || location.hash === '#home') return false;
      const parent = document.querySelector('#book a.back');
      location.replace(parent ? parent.hash : '#home');
      return true;
    }
  };
})();
