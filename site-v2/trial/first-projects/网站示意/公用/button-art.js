(() => {
  const config = window.PAGE_APPEARANCE;
  function decorate(control, [file, , w, h]) {
    const image = new Image();
    image.alt = '';
    if (w && h) { image.width = w; image.height = h; image.style.aspectRatio = `${w}/${h}`; }
    const show = () => image.decode().then(() => {
      if (!w && control.matches('.pill--art')) control.style.aspectRatio = `${image.naturalWidth}/${image.naturalHeight}`;
      control.classList.add('has-button-art');
      queuePictureLoads();
    }, () => {});
    image.addEventListener('load', show);
    image.dataset.buttonSrc = buttonAsset(file);
    control.prepend(image);
  }
  for (const control of document.querySelectorAll('#pictures .pill--art')) {
    decorate(control, config.buttonArt[control.textContent.trim()]);
  }
  for (const control of document.querySelectorAll('#pictures .more.art')) decorate(control, config.detailArt);
})();
