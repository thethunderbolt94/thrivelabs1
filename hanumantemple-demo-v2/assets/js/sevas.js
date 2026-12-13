/* Sevas page: turns the request form into a ready-written email.
   There is no server; the visitor's own email app sends it. */
(function () {
  var form = document.getElementById('seva-form');
  if (!form) return;

  var TO = 'info@yogahanuman.org';
  var name = form.elements.name;
  var seva = form.elements.seva;

  function showError(field, message) {
    var out = document.getElementById(field.id + '-err');
    field.setAttribute('aria-invalid', 'true');
    out.textContent = message;
  }
  function clearError(field) {
    var out = document.getElementById(field.id + '-err');
    field.removeAttribute('aria-invalid');
    out.textContent = '';
  }
  function readableDate(iso) {
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  name.addEventListener('input', function () { if (name.value.trim()) clearError(name); });
  seva.addEventListener('change', function () { if (seva.value) clearError(seva); });

  /* ---------- one tap from any seva to the form ---------- */
  // Each seva and priest service on the page is a link to #request carrying data-seva (the option's exact text)
  // and, for priest services, data-where="home". Without this script the links still jump to the form.
  var where = form.elements.where;
  var card = form.closest('.request__card') || form;
  var chosen = document.querySelector('[data-seva-chosen]');
  var chosenName = document.querySelector('[data-seva-chosen-name]');
  var chosenWhere = document.querySelector('[data-seva-chosen-where]');
  var announce = document.querySelector('[data-seva-announce]');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HOME = 1, TEMPLE = 0;   // positions of the two options in #sv-where

  function findOption(text) {
    for (var i = 0; i < seva.options.length; i++) if (seva.options[i].text === text) return seva.options[i];
    return null;
  }
  var used = false;   // the panel only appears once a tap or the address has made a choice
  function showChoice(fresh) {
    if (!chosen) return;
    if (fresh) used = true;
    var opt = seva.options[seva.selectedIndex];
    var atHome = where.selectedIndex === HOME;
    if (!used || (!seva.value && !atHome)) { chosen.hidden = true; return; }
    chosenName.textContent = seva.value ? opt.text : 'A pooja at your home';
    chosenWhere.textContent = !seva.value ? 'Choose which one under "Which seva".'
      : atHome ? 'At your home. The temple will confirm.' : 'At the temple';
    chosen.hidden = false;
    if (fresh && !reduced) {   // a short arrival so the eye finds it; restart it on every tap
      chosen.classList.remove('is-new'); void chosen.offsetWidth; chosen.classList.add('is-new');
    }
  }
  // Returns true when the name matched an option. An unknown name leaves "Choose a seva".
  function choose(text, atHome) {
    var opt = findOption(text);
    if (!opt) return false;
    seva.value = opt.value;
    where.selectedIndex = atHome ? HOME : TEMPLE;
    clearError(seva);
    showChoice(true);
    if (announce) announce.textContent = 'Chosen: ' + opt.text + ', ' + (atHome ? 'at your home' : 'at the temple') + '.';
    return true;
  }
  function goToForm(smooth) {
    // scroll-margin on the card and the page's scroll-padding keep it clear of the sticky header
    card.scrollIntoView({ block: 'start', behavior: smooth && !reduced ? 'smooth' : 'auto' });
  }

  seva.addEventListener('change', function () { showChoice(false); });
  where.addEventListener('change', function () { showChoice(false); });
  var change = document.querySelector('[data-seva-change]');
  if (change) change.addEventListener('click', function () { seva.focus(); });

  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[data-seva]');
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var atHome = link.getAttribute('data-where') === 'home';
    if (!choose(link.getAttribute('data-seva'), atHome)) return;   // let the plain #request jump happen
    e.preventDefault();
    goToForm(true);
    // focus inside the tap itself, or phones will not open the keyboard; preventScroll keeps the smooth scroll
    try { name.focus({ preventScroll: true }); } catch (err) { name.focus(); }
    if (history.pushState) {   // Back returns to the list; a reload keeps the choice
      var q = '?seva=' + encodeURIComponent(link.getAttribute('data-seva')) + (atHome ? '&where=home' : '');
      try { history.pushState(null, '', location.pathname + q + '#request'); } catch (err) {}
    }
  });

  /* ---------- arriving with a choice: sevas/?seva=Vehicle%20Pooja#request or ?where=home ---------- */
  var params = null;
  try { params = new URLSearchParams(location.search); } catch (err) {}
  if (params && (params.get('seva') || params.get('where'))) {
    var homeAsked = params.get('where') === 'home';
    if (!(params.get('seva') && choose(params.get('seva'), homeAsked)) && homeAsked) {
      where.selectedIndex = HOME;   // "Pooja at home" from the home page: the place is known, the seva is not
      showChoice(true);
    }
    var moved = false;   // once the visitor moves the page themself, leave it alone (as site.js does)
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) {
      window.addEventListener(t, function () { moved = true; }, { passive: true, once: true });
    });
    // site.js re-jumps to the #request section when the page has loaded; this runs after it and moves
    // the last few lines down to the form card itself, so on a phone the form is what shows first.
    var land = function () {
      if (moved) return;
      goToForm(false);
      try { name.focus({ preventScroll: true }); } catch (err) {}
    };
    if (document.readyState === 'complete') land();
    else window.addEventListener('load', function () { setTimeout(land, 0); });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var first = null;

    if (!name.value.trim()) { showError(name, 'Please tell us your name.'); first = first || name; }
    else clearError(name);
    if (!seva.value) { showError(seva, 'Please choose a seva, or "Not sure, please advise".'); first = first || seva; }
    else clearError(seva);

    if (first) { first.focus(); return; }

    var f = form.elements;
    var lines = [
      'Namaste,',
      '',
      'I would like to request a seva.',
      '',
      'Name: ' + f.name.value.trim(),
      'Phone: ' + (f.phone.value.trim() || 'not given'),
      'Seva: ' + f.seva.value,
      'Where: ' + f.where.value,
      'Preferred date: ' + (f.date.value ? readableDate(f.date.value) : 'no preference'),
    ];
    var notes = f.notes.value.trim();
    if (notes) lines.push('', 'Anything else:', notes);
    lines.push('', 'Thank you.', f.name.value.trim());

    var subject = 'Seva request: ' + f.seva.value;
    var body = lines.join('\r\n');
    window.location.href = 'mailto:' + TO +
      '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(body);

    // Not everyone has an email app set up: say what should have happened and offer the text.
    var status = document.querySelector('[data-seva-status]');
    if (status) {
      status.textContent = '';
      status.appendChild(document.createTextNode('Your email app should now open with the request written out. If nothing opens, copy the request and send it to ' + TO + '. '));
      var copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'textbtn';
      copy.textContent = 'Copy the request';
      copy.addEventListener('click', function () {
        var done = function (ok) { copy.textContent = ok ? 'Copied' : 'Copying did not work'; };
        var text = subject + '\r\n\r\n' + body;
        var oldWay = function () {   // in-app browsers (WhatsApp, Instagram) often have no clipboard API
          var ta = document.createElement('textarea'), ok = false;
          ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          document.body.removeChild(ta); done(ok);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, oldWay);
        else oldWay();
      });
      status.appendChild(copy);
      status.hidden = false;
    }
  });
})();
