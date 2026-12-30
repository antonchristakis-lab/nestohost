(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__NESTOHOST_WIDGET_LOADED__) return;
  window.__NESTOHOST_WIDGET_LOADED__ = true;

  var script = document.currentScript;
  if (!script) {
    var scripts = document.getElementsByTagName('script');
    for (var i = scripts.length - 1; i >= 0; i--) {
      if (scripts[i].src && scripts[i].src.indexOf('embed.js') !== -1) {
        script = scripts[i];
        break;
      }
    }
  }

  var hotelSlug = script ? (script.getAttribute('data-hotel') || '').trim() : '';
  if (!hotelSlug) {
    console.warn('[NestoHost Widget] Missing data-hotel attribute on embed.js script tag.');
    return;
  }

  var accentColor = (script && script.getAttribute('data-color')) || '#9D174D';
  var lang = (script && script.getAttribute('data-lang')) || '';
  var origin = '';
  try {
    origin = new URL(script.src, window.location.href).origin;
  } catch (e) {
    origin = window.location.origin;
  }

  var widgetUrl =
    origin +
    '/widget/' +
    encodeURIComponent(hotelSlug) +
    (lang ? '?lang=' + encodeURIComponent(lang) : '');

  var style = document.createElement('style');
  style.textContent =
    '.nh-widget-bubble{position:fixed;right:20px;bottom:20px;width:60px;height:60px;border-radius:9999px;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.35);z-index:2147483646;transition:transform .18s ease,box-shadow .18s ease;padding:0;}' +
    '.nh-widget-bubble:hover{transform:scale(1.06);box-shadow:0 14px 32px rgba(0,0,0,.42);}' +
    '.nh-widget-modal{position:fixed;right:20px;bottom:92px;width:400px;height:620px;max-width:calc(100vw - 24px);max-height:calc(100vh - 116px);border-radius:16px;overflow:hidden;border:1px solid #242433;background:#0B0B0F;box-shadow:0 20px 50px rgba(0,0,0,.55);z-index:2147483647;display:none;flex-direction:column;}' +
    '.nh-widget-modal.nh-open{display:flex;}' +
    '.nh-widget-iframe{width:100%;height:100%;border:0;display:block;background:#0B0B0F;}' +
    '@media (max-width:640px){.nh-widget-modal{right:12px;left:12px;bottom:84px;width:auto;height:calc(100vh - 104px);max-width:none;border-radius:14px;}.nh-widget-bubble{right:16px;bottom:16px;width:54px;height:54px;}}';
  document.head.appendChild(style);

  var chatSvg =
    '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
  var closeSvg =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

  var modal = document.createElement('div');
  modal.className = 'nh-widget-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', 'Hotel AI Concierge');

  var iframe = document.createElement('iframe');
  iframe.className = 'nh-widget-iframe';
  iframe.title = 'Hotel AI Concierge';
  iframe.setAttribute('allow', 'clipboard-write');
  modal.appendChild(iframe);

  var button = document.createElement('button');
  button.type = 'button';
  button.className = 'nh-widget-bubble';
  button.style.backgroundColor = accentColor;
  button.setAttribute('aria-label', 'Open Hotel AI Chat');
  button.innerHTML = chatSvg;

  var isOpen = false;
  var iframeLoaded = false;

  function setOpen(next) {
    isOpen = next;
    if (isOpen) {
      if (!iframeLoaded) {
        iframe.src = widgetUrl;
        iframeLoaded = true;
      }
      modal.classList.add('nh-open');
      button.innerHTML = closeSvg;
      button.setAttribute('aria-label', 'Close Hotel AI Chat');
    } else {
      modal.classList.remove('nh-open');
      button.innerHTML = chatSvg;
      button.setAttribute('aria-label', 'Open Hotel AI Chat');
    }
  }

  button.addEventListener('click', function () {
    setOpen(!isOpen);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && isOpen) {
      setOpen(false);
    }
  });

  function mount() {
    document.body.appendChild(modal);
    document.body.appendChild(button);
  }

  if (document.body) {
    mount();
  } else {
    document.addEventListener('DOMContentLoaded', mount);
  }
})();
