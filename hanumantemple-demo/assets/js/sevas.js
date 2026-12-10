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
