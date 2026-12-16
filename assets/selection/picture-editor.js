// Reuse the same three image slots in the gift library and the activity confirmation form.
const GiftPictures = (() => {
  async function image(file, limit = 900) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024)
      throw Error('请使用 2 MB 以内的 JPG、PNG 或 WebP 图片');
    const img = await createImageBitmap(file),
      scale = Math.min(1, limit / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    return canvas.toDataURL('image/jpeg', 0.88);
  }
  function editor(dialog, saveButton, error, limit = 800, onRender) {
    const $ = (selector) => dialog.querySelector(selector);
    const esc = (src) => src.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    // Changes are kept inside the editor until the form is saved. The first image is the cover.
    const grid = $('#pictureGrid'),
      fileInput = $('#imageFile'),
      replaceInput = $('#replaceFile'),
      picError = $('#pictureError');
    let pictures = [],
      initialGift,
      editSession = 0,
      inspecting = false,
      busy = false,
      replaceAt = -1;
    function initPictures(g, view) {
      ++editSession;
      initialGift = g;
      inspecting = view;
      fileInput.disabled = replaceInput.disabled = view;
      busy = false;
      replaceAt = -1;
      pictures = Selection.images(g);
      picError.textContent = '';
      fileInput.value = replaceInput.value = '';
      $('#pictureHelp').hidden = view;
      saveButton.disabled = false;
      renderPictures();
    }
    function renderPictures() {
      $('#pictureCount').textContent = `${pictures.length} / 3 张${busy ? ' · 正在处理图片…' : ''}`;
      grid.innerHTML = Array.from({ length: inspecting ? pictures.length : 3 }, (_, i) => {
        const src = pictures[i],
          title = i === 0 ? '主图' : '附图 ' + i;
        if (!src)
          return `<button type="button" class="photo-add" data-pic="add" aria-label="添加${title}" ${busy ? 'disabled' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="M4 17l5-5 3 3 4-5 5 6"/></svg><strong>＋ ${i ? '添加附图' : '上传主图'}</strong><small>${i ? '选填' : '必填，可多选'}</small></button>`;
        const cover = i === 0 ? '<span>主图</span>' : '';
        const actions = inspecting ? '' : `<div class="pic-actions">
          ${i ? '<button type="button" data-pic="main">设为主图</button>' : ''}
          <button type="button" data-pic="replace">替换</button>
          <button type="button" data-pic="remove">移除</button>
        </div>`;
        return `<div class="photo-cell" data-idx="${i}" role="group" aria-label="${title}">
          <button type="button" aria-label="预览${title}" data-pic="zoom"><img src="${esc(src)}" alt="${title}">${cover}</button>
          ${actions}
        </div>`;
      }).join('');
      if (busy) grid.querySelectorAll('button').forEach((el) => (el.disabled = true));
      onRender?.(pictures, busy);
    }
    grid.onclick = (e) => {
      const button = e.target.closest('button[data-pic]');
      if (!button || busy) return;
      const i = Number(button.closest('[data-idx]')?.dataset.idx),
        action = button.dataset.pic;
      if (action === 'zoom') return GiftGallery.open(pictures, i, $('input[name=name]').value);
      if (inspecting) return;
      picError.textContent = '';
      if (action === 'add') return fileInput.click();
      if (action === 'replace') {
        replaceAt = i;
        return replaceInput.click();
      }
      if (action === 'remove') pictures.splice(i, 1);
      if (action === 'main') pictures.unshift(...pictures.splice(i, 1));
      renderPictures();
    };
    async function selectImages(e) {
      const input = e.target,
        files = [...input.files],
        token = editSession,
        replace = input === replaceInput;
      input.value = '';
      if (!files.length || inspecting || busy) return;
      if (replace ? files.length !== 1 : files.length + pictures.length > 3) {
        picError.textContent = `每款最多上传 3 张，当前已有 ${pictures.length} 张。请重新选择或替换现有图片。`;
        return;
      }
      picError.textContent = '';
      busy = true;
      saveButton.disabled = true;
      renderPictures();
      try {
        const results = await Promise.all(files.map((f) => image(f, limit)));
        if (token !== editSession) return;
        if (replace) pictures.splice(replaceAt, 1, results[0]);
        else pictures.push(...results);
        error.textContent = '';
      } catch {
        if (token === editSession)
          picError.textContent = '本次选择的图片未添加。请使用有效的 JPG、PNG 或 WebP，每张不超过 2 MB。';
      } finally {
        if (token === editSession) {
          busy = false;
          saveButton.disabled = false;
          renderPictures();
        }
      }
    }
    fileInput.onchange = replaceInput.onchange = selectImages;
    dialog.addEventListener('close', () => {
      editSession++;
      pictures = [];
      grid.innerHTML = '';
    });
    function getPictures() {
      if (busy || inspecting) return null;
      if (!pictures.length) {
        picError.textContent = '请至少上传 1 张赠品图片作为主图';
        $('#giftPictures').scrollIntoView({ block: 'center' });
        grid.querySelector('button')?.focus();
        return null;
      }
      const [first, ...extraImages] = pictures;
      return {
        image: initialGift.photo && demoPhotos[initialGift.photo] === first ? undefined : first,
        extraImages,
      };
    }

    return { initPictures, getPictures };
  }
  return { image, editor };
})();
