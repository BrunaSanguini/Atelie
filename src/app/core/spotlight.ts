/** Leva a tela até um item e destaca por alguns segundos (chegada pela busca) */
export function spotlight(selector: string): void {
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const on = { outline: '2px solid #E3B7BE', outlineOffset: '3px' };
    el.animate(
      [on, { ...on, offset: 0.75 }, { outline: '2px solid #E3B7BE00', outlineOffset: '3px' }],
      2600,
    );
  }, 120);
}
