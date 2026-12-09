// One wording for "you can't do that here". Every LKCMedSoc app uses it so people always get the same next step:
// ask your group leader to give you access in Records, with a link to the Records Access screen.
// The master copy is shared/access-hint.js; run `node tools/sync-shared.mjs` to copy it into every site.
//   LKCAccess.text                  the sentence, for toasts and plain messages
//   LKCAccess.add(message)          'You cannot do that.' -> 'You cannot do that. Ask your group leader ...'
//   LKCAccess.url(bodyName?)        link to the Records Access screen (for that body when its name is given)
//   LKCAccess.el({ body, here, cls }) a paragraph with the sentence and the link; returns null when `here` is true,
//                                   because someone already on the Access screen does not need to be sent to it
(function () {
  'use strict';
  var BASE = 'https://records.lkcmedsoc.com/';
  var TEXT = 'Ask your group leader to give you access in Records.';
  function url(body) { return BASE + '#/access' + (body ? '/' + encodeURIComponent(body) : ''); }
  function add(message) {
    var m = String(message || '').trim();
    return (m ? m + ' ' : '') + TEXT;
  }
  function el(opts) {
    opts = opts || {};
    if (opts.here) return null;
    var p = document.createElement('p');
    p.className = (opts.cls || 'muted') + ' access-hint';
    p.appendChild(document.createTextNode(TEXT + ' '));
    var a = document.createElement('a');
    a.href = url(opts.body);
    a.textContent = 'Open the Access screen';
    if (location.hostname.indexOf('records.') !== 0 && location.hostname !== 'localhost') { a.target = '_blank'; a.rel = 'noopener'; }
    p.appendChild(a);
    return p;
  }
  window.LKCAccess = { text: TEXT, add: add, url: url, el: el };
})();
