export function addPrivacyLink(settings: HTMLDialogElement): void {
  const link = document.createElement('a');
  link.href = './privacy/index.html';
  link.textContent = 'Privacy Policy';
  link.className = 'privacy-link';
  settings.querySelector('.go')!.before(link);
  link.addEventListener('click', event => {
    event.preventDefault();
    const dialog = document.createElement('dialog');
    dialog.className = 'settings privacy-reader';
    dialog.setAttribute('aria-label', 'Privacy Policy');
    const page = document.createElement('iframe');
    page.title = 'Night Meadow privacy policy';
    page.src = link.href;
    const close = document.createElement('button');
    close.textContent = 'Back to Settings';
    close.className = 'snd';
    close.onclick = () => dialog.close();
    dialog.append(page, close);
    document.body.append(dialog);
    dialog.addEventListener('close', () => { dialog.remove(); link.focus(); }, { once: true });
    dialog.showModal();
  });
}
