// Made by finance-videos/blog-theme/wealth-frame.mjs from the blog's theme. Do not edit here.
(function () {
  var side = document.querySelector('.side'), find = document.querySelector('[data-find]');
  if (find) find.addEventListener('click', function () {
    var open = side.classList.toggle('finding');
    find.setAttribute('aria-expanded', open);
    if (open) { window.scrollTo(0, 0); side.querySelector('input').focus(); }
  });
  // The chosen topic is scrolled into view in the row of tabs on a phone.
  var on = document.querySelector('.places .placeOn'), row = document.querySelector('.places');
  if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - 16;

  var post = document.querySelector('.post');
  if (!post) return;
  function box(name, tag) { var e = document.createElement(tag || 'div'); e.className = name; return e; }
  var main = box('main'), aside = box('aside'), toc = box('toc', 'nav'), card = null, n = 0, lead = null;
  toc.setAttribute('aria-label', 'On this page');
  toc.innerHTML = '<b>On this page</b>';
  Array.prototype.slice.call(post.childNodes).forEach(function (el) {
    if (el.nodeType !== 1) { if (el.nodeType === 3 && el.nodeValue.trim()) (card || main).appendChild(el); else post.removeChild(el); return; }
    var frame = el.querySelector('iframe');
    if (frame) {
      var tall = /177/.test(el.innerHTML), v = box('video' + (tall ? ' tall' : ''));
      v.appendChild(el);
      (tall ? aside : main).appendChild(v);
      card = null;
    } else if (el.tagName === 'H2') {
      card = box('card' + (/question/i.test(el.textContent) ? ' faq' : ''), 'section');
      el.id = el.id || 'part-' + (++n);
      var a = document.createElement('a');
      a.href = '#' + el.id; a.textContent = el.textContent;
      toc.appendChild(a);
      card.appendChild(el);
      main.appendChild(card);
    } else if (el.tagName === 'P' && el.children.length === 1 && el.firstElementChild.tagName === 'SMALL') {
      el.className = 'note';
      main.appendChild(el);
      card = null;
    } else if (card) card.appendChild(el);
    else {
      if (!lead) main.appendChild(lead = box('lead'));
      lead.appendChild(el);
    }
  });
  Array.prototype.forEach.call(main.querySelectorAll('table'), function (t) {
    var s = box('scroll');
    t.parentNode.insertBefore(s, t);
    s.appendChild(t);
    if (t.rows[0].cells.length > 3) { t.className += ' wideTable'; s.tabIndex = 0; s.setAttribute('role', 'region'); s.setAttribute('aria-label', 'Table'); }
    // A table with sentences wraps its text; on a phone each row is stacked under its first cell.
    var rows = Array.prototype.slice.call(t.rows, 1);
    if (rows.some(function (r) { return Array.prototype.some.call(r.cells, function (c, i) { return i && c.textContent.length > 40; }); })) {
      t.className += ' textTable';
      rows.forEach(function (r) { Array.prototype.forEach.call(r.cells, function (c, i) { if (i) c.setAttribute('data-label', t.rows[0].cells[i].textContent); }); });
    }
    var last = t.rows[t.rows.length - 1];
    if (t.rows.length > 1 && last.cells[0].tagName === 'TH') last.className = 'total';
  });
  if (n > 1) aside.appendChild(toc);
  post.appendChild(main);
  if (aside.children.length) { post.appendChild(aside); post.classList.add('split'); post.parentNode.classList.add('postWrap'); }
})();

// Tells the app the height of the post, and which post of the blog was clicked.
(function () {
  var article = document.querySelector('article');
  function tell() { parent.postMessage({ blogHeight: Math.ceil(article.getBoundingClientRect().height) + 2 }, '*'); }
  new ResizeObserver(tell).observe(article);
  tell();
  document.addEventListener('click', function (event) {
    var link = event.target.closest('a');
    if (link && /^https?:\/\/(?:rupeekanakku-in|rupeebasics)\.blogspot\.com\//.test(link.href)) { event.preventDefault(); parent.postMessage({ blogOpen: link.href.replace(/^http:/, 'https:') }, '*'); }
  });
})();
