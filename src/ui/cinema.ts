import { HEROES, type HeroId } from '../core/campaign';
import type { SoundPlayer } from '../audio/sound';
import './cinema.css';

interface Film {
  id: HeroId | 'trailer-en' | 'trailer-ru';
  name: string;
  language?: string;
}

const english: Film = { id: 'trailer-en', name: 'English', language: 'en' };
const russian: Film = { id: 'trailer-ru', name: 'Russian', language: 'ru' };
const base = (film: Film) => './cinema/' + film.id;

export function setupCinema(sound: Pick<SoundPlayer, 'enabled' | 'setEnabled'>) {
  const gallery = document.querySelector<HTMLDialogElement>('#gallery')!;
  const player = document.querySelector<HTMLDialogElement>('#screening')!;
  const projector = player.querySelector('#projector')!;
  const title = player.querySelector('h2')!;
  const skip = player.querySelector('button')!;
  const status = player.querySelector('p')!;
  const heroButton = document.querySelector<HTMLButtonElement>('#heroFilm')!;

  for (const dialog of [gallery, player]) {
    // Стрелки и пробел остаются у штатных элементов управления видео.
    dialog.addEventListener('keydown', event => event.stopPropagation());
  }

  function play(film: Film) {
    if (player.open) return;
    const video = document.createElement('video');
    title.textContent = film.language ? 'Trailer · ' + film.name : film.name;
    video.setAttribute('aria-label', title.textContent);
    video.controls = true;
    video.playsInline = true;
    video.preload = 'none';
    video.poster = base(film) + '.jpg';
    if (film.language) {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = film.name;
      track.srclang = film.language;
      track.default = true;
      track.src = base(film) + '.vtt';
      video.append(track);
    }
    skip.textContent = 'Skip';
    status.hidden = true;
    projector.replaceChildren(video);
    player.showModal();
    const previousSound = sound.enabled;
    sound.setEnabled(false);

    function release() {
      if (!video.isConnected) return;
      video.pause();
      video.removeAttribute('src');
      video.replaceChildren();
      video.load();
      video.remove();
      sound.setEnabled(previousSound);
    }
    function finish() {
      release();
      player.close();
    }
    function unavailable() {
      if (!video.isConnected) return;
      status.textContent = 'This film is unavailable. Please try again later.';
      release();
      status.hidden = false;
      skip.textContent = 'Close';
    }
    skip.onclick = finish;
    player.oncancel = finish;
    player.onclose = () => { if (!player.open) release(); };
    video.onended = () => { if (video.isConnected) finish(); };
    video.onerror = unavailable;
    video.src = base(film) + '.mp4';
    void video.play().catch(error => {
      if (error?.name === 'NotAllowedError' && video.isConnected) {
        status.textContent = 'Press Play in the video controls to begin.';
        status.hidden = false;
        video.onplaying = () => { status.hidden = true; };
      } else unavailable();
    });
  }

  function card(film: Film) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    const poster = document.createElement('img');
    poster.alt = '';
    poster.loading = 'lazy';
    poster.onerror = () => poster.remove();
    poster.src = base(film) + '.jpg';
    const label = document.createElement('span');
    label.textContent = film.name;
    button.append(poster, label);
    button.onclick = () => play(film);
    return button;
  }

  document.getElementById('watchTrailer')!.onclick = () => play(english);
  document.getElementById('cinematics')!.onclick = () => {
    const trailers = gallery.querySelector('#trailers')!;
    if (!trailers.childElementCount) {
      trailers.append(card(english), card(russian));
      gallery.querySelector('#films')!.append(...HEROES.map(card));
    }
    gallery.showModal();
  };
  gallery.querySelector('button')!.onclick = () => gallery.close();

  return {
    get open() { return gallery.open || player.open; },
    selectHero(id: HeroId) {
      const hero = HEROES.find(item => item.id === id)!;
      heroButton.textContent = 'Watch ' + hero.name + ' film';
      heroButton.onclick = () => play(hero);
    },
  };
}
