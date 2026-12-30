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
  const gallery = document.querySelector<HTMLDialogElement>('#more')!;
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
    && !document.querySelector('video'), 'Early media load');
  check(!button('#cinematics') && !button('#startO #watchTrailer'), 'Duplicate video action');
  button('#moreB').click();
  check(gallery.open, 'More did not open');
  button('#achievementsB').click();
  check(!!document.querySelector('.achievements-dialog[open]') &&
    document.querySelectorAll('.achievements-list > article').length === 3, 'Expected three next goals');
  button('.achievements-dialog header button').click();
  check(gallery.open, 'Closing goals should return to More');
  const watch = button('#watchTrailer');
  watch.focus();
  watch.click();
  const trailer = verify('trailer-en', 'en');
  button('#screening button').click();
  check(!player.open && !trailer.hasAttribute('src') && document.activeElement === watch, 'Skip');
  check(calls.at(-1) === true, 'Sound was not restored');
  document.querySelector<HTMLSelectElement>('#trailerLanguage')!.value = 'ru';
  watch.click();
  verify('trailer-ru', 'ru').dispatchEvent(new Event('ended'));
  check(gallery.open && !player.open, 'Return to More');
  button('#more header button').click();
  const sovereign = '#heroes [data-id="sovereign"]';
  button(sovereign).focus();
  button(sovereign).click();
  check(document.activeElement === button(sovereign), 'Lost hero focus');
  check(!player.open && plays === 2, 'Hero selection started playback');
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
