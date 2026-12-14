/* Sevas page: every seva is one tap from the request form, and the form sends the request to the temple
   (through a small Google Apps Script, see the end of this file), then says it has been received. */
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
  // "Pooja at home" on the home page arrives on this option; the visitor then says which pooja
  var ANY = 'Pooja at home (tell us which)';
  var quick = document.querySelector('[data-seva-quick]');
  var picks = quick ? [].slice.call(quick.querySelectorAll('[data-seva-pick]')) : [];
  var notesField = form.elements.notes;
  var notesHint = document.getElementById('sv-notes-hint');

  // Names match loosely, so ?seva=vehicle%20pooja or VEHICLE+POOJA still find "Vehicle Pooja".
  function norm(s) { return String(s).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function findOption(text) {
    var want = norm(text);
    for (var i = 0; i < seva.options.length; i++) {
      var o = seva.options[i];
      if (o.value && norm(o.text) === want) return o;
    }
    return null;
  }
  // Where a seva is done follows its group in the list, as the links on this page do.
  function placeOf(opt) {
    var group = opt && opt.parentNode && opt.parentNode.label;
    return group === 'Priest services' ? HOME : group === 'At the temple' ? TEMPLE : -1;
  }
  // The name shown in the panel and written in the email
  function nameOf(opt, atHome) {
    if (opt.text === ANY) return atHome ? 'Pooja at home' : 'A pooja';
    return opt.text;
  }
  function isPick(text) {
    for (var i = 0; i < picks.length; i++) if (picks[i].getAttribute('data-seva-pick') === text) return true;
    return false;
  }
  function say(text) { if (announce) announce.textContent = text; }

  var used = false;     // the panel only appears once a tap or the address has made a choice
  var picking = false;  // the quick picks stay while the choice is "Pooja at home" or one of them
  // Draws the panel from the two menus. motion: 'arrive' (the panel comes in), 'swap' (only the name changes), '' (still)
  function showChoice(motion) {
    if (!chosen) return;
    var opt = seva.options[seva.selectedIndex];
    var atHome = where.selectedIndex === HOME;
    var any = opt.text === ANY;
    if (any) picking = true;
    else if (!seva.value || !isPick(opt.text)) picking = false;
    if (notesHint) {   // the message asks which pooja only while nobody has said
      notesHint.hidden = !any;
      if (any) notesField.setAttribute('aria-describedby', notesHint.id);
      else notesField.removeAttribute('aria-describedby');
    }
    if (!used || (!seva.value && !atHome)) { chosen.hidden = true; return; }
    chosenName.textContent = seva.value ? nameOf(opt, atHome) : 'A pooja at your home';
    chosenWhere.textContent = !seva.value ? 'Choose which one under "Which seva".'
      : atHome ? 'At your home. The temple will confirm.' : 'At the temple';
    if (quick) {
      quick.hidden = !picking;
      picks.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-seva-pick') === seva.value ? 'true' : 'false'); });
    }
    chosen.hidden = false;
    if (reduced || !motion) return;
    // a short arrival so the eye finds it, restarted on every tap; a quick pick only changes the name under the finger
    chosen.classList.remove('is-new', 'is-swap'); void chosen.offsetWidth;
    chosen.classList.add(motion === 'swap' ? 'is-swap' : 'is-new');
  }
  // Says the choice as it now stands, so the live region never holds an older one
  function sayChosen() {
    var opt = seva.options[seva.selectedIndex];
    var atHome = where.selectedIndex === HOME;
    if (!seva.value) say('No seva chosen yet' + (atHome ? ', at your home.' : '.'));
    else if (opt.text === ANY) say('Chosen: ' + (atHome ? 'a pooja at your home' : 'a pooja') + '. Choose which pooja at the top of the form, or write it under "Anything else".');
    else say('Chosen: ' + opt.text + ', ' + (atHome ? 'at your home' : 'at the temple') + '.');
  }
  /* ---------- the choice lands ---------- */
  // Whatever sets the form (a tap on a seva, a quick pick, Back or Forward, the address) lights "Which seva" once in
  // gold, and "Where" too when it changed (sevas.css, "the choice lands"); the chosen name in the panel lights with
  // "Which seva", since on a small phone, or with the keyboard up, the menus can be below the screen. The light waits
  // until the page has come to rest, so it is seen on arrival rather than scrolled past, and two settings close
  // together light once. It moves no focus and says nothing: the panel and the live region already do that.
  var toLight = [], lighting = false, landing = false;
  function light(fields) {
    var rows = fields.map(function (f) { return f.closest('.field-row'); });
    if (chosen && fields.indexOf(seva) > -1) rows.push(chosen);
    rows.forEach(function (row) { if (row && toLight.indexOf(row) < 0) toLight.push(row); });
    if (lighting || !toLight.length || !window.requestAnimationFrame) return;
    lighting = true;
    var y = null, since = 0, ready = 0;
    var watch = function (t) {
      // at rest: the page has loaded (and, from an address, moved down to the form), then has not moved for a moment;
      // if it never stops moving, the light comes anyway after three seconds
      if (landing || document.readyState !== 'complete') ready = 0; else if (!ready) ready = t;
      if (!ready || window.scrollY !== y) { y = window.scrollY; since = t; }
      if (!ready || (t - since < 140 && t - ready < 3000)) { requestAnimationFrame(watch); return; }
      lighting = false;
      toLight.splice(0).forEach(function (row) {
        row.classList.remove('is-lit'); void row.offsetWidth;   // a second arrival starts the light again
        row.classList.add('is-lit');
        clearTimeout(row.litTimer);
        row.litTimer = setTimeout(function () { row.classList.remove('is-lit'); }, 2400);
      });
    };
    requestAnimationFrame(watch);
  }

  // Sets the form to a seva and a place. Returns false for a name that is not in the list.
  function choose(text, atHome, motion) {
    var opt = findOption(text);
    if (!opt) return false;
    var was = where.selectedIndex;
    seva.value = opt.value;
    where.selectedIndex = atHome ? HOME : TEMPLE;
    clearError(seva);
    used = true;
    showChoice(motion);
    sayChosen();
    light(where.selectedIndex === was ? [seva] : [seva, where]);
    return true;
  }
  // The form may still be waiting for its entrance down the page (site.js, data-reveal) when a tap sends the visitor
  // to it: it is put in place at once, so the page lands exactly on it and the light on the menus is the arrival.
  function showForm() {
    var waiting = [].slice.call(document.querySelectorAll('#request [data-reveal]'));
    waiting.forEach(function (el) { el.style.transition = 'none'; el.classList.add('is-in'); });
    if (waiting.length) void card.offsetWidth;
    waiting.forEach(function (el) { el.style.transition = ''; });
  }
  function goToForm(smooth) {
    showForm();
    // scroll-margin on the card and the page's scroll-padding keep it clear of the sticky header
    card.scrollIntoView({ block: 'start', behavior: smooth && !reduced ? 'smooth' : 'auto' });
  }

  /* ---------- the address holds the choice ---------- */
  // ?seva=<the option> with &where=home, or &where=temple for a priest service at the temple. ?where=home alone
  // (the home page's "Pooja at home") is "Pooja at home (tell us which)". A tap on the list adds a history step;
  // quick picks and choices by hand rewrite the current one. So a reload, Back and Forward show what the address says.
  function addressFor() {
    var opt = seva.options[seva.selectedIndex], home = where.selectedIndex === HOME, q = '';
    if (seva.value) q = '?seva=' + encodeURIComponent(opt.text) + (home ? '&where=home' : placeOf(opt) === HOME ? '&where=temple' : '');
    else if (home) q = '?seva=&where=home';
    return location.pathname + q + '#request';
  }
  function remember() {
    try { history.replaceState(history.state, '', addressFor()); } catch (err) {}
  }
  // What the address asks for: { opt, home }, or null for nothing chosen
  function wanted() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (err) { return null; }
    var text = params.get('seva'), place = params.get('where');
    var opt = text ? findOption(text) : null;
    if (!opt && place === 'home' && text !== '') opt = findOption(ANY);   // ?where=home, or a name we do not know, at home
    var home = place === 'home' || (place !== 'temple' && placeOf(opt) === HOME);
    return opt || home ? { opt: opt, home: home } : null;
  }
  function apply(w, motion) {
    if (w && w.opt) { choose(w.opt.text, w.home, motion); return; }
    seva.value = '';
    where.selectedIndex = w && w.home ? HOME : TEMPLE;
    clearError(seva);
    if (w) used = true;
    showChoice(motion);
    if (w) sayChosen(); else say('');
  }
  function matches(w) {
    return where.selectedIndex === (w && w.home ? HOME : TEMPLE) && seva.value === (w && w.opt ? w.opt.value : '');
  }
  // Back and Forward between choices, or a page brought back whose menus the browser restored on its own:
  // line the form and the panel up with the address again.
  function fromHistory() {
    var w = wanted();
    if (matches(w)) showChoice(''); else apply(w, '');
  }
  window.addEventListener('popstate', fromHistory);
  window.addEventListener('pageshow', fromHistory);

  /* ---------- choosing by hand ---------- */
  // "Where" follows the seva (temple sevas at the temple, priest services at home) until the visitor sets
  // "Where" themself. "Pooja at home" always means at home.
  var whereSet = false;
  seva.addEventListener('change', function () {
    var opt = seva.options[seva.selectedIndex];
    var any = opt.text === ANY;
    var place = placeOf(opt), was = where.selectedIndex;
    if (place > -1 && (any || !whereSet)) where.selectedIndex = place;
    if (where.selectedIndex !== was) light([where]);   // "Where" moved by itself: show it
    var opening = any && (!chosen || chosen.hidden);
    if (any) used = true;   // "Pooja at home" brings the panel with its quick picks
    showChoice(opening ? 'arrive' : '');
    sayChosen();
    remember();
    if (any) {   // the panel sits above the form; if it is off the top of the screen, bring it into view
      var head = document.querySelector('[data-top]');
      if (chosen && !chosen.hidden && chosen.getBoundingClientRect().top < (head ? head.getBoundingClientRect().bottom : 0)) goToForm(true);
    }
  });
  where.addEventListener('change', function () { whereSet = true; showChoice(''); sayChosen(); remember(); });
  var change = document.querySelector('[data-seva-change]');
  if (change) change.addEventListener('click', function () {
    seva.focus();
    // open the list straight away where the browser allows it, so "Change" is one tap
    try { if (seva.showPicker) seva.showPicker(); } catch (err) {}
  });

  // Quick picks: one tap chooses that pooja, keeps "At my home", and leaves the page where it is.
  // Tapping the chosen one again goes back to "tell us which". Only poojas in the list are offered.
  picks.forEach(function (b) {
    var text = b.getAttribute('data-seva-pick');
    if (placeOf(findOption(text)) !== HOME) { b.parentNode.hidden = true; return; }
    b.addEventListener('click', function () {
      choose(b.getAttribute('aria-pressed') === 'true' ? ANY : text, true, 'swap');
      remember();
    });
  });

  /* ---------- one tap from any seva on the page ---------- */
  document.addEventListener('click', function (e) {
    var link = e.target.closest && e.target.closest('a[data-seva]');
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!choose(link.getAttribute('data-seva'), link.getAttribute('data-where') === 'home', 'arrive')) return;   // let the plain #request jump happen
    e.preventDefault();
    goToForm(true);
    // focus inside the tap itself, or phones will not open the keyboard; preventScroll keeps the smooth scroll
    try { name.focus({ preventScroll: true }); } catch (err) { name.focus(); }
    try { history.pushState(null, '', addressFor()); } catch (err) {}   // Back returns to the list; a reload keeps the choice
  });

  /* ---------- arriving with a choice: sevas/?seva=Vehicle%20Pooja#request or ?where=home ---------- */
  var params = null;
  try { params = new URLSearchParams(location.search); } catch (err) {}
  if (params && (params.get('seva') || params.get('where'))) {
    landing = true;   // the light waits for the move down to the form, below
    apply(wanted(), 'arrive');
    showForm();
    var moved = false;   // once the visitor moves the page themself, leave it alone (as site.js does)
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (t) {
      window.addEventListener(t, function () { moved = true; }, { passive: true, once: true });
    });
    // site.js re-jumps to the #request section when the page has loaded; this runs after it and moves
    // the last few lines down to the form card itself, so on a phone the form is what shows first.
    var land = function () {
      landing = false;
      if (moved) return;
      goToForm(false);
      // "Pooja at home": the next step is which pooja, so start on the panel (Tab goes to the picks, then the name)
      var target = seva.value === ANY && chosen && !chosen.hidden ? chosen : name;
      if (target === chosen) chosen.setAttribute('tabindex', '-1');
      try { target.focus({ preventScroll: true }); } catch (err) {}
    };
    if (document.readyState === 'complete') land();
    else window.addEventListener('load', function () { setTimeout(land, 0); });
  }

  /* ---------- sending: the request goes to the temple by itself ---------- */
  // The form posts to a small Google Apps Script (tools/seva-requests.gs, address in build.py as seva_endpoint)
  // that saves the request in a sheet and emails it to the temple. The page then says it has been received and
  // that the temple will reach out. If the address is empty the form opens the visitor's own email app instead
  // (the way it worked before), and if sending fails the visitor is offered that way, the copy, and the phone.
  var phone = form.elements.phone;
  var email = form.elements.email;
  var extra = form.elements.extra;   // a field people never see; a form-filling robot fills it in
  var send = form.querySelector('[data-seva-send]');
  var status = document.querySelector('[data-seva-status]');
  var note = form.querySelector('[data-seva-note]');
  var sent = document.querySelector('[data-seva-sent]');
  var sending = false;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function endpoint() {
    var url = (form.getAttribute('data-endpoint') || '').trim();
    return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) ? url : '';
  }
  // Without an address to send to, the button and the note say what happens instead
  if (!endpoint()) {
    send.textContent = 'Open my email with this request';
    if (note) note.firstChild.nodeValue = 'Your email app opens with the request written out. Nothing is sent until you press send there. To talk it through instead, call ';
  }

  function phoneProblem() {
    var digits = phone.value.replace(/\D/g, '');
    if (!digits) return 'Please give a phone number, so the temple can reach you.';
    if (digits.length < 7 || digits.length > 15) return 'Please check the phone number.';
    return '';
  }
  phone.addEventListener('input', function () { if (!phoneProblem()) clearError(phone); });
  email.addEventListener('input', function () { if (!email.value.trim() || EMAIL.test(email.value.trim())) clearError(email); });

  // The request, written out: the email the temple receives (and what "Copy the request" copies)
  function request() {
    var f = form.elements;
    var notes = f.notes.value.trim();
    var opt = seva.options[seva.selectedIndex];
    var atHome = where.selectedIndex === HOME;
    var any = opt.text === ANY;   // "Pooja at home": which pooja is in the message, or the temple advises
    var sevaName = nameOf(opt, atHome);
    var lines = [
      'Namaste,',
      '',
      any ? (atHome ? 'I would like a priest from the temple to perform a pooja at my home.' : 'I would like to request a pooja.')
        : 'I would like to request a seva.',
      '',
      'Name: ' + f.name.value.trim(),
      'Phone: ' + f.phone.value.trim(),
      'Email: ' + (f.email.value.trim() || 'not given'),
      'Seva: ' + sevaName + (any ? (notes ? ' (which pooja is in my note below)' : ' (please advise which pooja)') : ''),
      'Where: ' + f.where.value,
      'Preferred date: ' + (f.date.value ? readableDate(f.date.value) : 'no preference'),
    ];
    if (notes) lines.push('', any ? 'Which pooja, and anything else:' : 'Anything else:', notes);
    lines.push('', 'Thank you.', f.name.value.trim());
    return {
      sevaName: sevaName, notes: notes,
      date: f.date.value ? readableDate(f.date.value) : '',
      subject: 'Seva request: ' + sevaName,
      body: lines.join('\r\n')
    };
  }

  function openMail(req) {
    window.location.href = 'mailto:' + TO + '?subject=' + encodeURIComponent(req.subject) + '&body=' + encodeURIComponent(req.body);
  }
  function copyButton(req) {
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'textbtn';
    copy.textContent = 'Copy the request';
    copy.addEventListener('click', function () {
      var done = function (ok) { copy.textContent = ok ? 'Copied' : 'Copying did not work'; };
      var text = req.subject + '\r\n\r\n' + req.body;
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
    return copy;
  }
  // the line under the button (not say(), above, which speaks the chosen seva to screen readers)
  function tell(parts) {
    if (!status) return;
    status.textContent = '';
    parts.forEach(function (p) { status.appendChild(typeof p === 'string' ? document.createTextNode(p) : p); });
    status.hidden = false;
  }
  function telLink() {
    var a = document.createElement('a');
    var tel = document.querySelector('.reach a[href^="tel:"]');
    a.className = 'link';
    a.href = tel ? tel.getAttribute('href') : 'tel:+17787801914';
    a.textContent = tel ? tel.textContent : '+1 778-780-1914';
    return a;
  }

  function busy(on) {
    sending = on;
    send.setAttribute('aria-disabled', on ? 'true' : 'false');
    send.classList.toggle('is-busy', on);
    send.textContent = on ? 'Sending…' : 'Send request';
  }

  // Received: the form gives way to the answer, which lights up once and takes the focus
  var chosenWas = true;
  function showSent(req) {
    sent.querySelector('[data-sent="name"]').textContent = form.elements.name.value.trim();
    sent.querySelector('[data-sent="seva"]').textContent = req.sevaName;
    sent.querySelector('[data-sent="phone"]').textContent = phone.value.trim();
    if (status) { status.hidden = true; status.textContent = ''; }
    chosenWas = chosen ? chosen.hidden : true;
    if (chosen) chosen.hidden = true;
    form.hidden = true;
    sent.hidden = false;
    sent.classList.remove('is-lit');
    void sent.offsetWidth;
    sent.classList.add('is-lit');
    var top = card.getBoundingClientRect().top;
    var head = document.querySelector('[data-top]');
    var below = head ? head.getBoundingClientRect().bottom : 0;
    if (top < below || top > window.innerHeight * .6) {
      var y = window.scrollY + top - below - 16;
      try { window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' }); } catch (e) { window.scrollTo(0, y); }
    }
    var title = sent.querySelector('[data-seva-sent-title]');
    try { title.focus({ preventScroll: true }); } catch (e) { title.focus(); }
    if (window.SYHT && window.SYHT.haptic) window.SYHT.haptic('bell');
  }
  sent.querySelector('[data-seva-again]').addEventListener('click', function () {
    sent.hidden = true;
    sent.classList.remove('is-lit');
    form.hidden = false;
    if (chosen) chosen.hidden = chosenWas;
    try { seva.focus({ preventScroll: true }); } catch (e) { seva.focus(); }
  });

  function failed(req) {
    tell(['Your request could not be sent just now. Please call the temple on ', telLink(), ', or send it from your own email. ',
      (function () {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'textbtn';
        b.textContent = 'Open my email with this request';
        b.addEventListener('click', function () { openMail(req); });
        return b;
      })(), ' ', copyButton(req)]);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    var first = null;

    if (!name.value.trim()) { showError(name, 'Please tell us your name.'); first = first || name; }
    else clearError(name);
    var pp = phoneProblem();
    if (pp) { showError(phone, pp); first = first || phone; }
    else clearError(phone);
    var em = email.value.trim();
    if (em && !EMAIL.test(em)) { showError(email, 'Please check the email address, or leave it empty.'); first = first || email; }
    else clearError(email);
    if (!seva.value) { showError(seva, 'Please choose a seva, or "Not sure, please advise".'); first = first || seva; }
    else clearError(seva);

    if (first) { first.focus(); return; }

    var req = request();
    var url = endpoint();

    if (!url) {
      // No address to send to: the visitor's own email app, as before
      openMail(req);
      tell(['Your email app should now open with the request written out. If nothing opens, copy the request and send it to ' + TO + '. ', copyButton(req)]);
      return;
    }

    busy(true);
    if (status) status.hidden = true;
    var data = new URLSearchParams();
    data.set('name', name.value.trim());
    data.set('phone', phone.value.trim());
    data.set('email', em);
    data.set('seva', req.sevaName);
    data.set('where', where.value);
    data.set('date', req.date);
    data.set('notes', req.notes);
    data.set('subject', req.subject);
    data.set('message', req.body);
    data.set('page', location.href.split('#')[0]);
    data.set('extra', extra ? extra.value : '');
    var stop = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (stop) stop.abort(); }, 20000);
    // A URLSearchParams body is a plain form post: no preflight, and Google's answer can be read
    fetch(url, { method: 'POST', body: data, credentials: 'omit', redirect: 'follow', signal: stop ? stop.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error('seva: ' + r.status); return r.json(); })
      .then(function (j) { if (!j || j.ok !== true) throw new Error('seva: not sent'); return j; })
      .then(function () { clearTimeout(timer); busy(false); showSent(req); },
        function () { clearTimeout(timer); busy(false); failed(req); });
  });
})();
