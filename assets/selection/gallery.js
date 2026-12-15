// A selected gift keeps its own photo snapshot. Legacy entries may only contain one image.
const GiftGallery = (() => {
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  function strip(g) {
    const photos = g.image
      ? [g.image, ...(g.extraImages || [])].filter(Boolean).slice(0, 3)
      : typeof Selection !== 'undefined' && typeof Selection.images === 'function'
        ? Selection.images(g)
        : [];
    return `<div class="gift-film" data-name="${escape(g.name)}">${photos.map((src, i) => `<button type="button" class="gift-frame" aria-label="放大查看第 ${i + 1} 张赠品图"><img src="${escape(src)}" alt="${escape(g.name)} · ${i === 0 ? '主图' : '附图 ' + i}"></button>`).join('')}</div>`;
  }
  function open(photos, index = 0, title = '赠品图片') {
    if (!photos.length) return;
    const box = document.createElement('dialog');
    box.className = 'gift-zoom';
    box.setAttribute('aria-label', '赠品图片预览');
    box.innerHTML = `<div class="zoom-head"><strong>${escape(title || '赠品图片')}</strong><span aria-live="polite"></span><button type="button" aria-label="关闭预览">×</button></div><div class="zoom-stage"><button type="button" aria-label="上一张">‹</button><img alt="赠品大图"><button type="button" aria-label="下一张">›</button></div><div class="zoom-thumbs">${photos.map((p, i) => `<button type="button" aria-label="第 ${i + 1} 张" data-zoom="${i}"><img src="${escape(p)}" alt=""></button>`).join('')}</div>`;
    const show = (n) => {
      index = (n + photos.length) % photos.length;
      box.querySelector('.zoom-stage img').src = photos[index];
      box.querySelector('.zoom-head span').textContent =
        `${index + 1} / ${photos.length}${index === 0 ? ' · 主图' : ''}`;
      box
        .querySelectorAll('[data-zoom]')
        .forEach((el, i) => el.setAttribute('aria-pressed', String(i === index)));
    };
    box.querySelector('.zoom-head button').onclick = () => box.close();
    box.querySelectorAll('.zoom-stage button').forEach((el, i) => {
      el.hidden = photos.length === 1;
      el.onclick = () => show(index + (i ? 1 : -1));
    });
    box.querySelector('.zoom-thumbs').hidden = photos.length === 1;
    box.querySelectorAll('[data-zoom]').forEach((el, i) => (el.onclick = () => show(i)));
    box.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        show(index + (e.key === 'ArrowLeft' ? -1 : 1));
      }
    };
    box.onclose = () => box.remove();
    document.body.append(box);
    show(index);
    box.showModal();
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.gift-frame');
    if (!btn) return;
    const group = btn.closest('.gift-film');
    open(
      [...group.querySelectorAll('img')].map((img) => img.src),
      [...group.children].indexOf(btn),
      group.dataset.name,
    );
  });
  return { strip, open };
})();
