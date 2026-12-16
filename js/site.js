/* NEIT website behaviour. No dependencies.
   Runs on the multi-page site and on the single-page preview (pages held in <template data-page>). */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var main = doc.getElementById('main');
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SPARES_SERVICE = 'LTSA, maintenance & spare part solutions';

  /* ---------- Preview only: another language ----------
     The single-page preview holds every language: pages as <template data-page="de/about">, header and footer as
     <template data-chrome="de">. The language is the first part of the hash. It is set once, here, before anything
     binds to the header; changing it reloads the preview. */
  var pvLang = (function () {
    var m = /^#([a-z]{2})\//.exec(window.location.hash);
    return m && doc.querySelector('template[data-chrome="' + m[1] + '"]') ? m[1] : null;
  })();
  if (pvLang) {
    (function () {
      var tpl = doc.querySelector('template[data-chrome="' + pvLang + '"]');
      var fresh = tpl.content.cloneNode(true);
      ['a.skip', 'header.nav', 'footer.footer'].forEach(function (sel) {
        var old = doc.querySelector(sel), neu = fresh.querySelector(sel);
        if (old && neu) old.parentNode.replaceChild(neu, old);
      });
      root.lang = pvLang;
      root.dir = tpl.getAttribute('data-dir') || 'ltr';
      root.setAttribute('data-contact', '#' + pvLang + '/contact');
      window.NEIT_T = (window.NEIT_TS || {})[pvLang] || {};
    })();
  }
  var HOME = pvLang ? pvLang + '/home' : 'home';
  var T = window.NEIT_T || {};      /* the page's language: texts this script shows (set by the build on translated pages) */
  function t(s) { return Object.prototype.hasOwnProperty.call(T, s) ? T[s] : s; }

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function on(el, type, fn, opts) { if (el) el.addEventListener(type, fn, opts || false); }
  function byId(id) { return doc.getElementById(id); }
  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Choices a visitor makes on one page and needs on the next (platform, parts, service).
     Held in memory and, where the browser allows it, for the tab session. Nothing leaves the browser. */
  var store = (function () {
    var mem = {};
    return {
      get: function (k) {
        try {
          var v = window.sessionStorage.getItem('neit:' + k);
          if (v !== null) return JSON.parse(v);
        } catch (e) { /* storage unavailable */ }
        return mem[k];
      },
      set: function (k, v) {
        mem[k] = v;
        try { window.sessionStorage.setItem('neit:' + k, JSON.stringify(v)); } catch (e) { /* memory only */ }
      },
      del: function (k) {
        delete mem[k];
        try { window.sessionStorage.removeItem('neit:' + k); } catch (e) { /* memory only */ }
      }
    };
  })();

  /* Listeners and observers that belong to one page view (released when the preview swaps pages). */
  var cleanups = [];
  function runCleanups() {
    while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } }
  }

  function scrollToEl(target, instant) {
    target.scrollIntoView({ behavior: instant ? 'instant' : 'auto', block: 'start' });
    if (!target.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) target.setAttribute('tabindex', '-1');
    try { target.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }

  /* ---------- Mobile menu ---------- */
  var toggle = $('.nav__toggle');
  var menu = byId('menu');
  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    root.style.overflow = open ? 'hidden' : '';
  }
  on(toggle, 'click', function () { setMenu(toggle.getAttribute('aria-expanded') !== 'true'); });
  on(menu, 'click', function (e) { if (e.target.closest('a')) setMenu(false); });
  on(doc, 'keydown', function (e) {
    if (e.key === 'Escape' && toggle && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
  });
  if (window.matchMedia) {
    var wide = window.matchMedia('(min-width: 1081px)');
    var closeOnWide = function (e) { if (e.matches) setMenu(false); };
    if (wide.addEventListener) wide.addEventListener('change', closeOnWide); else if (wide.addListener) wide.addListener(closeOnWide);
  }

  /* ---------- Language menu ---------- */
  on(doc, 'click', function (e) {
    var open = $('details.lang[open]');
    if (open && !(e.target.closest && e.target.closest('details.lang'))) open.removeAttribute('open');
    var a = e.target.closest ? e.target.closest('a[data-lang]') : null;
    if (!a || !isPreviewDoc) return;
    /* preview: the same page in the chosen language, then a fresh start so header, footer and texts follow */
    e.preventDefault();
    var l = a.getAttribute('data-lang');
    var page = (window.location.hash.replace(/^#/, '') || 'home').replace(/^[a-z]{2}\//, '');
    window.location.hash = (l === 'en' ? '' : l + '/') + page;
    window.location.reload();
  }, true);
  on(doc, 'keydown', function (e) {
    var open = e.key === 'Escape' ? $('details.lang[open]') : null;
    if (open) { open.removeAttribute('open'); var s = $('summary', open); if (s) s.focus(); }
  });
  var isPreviewDoc = !!doc.querySelector('template[data-page]');

  /* ---------- Remember what a link says about the request ---------- */
  on(doc, 'click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    if (a.hasAttribute('data-platform')) store.set('platform', a.getAttribute('data-platform'));
    var toContact = /^(contact\.html|\/([a-z]{2}\/)?contact|#([a-z]{2}\/)?contact)$/.test(a.getAttribute('href'));
    var topic = toContact && a.closest('[data-interest]');      // the link itself, or the section it sits in
    if (topic) store.set('interest', topic.getAttribute('data-interest'));
    else if (toContact) store.del('interest');
  }, true);

  /* ---------- Statement that lights up word by word while it scrolls into view ---------- */
  function initStatement(ctx) {
    if (reduceMotion) return;
    $$('[data-statement]', ctx).forEach(function (node) {
      var i = 0;
      (function wrap(parent) {
        Array.prototype.slice.call(parent.childNodes).forEach(function (child) {
          if (child.nodeType === 3) {
            var frag = doc.createDocumentFragment();
            child.nodeValue.split(/(\s+)/).forEach(function (piece) {
              if (!piece) return;
              if (/^\s+$/.test(piece)) { frag.appendChild(doc.createTextNode(' ')); return; }
              var w = el('span', 'w', piece);
              w.style.setProperty('--i', i++);
              frag.appendChild(w);
            });
            parent.replaceChild(frag, child);
          } else if (child.nodeType === 1) {
            wrap(child);
          }
        });
      })(node);
      node.style.setProperty('--n', i + 3);
      node.classList.add('is-live');

      var ticking = false;
      function update() {
        ticking = false;
        var r = node.getBoundingClientRect();
        var vh = window.innerHeight || root.clientHeight;
        var p = (vh * 0.9 - r.top) / (vh * 0.3 + r.height * 0.8);
        node.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(3));
      }
      function request() { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } }
      window.addEventListener('scroll', request, { passive: true });
      window.addEventListener('resize', request);
      cleanups.push(function () {
        window.removeEventListener('scroll', request);
        window.removeEventListener('resize', request);
      });
      update();
    });
  }

  /* ---------- Section navigation: mark the section in view ---------- */
  function initLocalNav(ctx) {
    var nav = $('.localnav', ctx);
    if (!nav || !('IntersectionObserver' in window)) return;
    var links = {};
    $$('a[href^="#"]', nav).forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      if (byId(id)) links[id] = a;
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        Object.keys(links).forEach(function (id) { links[id].classList.toggle('is-active', id === entry.target.id); });
      });
    }, { rootMargin: '-30% 0px -65% 0px' });
    Object.keys(links).forEach(function (id) { io.observe(byId(id)); });
    cleanups.push(function () { io.disconnect(); });
  }

  /* ---------- Platform finder ---------- */
  function initFinder(ctx) {
    $$('[data-finder]', ctx).forEach(function (finder) {
      var chips = $$('button[data-model]', finder);
      var bar = $('.finder__bar', finder);
      var status = $('.finder__status', finder);
      var cta = $('[data-finder-cta]', finder);
      if (!bar || !status || !cta) return;
      bar.hidden = false;

      function paint(model) {
        chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-model') === model)); });
        status.textContent = '';
        if (model) {
          status.appendChild(doc.createTextNode(t('Selected platform: ')));
          status.appendChild(el('b', null, model));
          cta.textContent = t('Contact us about this platform');
        } else {
          status.textContent = t('Select your platform to add it to your request.');
          cta.textContent = t('Contact us');
        }
      }
      chips.forEach(function (c) {
        on(c, 'click', function () {
          var model = c.getAttribute('aria-pressed') === 'true' ? null : c.getAttribute('data-model');
          if (model) store.set('platform', model); else store.del('platform');
          paint(model);
        });
      });
      var saved = store.get('platform');
      paint(chips.some(function (c) { return c.getAttribute('data-model') === saved; }) ? saved : null);
    });
  }

  /* ---------- Spare parts: filter and selection ---------- */
  function initParts(ctx) {
    var sec = $('[data-parts]', ctx);
    if (!sec) return;
    var boxes = $$('input[name="parts"]', sec);
    var items = $$('[data-part]', sec);
    var groups = $$('[data-group]', sec);
    var families = $$('[data-family]', sec);
    var hint = $('[data-parts-hint]', sec);
    var filter = $('[data-filter]', sec);
    var input = byId('parts-filter');
    var count = $('[data-count]', sec);
    var empty = $('[data-empty]', sec);
    if (!input || !count || !empty) return;
    if (hint) hint.hidden = false;
    if (filter) filter.hidden = false;

    items.forEach(function (li) {
      var g = li.closest('[data-group]');
      var f = li.closest('[data-family]');
      li._search = (li.textContent + ' ' + (g ? $('h3', g).textContent : '') + ' ' + (f ? $('h2', f).textContent : '')).toLowerCase();
    });

    var saved = store.get('parts') || [];
    boxes.forEach(function (b) { b.checked = saved.indexOf(b.value) !== -1; });

    var tray = el('div', 'tray');
    tray.hidden = true;
    tray.setAttribute('role', 'region');
    tray.setAttribute('aria-label', t('Selected parts'));
    tray.innerHTML = '<span class="tray__count" aria-live="polite"></span>' +
      '<button type="button" class="tray__clear">' + t('Clear') + '</button>' +
      '<a class="btn btn--taupe btn--s" href="' + (root.getAttribute('data-contact') || 'contact.html') + '">' + t('Contact us') + '</a>';
    doc.body.appendChild(tray);
    cleanups.push(function () { if (tray.parentNode) tray.parentNode.removeChild(tray); });
    var trayCount = $('.tray__count', tray);

    function sync() {
      var selected = boxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; });
      if (selected.length) store.set('parts', selected); else store.del('parts');
      trayCount.textContent = selected.length + (selected.length === 1 ? t(' part') : t(' parts'));
      trayCount.appendChild(el('span', 'tray__long', t(' selected')));
      tray.hidden = selected.length === 0;
    }
    boxes.forEach(function (b) { on(b, 'change', sync); });
    on($('.tray__clear', tray), 'click', function () {
      boxes.forEach(function (b) { b.checked = false; });
      sync();
      input.focus();
    });
    on($('a', tray), 'click', function () { store.set('interest', SPARES_SERVICE); });
    sync();

    function applyFilter() {
      var terms = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      var shown = 0;
      items.forEach(function (li) {
        var ok = terms.every(function (q) { return li._search.indexOf(q) !== -1; });
        li.hidden = !ok;
        if (ok) shown++;
      });
      groups.concat(families).forEach(function (box) {
        box.hidden = !$$('[data-part]', box).some(function (li) { return !li.hidden; });
      });
      empty.hidden = shown !== 0;
      count.textContent = terms.length ? shown + ' of ' + items.length + ' parts' : items.length + ' parts';
    }
    on(input, 'input', applyFilter);
    applyFilter();
  }

  /* ---------- Request form ---------- */
  function selectByText(select, text) {
    if (!select || !text) return;
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === text || select.options[i].text === text) { select.selectedIndex = i; return; }      /* on translated pages the value keeps the English name */
    }
  }

  function initForm(ctx) {
    var form = $('[data-request]', ctx);
    if (!form) return;
    var preview = !!doc.querySelector('template[data-page]');      /* the single-page preview has no server behind it: it hands the request to the visitor's email program */
    var email = form.getAttribute('data-email');
    var partsField = byId('f-parts');
    var submit = $('[data-submit]', form);
    var hint = $('[data-hint]', form);
    var result = $('[data-result]', form);
    var f = {
      name: byId('f-name'), company: byId('f-company'), email: byId('f-email'), phone: byId('f-phone'),
      area: byId('f-area'), platform: byId('f-platform'), details: byId('f-msg')
    };

    var interest = store.get('interest');
    var parts = store.get('parts');
    selectByText(f.area, interest);
    selectByText(f.platform, store.get('platform'));
    if (parts && parts.length && !f.details.value) {
      f.details.value = 'Parts requested:\n' + parts.map(function (p) { return '- ' + p; }).join('\n') + '\n';
      if (!interest) selectByText(f.area, SPARES_SERVICE);
    }

    if (partsField) partsField.value = (parts && parts.length) ? parts.join('\n') : '';      /* the chosen parts travel with the request as their own field */
    form.noValidate = true;      /* messages come from validate() below; without JavaScript the browser checks the required fields itself */
    if (preview) {
      submit.textContent = t('Create email request');
      hint.textContent = t('This prepares an email to ') + email + t(' with your details. Nothing is sent until you send that email.');
    }

    function setError(input, message) {
      var id = input.id + '-error';
      var node = byId(id);
      if (message) {
        if (!node) { node = el('p', 'field__error'); node.id = id; input.parentNode.appendChild(node); }
        node.textContent = message;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', id);
      } else {
        if (node) node.parentNode.removeChild(node);
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    }

    function validate() {
      var first = null;
      var name = f.name.value.trim();
      var mail = f.email.value.trim();
      var mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail);
      setError(f.name, name ? '' : t('Enter your name.'));
      if (!name) first = f.name;
      setError(f.email, mailOk ? '' : (mail ? t('Enter a complete email address, for example name@company.com.') : t('Enter your business email.')));
      if (!mailOk && !first) first = f.email;
      if (first) first.focus();
      return !first;
    }
    on(f.name, 'input', function () { if (f.name.getAttribute('aria-invalid')) setError(f.name, f.name.value.trim() ? '' : t('Enter your name.')); });
    on(f.email, 'input', function () {
      if (f.email.getAttribute('aria-invalid') && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value.trim())) setError(f.email, '');
    });

    function values() {
      return {
        name: f.name.value.trim(), company: f.company.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(),
        area: f.area.value, platform: f.platform.value, details: f.details.value.trim()
      };
    }

    function compose(v) {
      var lines = ['Request a proposal', '', 'Name: ' + v.name];
      if (v.company) lines.push('Company: ' + v.company);
      lines.push('Business email: ' + v.email);
      if (v.phone) lines.push('Phone: ' + v.phone);
      if (v.area) lines.push('Area of interest: ' + v.area);
      if (v.platform) lines.push('Turbine platform: ' + v.platform);
      if (v.details) { lines.push(''); lines.push('Project details:'); lines.push(v.details); }
      return lines.join('\n');
    }

    function copyText(text, button, area) {
      var label = button.textContent;
      function done(ok) {
        button.textContent = ok ? t('Copied') : t('Select the text below and copy it');
        if (!ok) { area.focus(); area.select(); }
        window.setTimeout(function () { button.textContent = label; }, 2600);
      }
      function fallback() {
        var ok = false;
        try { area.focus(); area.select(); ok = doc.execCommand('copy'); } catch (e) { ok = false; }
        done(ok);
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
          return;
        }
      } catch (e) { /* use the fallback */ }
      fallback();
    }

    function showEmailHandOff(v, text, failed) {
      result.textContent = '';
      result.appendChild(el('h3', null, failed ? t('The request could not be sent') : t('Your request is ready to send')));
      result.appendChild(el('p', null, (failed ? t('Send it by email instead, from your own email account, to ') : t('Send it from your own email account to ')) + email + '.'));
      var actions = el('div', 'actions');
      var open = el('a', 'btn btn--ink', t('Open in email app'));
      open.href = 'mailto:' + email + '?subject=' + encodeURIComponent('Request for proposal' + (v.company ? ' - ' + v.company : '')) +
        '&body=' + encodeURIComponent(text.replace(/\n/g, '\r\n'));
      var copy = el('button', 'btn btn--line', t('Copy request text'));
      copy.type = 'button';
      var area = el('textarea');
      area.readOnly = true;
      area.setAttribute('aria-label', t('Request text'));
      area.value = text;
      area.rows = Math.min(18, text.split('\n').length + 1);
      on(copy, 'click', function () { copyText(text, copy, area); });
      actions.appendChild(open);
      actions.appendChild(copy);
      result.appendChild(actions);
      result.appendChild(area);
      result.hidden = false;
      result.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    }

    function showSent() {
      result.textContent = '';
      result.appendChild(el('h3', null, t('Request sent')));
      result.appendChild(el('p', null, t('Thank you. Your request has been sent to NEIT.')));
      result.hidden = false;
      form.reset();
      store.del('parts'); store.del('platform'); store.del('interest');
      result.scrollIntoView({ behavior: 'auto', block: 'nearest' });
    }

    function handleSubmit(e) {
      e.preventDefault();
      if (submit.disabled || !validate()) return;
      var v = values();
      var text = compose(v);
      if (preview) { showEmailHandOff(v, text, false); return; }
      if (!window.fetch || !window.URLSearchParams || !window.FormData) { form.submit(); return; }      /* old browser: the plain post, answered by the thank-you page */
      /* Own server (data-endpoint, e.g. send.php): it must answer {"ok":true}, so a host that only serves files never shows "sent".
         Netlify Forms (no data-endpoint): a urlencoded post to "/" that names its form. JSON is not accepted. */
      var endpoint = form.getAttribute('data-endpoint');
      var body = new URLSearchParams(new FormData(form));
      if (!endpoint && !body.has('form-name')) body.append('form-name', form.getAttribute('name'));
      var label = submit.textContent;
      function settle() {
        submit.disabled = false;
        submit.textContent = label;
        form.removeAttribute('aria-busy');
      }
      submit.disabled = true;
      submit.textContent = t('Sending request');
      form.setAttribute('aria-busy', 'true');
      window.fetch(endpoint || '/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': endpoint ? 'application/json' : '*/*' },
        body: body.toString()
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return endpoint ? res.json().then(function (j) { if (!j || j.ok !== true) throw new Error('not sent'); }) : null;
      }).then(function () {
        settle();
        showSent();
      }).catch(function () {      /* no connection, or the host did not take the post: nothing is lost, the visitor can send it by email */
        settle();
        showEmailHandOff(v, text, true);
      });
    }
    /* The button click is handled directly as well: a sandboxed preview frame can swallow the form's own submit event. */
    on(submit, 'click', handleSubmit);
    on(form, 'submit', handleSubmit);
  }

  /* ---------- Picture protection: no context menu and no drag on pictures and photo stages (a deterrent, not a lock) ---------- */
  var PROTECTED = 'img, picture, figure, .hero__bg, .stage, .cutout';
  function guardPictures(e) {
    var t = e.target;
    if (t && t.closest && t.closest(PROTECTED)) e.preventDefault();
  }
  doc.addEventListener('contextmenu', guardPictures);
  doc.addEventListener('dragstart', guardPictures);

  /* ---------- Home facts: each value rolls into place like a counter ---------- */
  function reelSequence(ch) {
    var code = ch.charCodeAt(0);
    var base = (code >= 48 && code <= 57) ? 48 : (code >= 65 && code <= 90) ? 65 : (code >= 97 && code <= 122) ? 97 : 0;
    if (!base) return [ch];
    var size = base === 48 ? 10 : 26;
    var out = [];
    for (var k = 6; k >= 0; k--) out.push(String.fromCharCode(base + ((code - base - k) % size + size) % size));
    return out;                                   /* six predecessors, then the real character */
  }

  /* Resolves once the web font for these characters is in, or will not come.
     The font stylesheet is loaded without blocking the page (see the page head), so it may still be on its way. */
  function fontsSettled(sampleEl, sampleText) {
    var link = doc.querySelector('link[data-font]');
    function loaded() {
      if (!doc.fonts) return Promise.resolve();
      var cs = window.getComputedStyle(sampleEl);
      var asked = doc.fonts.load ? doc.fonts.load(cs.fontWeight + ' 1em ' + cs.fontFamily, sampleText) : Promise.resolve();
      function ready() { return doc.fonts.ready; }
      return asked.then(ready, ready);
    }
    if (!link || link.media !== 'print') return loaded();
    return new Promise(function (resolve) {
      link.addEventListener('load', function () {
        window.requestAnimationFrame(function () { loaded().then(resolve, resolve); });
      });
      link.addEventListener('error', function () { resolve(); });
    });
  }

  function initFacts(ctx) {
    var list = $('[data-facts]', ctx);
    if (!list || reduceMotion) return;
    var items = $$('[data-roll]', list);
    var texts = items.map(function (dt) { return dt.textContent.trim(); });
    var started = false;
    var timers = [];
    var born = Date.now();
    list.classList.add('is-armed');   /* the script is alive: the stylesheet's timed fallback is no longer needed */

    function restore() {
      items.forEach(function (dt, n) { dt.textContent = texts[n]; });
      list.classList.add('is-done');
      list.classList.remove('is-playing');
    }

    function play() {
      list.classList.add('is-playing');
      var last = 0;
      items.forEach(function (dt, col) {
        var text = texts[col];
        /* Measure where the browser put each character (kerning and tracking included),
           so the reels land exactly where the plain text stands. */
        dt.textContent = text;
        var node = dt.firstChild;
        var range = doc.createRange();
        var edges = [];
        for (var c = 0; c < text.length; c++) {
          range.setStart(node, c);
          range.setEnd(node, c + 1);
          var rect = range.getBoundingClientRect();
          edges.push(rect.left);
          if (c === text.length - 1) edges.push(rect.right);
        }
        dt.textContent = '';
        dt.appendChild(el('span', 'vh', text));             /* what a screen reader hears */
        var box = el('span', 'roll');
        box.setAttribute('aria-hidden', 'true');
        dt.appendChild(box);
        text.split('').forEach(function (ch, n) {
          var reel = el('span', 'reel');
          var strip = el('span', 'reel__strip');
          var seq = reelSequence(ch);
          var delay = 180 + col * 120 + n * 70;
          reel.style.width = (edges[n + 1] - edges[n]) + 'px';
          seq.forEach(function (glyph) { strip.appendChild(el('span', null, glyph)); });
          strip.style.setProperty('--n', seq.length);
          strip.style.animationDelay = delay + 'ms';
          reel.appendChild(strip);
          box.appendChild(reel);
          last = Math.max(last, delay);
        });
      });
      timers.push(window.setTimeout(restore, last + 1500 + 200));   /* back to plain text once the reels have landed */
    }

    function start() {
      if (started) return;
      started = true;
      var settled = false;
      function go() {
        if (settled) return;
        settled = true;
        try { play(); } catch (err) { restore(); }          /* whatever happens, the values end up readable */
      }
      var wait = Math.max(0, 650 - (Date.now() - born));   /* on first load, let the headline go first */
      timers.push(window.setTimeout(function () {
        fontsSettled(items[0] || list, texts.join('') || list.textContent).then(go, go);
        timers.push(window.setTimeout(go, 900));           /* do not wait for a slow web font for long */
      }, wait));
    }

    var io = null;
    var heard = false;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (entries) {
        heard = true;
        if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); start(); }
      }, { rootMargin: '0px 0px -8% 0px' });
      io.observe(list);
      /* An observer always reports once after observe(). If it stays silent, do not leave the values hidden. */
      timers.push(window.setTimeout(function () { if (!heard) { io.disconnect(); start(); } }, 2000));
    } else {
      start();
    }
    cleanups.push(function () {
      if (io) io.disconnect();
      timers.forEach(function (id) { window.clearTimeout(id); });
    });
  }

  /* ---------- Photo stages further down the page: they open when they scroll into view ---------- */
  function initReveal(ctx) {
    var blocks = $$('[data-reveal]', ctx);
    if (!blocks.length || reduceMotion) return;
    var timers = [];
    var io = null;
    var heard = false;

    function show(block) {
      if (block.classList.contains('is-in')) return;
      var img = $('img', block);
      var shown = false;
      function go() {
        if (shown) return;
        shown = true;
        block.classList.add('is-in');
      }
      if (img && !(img.complete && img.naturalWidth > 0)) {
        /* open once the picture itself is there, but never keep the block closed for long */
        on(img, 'load', go);
        on(img, 'error', go);
        timers.push(window.setTimeout(go, 1500));
      } else {
        go();
      }
    }

    blocks.forEach(function (block) { block.classList.add('is-armed'); });   /* the script is alive: the stylesheet's timed fallback is no longer needed */
    if ('IntersectionObserver' in window) {
      /* Start when a good part of the block is in view: a third of it, or (for a block taller than the screen) half a screen of it.
         A share of the block, not a margin on the viewport: margins are ignored when the page runs inside a frame. */
      io = new IntersectionObserver(function (entries) {
        heard = true;
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          if (e.intersectionRatio >= 0.3 || e.intersectionRect.height >= window.innerHeight * 0.5) { io.unobserve(e.target); show(e.target); }
        });
      }, { threshold: [0.1, 0.2, 0.3] });
      blocks.forEach(function (block) { io.observe(block); });
      /* An observer always reports once after observe(). If it stays silent, do not leave anything hidden. */
      timers.push(window.setTimeout(function () { if (!heard) { io.disconnect(); blocks.forEach(show); } }, 2000));
    } else {
      blocks.forEach(show);
    }
    cleanups.push(function () {
      if (io) io.disconnect();
      timers.forEach(function (id) { window.clearTimeout(id); });
    });
  }


  /* ---------- Text below the hero: each block slides in on its own as it scrolls into view (client, 15 Dec 2026) ---------- */
  var TEXT_SEL = 'h2, h3, h4, p, li, dt, dd, figcaption, .btn, .more';
  var TEXT_SKIP = '.hero, .nav, .menu, .footer, .facts, .steps, .loc-list, .note-card, .localnav, [data-statement], [data-count], form, .marquee, .platforms__track';
  function initTextReveal(ctx) {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    var main = ctx;
    var items = $$(TEXT_SEL, main).filter(function (el) {
      if (el.closest(TEXT_SKIP)) return false;
      if (el.closest('details') && !el.closest('summary')) return false;      /* answers inside a closed question stay as they are */
      var up = el.parentElement && el.parentElement.closest(TEXT_SEL);          /* the outer block moves, not each piece inside it */
      return !(up && main.contains(up));
    });
    if (!items.length) return;
    var vh = window.innerHeight;
    items = items.filter(function (el) { return el.getBoundingClientRect().top > vh * 0.92; });   /* what is already on screen stays put */
    items.forEach(function (el) { el.classList.add('tr'); });
    var timers = [];
    var io = new IntersectionObserver(function (entries) {
      var n = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        if (e.intersectionRatio < 0.15 && e.intersectionRect.height < window.innerHeight * 0.15) return;   /* a tall block starts once a fair piece of it shows */
        io.unobserve(e.target);
        e.target.style.setProperty('--d', Math.min(n++, 6) * 0.09 + 's');   /* blocks that arrive together follow one another */
        e.target.classList.add('is-shown');
        settle(e.target);
      });
    }, { threshold: [0, 0.05, 0.15] });
    items.forEach(function (el) { io.observe(el); });
    /* once in place, the block gets its own styles back (buttons keep their hover transitions) */
    function settle(el) {
      var d = parseFloat(el.style.getPropertyValue('--d')) || 0;
      timers.push(window.setTimeout(function () { el.classList.remove('tr', 'is-shown'); el.style.removeProperty('--d'); }, (d + 1) * 1000));
    }
    function showAll() { items.forEach(function (el) { el.classList.add('is-shown'); }); }      /* never print hidden text */
    window.addEventListener('beforeprint', showAll);
    cleanups.push(function () {
      io.disconnect();
      window.removeEventListener('beforeprint', showAll);
      timers.forEach(function (id) { window.clearTimeout(id); });
    });
  }


  /* ---------- Button labels: wrapped once so that on desktop the text can grow a little under the pointer, like the terms in the home bar (client, 15 Dec 2026) ---------- */
  function initButtonLabels(ctx) {
    $$('.btn, .more', ctx).forEach(function (b) {
      if (b.querySelector(':scope > .btn__t')) return;
      var t = document.createElement('span');
      t.className = 'btn__t';
      while (b.firstChild) t.appendChild(b.firstChild);
      b.appendChild(t);
    });
  }

  function initPage(ctx) {
    initButtonLabels(ctx);
    initFacts(ctx);
    initReveal(ctx);
    initTextReveal(ctx);
    initStatement(ctx);
    initLocalNav(ctx);
    initFinder(ctx);
    initParts(ctx);
    initForm(ctx);
  }

  initButtonLabels(document);      /* header and footer buttons, which stay while pages change */

  /* ---------- Single-page preview: pages live in templates, the hash names the page ---------- */
  var templates = {};
  $$('template[data-page]').forEach(function (t) { templates[t.getAttribute('data-page')] = t; });
  var isPreview = Object.keys(templates).length > 0;
  var current = null;
  var pendingFrag = null;

  function routeFromHash() {
    var name = window.location.hash.replace(/^#/, '');
    return templates[name] ? name : null;
  }

  function markCurrent(name) {
    var parent = templates[name] ? templates[name].getAttribute('data-parent') : null;   /* a page outside the menu marks the menu item it belongs to */
    $$('.nav__links a, .menu a.menu__link, .nav__cta, .menu__cta').forEach(function (a) {
      var href = a.getAttribute('href');
      if (href === '#' + name && !a.hasAttribute('data-frag')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');      /* Services leads to a section of the home page: it is not the home page itself */
      a.classList.toggle('is-section', !!parent && href === '#' + parent);
    });
  }

  function swap(name, frag) {
    runCleanups();
    var tpl = templates[name];
    main.textContent = '';
    main.appendChild(tpl.content.cloneNode(true));
    current = name;
    root.classList.toggle('has-localnav', !!$('.localnav', main));
    markCurrent(name);
    initPage(main);
    var target = frag ? byId(frag) : null;
    /* Place the new page at once, and again on the next two frames: a smooth scroll that was
       still running on the previous page must not carry over. */
    function place() {
      if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    root.style.scrollBehavior = 'auto';
    place();
    window.requestAnimationFrame(function () {
      place();
      window.requestAnimationFrame(function () { place(); root.style.scrollBehavior = ''; });
    });
    var focusTarget = target || main;
    if (target && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    try { focusTarget.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }

  function render(name, frag) {
    current = name;                      /* set first so a late hashchange does not render twice */
    if (!reduceMotion && typeof doc.startViewTransition === 'function') {
      try {
        var done = false;
        var once = function () { if (!done) { done = true; swap(name, frag); } };
        var vt = doc.startViewTransition(once);
        window.setTimeout(once, 600);          /* never leave the old page up if the browser drops the transition */
        ['ready', 'finished', 'updateCallbackDone'].forEach(function (k) {
          if (vt && vt[k] && vt[k].catch) vt[k].catch(function () { /* a skipped transition is fine */ });
        });
        return;
      } catch (e) { /* fall through to a plain swap */ }
    }
    swap(name, frag);
  }

  if (isPreview && main) {
    on(doc, 'click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var name = a.getAttribute('href').slice(1);
      if (templates[name]) {
        e.preventDefault();
        var frag = a.getAttribute('data-frag');
        if (name === current) {
          if (frag && byId(frag)) scrollToEl(byId(frag)); else window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
          return;
        }
        pendingFrag = frag;
        window.location.hash = name;
        window.setTimeout(function () { if (current !== name) { render(name, pendingFrag); pendingFrag = null; } }, 80);
      } else if (name && byId(name)) {
        e.preventDefault();
        scrollToEl(byId(name));
      }
    });
    on(window, 'hashchange', function () {
      var name = routeFromHash() || HOME;
      if (name !== current) { render(name, pendingFrag); pendingFrag = null; }
    });
    var first = routeFromHash();
    if (first && first !== 'home') {
      render(first, null);
    } else {
      current = 'home';
      markCurrent('home');
      initPage(main);
    }
  } else {
    initPage(doc);
  }
})();
