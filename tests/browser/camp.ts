import '../../src/main';
import { reportBrowserResult } from './report-result';

const KEY = 'night-meadow-heroes';
const el = <T extends HTMLElement>(selector: string): T => {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error('Нет элемента ' + selector);
  return node;
};
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message);
}
const points = () => Number(el('#campPoints').dataset.points);
const mightLevel = () => Number(el('[data-talent="might"]').dataset.level);

try {
  if (!sessionStorage.getItem('camp-test-seeded')) {
    // Маг 3-го уровня (80 + 120 опыта) получает два очка талантов.
    localStorage.setItem(KEY, JSON.stringify({ mage: { xp: 200, talents: {}, cleared: [] } }));
    sessionStorage.setItem('camp-test-seeded', '1');
    location.reload();
  } else if (!sessionStorage.getItem('camp-test-spent')) {
    check(!document.querySelector<HTMLDialogElement>('#camp')!.open, 'Лагерь закрыт до нажатия');
    el('#characterB').click();
    check(el('.hero-overview').getClientRects().length > 0, 'Hero overview hidden');
    el('.inspect-hero').click();
    check(el<HTMLDialogElement>('.inspect-dialog').open,'Inspect opens');
    el('.inspect-dialog [aria-label="Rotate right"]').click();
    el('.inspect-dialog button').click();
    el('[data-page="Forge"]').click();
    check(!!el('.forge'),'Forge opens');
    el('[data-page="Legacy"]').click();
    check(!!el('.legacy-panel'),'Legacy opens');
    el('[data-page="Inventory"]').click();
    el('[data-page="Runes"]').click();
    const runes = document.querySelectorAll<HTMLButtonElement>('[data-rune="efficiency"]');
    check(runes.length===4 && !runes[1]!.disabled && runes[2]!.disabled,'Доступность рун на третьем ранге');
    runes[0]!.click();
    check(runes[0]!.getAttribute('aria-pressed')==='true','Выбор руны');
    el('[data-page="Talents"]').click();
    check(document.querySelector<HTMLDialogElement>('#camp')!.open, 'Лагерь открывается');
    check(points() === 2, 'У мага 3-го уровня два очка, а не ' + points());
    el('[data-talent="might"]').click();
    check(points() === 1 && mightLevel() === 1, 'Трата очка уменьшает счётчик и поднимает талант');
    check(JSON.parse(localStorage.getItem(KEY)!).mage.talents.might === 1, 'Талант записан в хранилище');
    sessionStorage.setItem('camp-test-spent', '1');
    localStorage.setItem('night-meadow-equipment-v1', JSON.stringify({
      owned:['briar','halo'],equipped:{mage:{crown:'briar'}},
    }));
    location.reload();
  } else {
    el('#characterB').click();
    el('[data-page="Runes"]').click();
    check(el('[data-rune="efficiency"]').getAttribute('aria-pressed')==='true','Руна не сохранилась');
    el('[data-page="Inventory"]').click();
    const stored=localStorage.getItem('night-meadow-equipment-v1');
    el('[data-preview="halo"]').click();
    check(!!document.querySelector('.gear-compare .gain') && !!document.querySelector('.gear-compare .loss'),'Нет сравнения');
    check(stored===localStorage.getItem('night-meadow-equipment-v1'),'Примерка изменила комплект');
    check(el('[data-item="halo"]').textContent==='Replace','Нет кнопки замены');
    const portrait=()=>el<HTMLCanvasElement>('.camp-portrait').toDataURL();
    const before=portrait();
    el('[data-item="halo"]').click();
    check(portrait()!==before,'Портрет не обновился');
    check(el('[data-item="halo"]').textContent==='Remove','Нет кнопки снятия после замены');
    el('[data-page="Talents"]').click();
    check(points() === 1, 'Очко осталось потраченным после перезагрузки');
    check(mightLevel() === 1, 'Талант сохранился после перезагрузки');
    el('#campReset').click();
    check(points() === 2 && mightLevel() === 0, 'Сброс возвращает очки');
    await reportBrowserResult();
  }
} catch (error) {
  await reportBrowserResult(error);
}
