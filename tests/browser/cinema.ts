import '../../src/main';
import { SoundPlayer } from '../../src/audio/sound';
import { reportBrowserResult } from './report-result';

const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
function check(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

try {
  const calls: boolean[] = [];
  const original = SoundPlayer.prototype.setEnabled;
  SoundPlayer.prototype.setEnabled = function(enabled) {
    calls.push(enabled);
    original.call(this, enabled);
  };
  let plays = 0;
  HTMLVideoElement.prototype.play = async () => { plays++; };
  const gallery = document.querySelector<HTMLDialogElement>('#gallery')!;
  const player = document.querySelector<HTMLDialogElement>('#screening')!;
  function verify(id: string, language?: string) {
    const video = player.querySelector('video')!;
    check(player.open && video.controls && !video.autoplay, 'Expected manual player');
    check(video.getAttribute('src') === './cinema/' + id + '.mp4', id);
    check(video.getAttribute('poster') === './cinema/' + id + '.jpg', 'Poster ' + id);
    const track = video.querySelector('track');
    check(language ? track?.srclang === language && track.default &&
      track.getAttribute('src') === './cinema/' + id + '.vtt' : !track, 'Subtitles ' + id);
    check(calls.at(-1) === false, 'Game sound still on');
    check(player.scrollWidth <= player.clientWidth, 'Player overflow');
    return video;
  }
  await new Promise(resolve => requestAnimationFrame(resolve));
  check(!performance.getEntriesByType('resource').some(r => r.name.includes('/cinema/'))
    && !document.querySelector('#gallery img, video'), 'Early media load');
  const watch = button('#watchTrailer');
  watch.focus();
  watch.click();
  const trailer = verify('trailer-en', 'en');
  button('#screening button').click();
  check(!player.open && !trailer.hasAttribute('src') && document.activeElement === watch, 'Skip');
  check(calls.at(-1) === true, 'Sound was not restored');
  button('#cinematics').click();
  check(gallery.open && gallery.scrollWidth <= gallery.clientWidth && plays === 1, 'Gallery');
  button('#trailers button:last-child').click();
  verify('trailer-ru', 'ru').dispatchEvent(new Event('ended'));
  check(gallery.open && !player.open, 'Return to gallery');
  const films = gallery.querySelectorAll<HTMLButtonElement>('#films button');
  check(films.length === 5, 'Missing hero films');
  for (const film of films) {
    const id = film.querySelector('img')!.src.split('/').pop()!.split('.')[0]!;
    film.click();
    verify(id);
    player.dispatchEvent(new Event('cancel', { cancelable: true }));
    check(!player.open && gallery.open, 'Cancel ' + id);
  }
  button('#gallery header button').click();
  const sovereign = '#heroes [data-id="sovereign"]';
  button(sovereign).focus();
  button(sovereign).click();
  check(document.activeElement === button(sovereign), 'Lost hero focus');
  check(!player.open && plays === 7, 'Hero selection started playback');
  button('#sndB').click();
  button('#heroFilm').click();
  verify('sovereign').dispatchEvent(new Event('error'));
  check(!player.querySelector('p')!.hidden, 'Missing error message');
  button('#screening button').click();
  check(!player.open && calls.at(-1) === false, 'Changed muted preference');
  await reportBrowserResult();
} catch (error) {
  await reportBrowserResult(error);
}
