/* Cartão do Assis Vigia para o painel do Home Assistant. type: custom:assis-vigia-card */
const VG_EN = {'Últimas detecções': 'Latest detections', 'Grade': 'Grid', 'Faixa que desliza': 'Sliding strip', 'Título': 'Title', 'Formato': 'Layout', 'Colunas': 'Columns', 'Quantidade de fotos': 'Number of photos', 'Só desta câmera (nome no Assis Vigia)': 'Only this camera (name in Assis Vigia)', 'Mostrar filtros por tipo': 'Show filters by type', 'Só movimento suspeito': 'Suspicious activity only',
  'Alarme disparado': 'Alarm triggered', 'Última: ': 'Latest: ', 'Funcionando': 'Working', 'Desligado ou com câmera em falha': 'Off or with a camera failing', 'Tudo': 'All', 'Nenhuma detecção': 'No detections', 'Suspeito': 'Suspicious', 'Fechar': 'Close', 'Anterior': 'Previous', 'Próxima': 'Next', ' de ': ' of ', 'Assis Vigia: detecções': 'Assis Vigia: detections', 'Fotos das últimas detecções do Assis Vigia': 'Photos of the latest Assis Vigia detections'};
/* Segue o idioma escolhido no Assis Vigia; sem ele, inglês. */
const vgHass = () => document.querySelector('home-assistant')?.hass, vgT = (t, h = vgHass()) => h?.states['sensor.assis_vigia_galeria']?.attributes.lang == 'pt' ? t : VG_EN[t] ?? t;
const VG_CSS = `
:host{--v-r:var(--ha-card-border-radius,14px)}*{box-sizing:border-box}button{font:inherit;color:inherit;border:0;background:none;padding:0;cursor:pointer;text-align:left}
ha-card{padding:14px;overflow:hidden}.hd{display:flex;align-items:center;gap:12px;margin-bottom:12px}.hd ha-icon{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;flex:none;color:var(--c);background:color-mix(in srgb,var(--c) 18%,transparent)}
.hd b{display:block;font-size:16px;font-weight:600;color:var(--primary-text-color)}small{color:var(--secondary-text-color);font-size:13px}
.fl{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;margin-bottom:12px}.fl::-webkit-scrollbar{display:none}.fl button{white-space:nowrap;border-radius:18px;padding:7px 13px;font-size:13px;background:color-mix(in srgb,var(--primary-text-color) 8%,transparent)}.fl .on{background:var(--primary-color);color:var(--text-primary-color,#fff)}
.g{display:grid;gap:8px;grid-template-columns:repeat(var(--n),minmax(0,1fr))}.g.strip{display:flex;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none}.g.strip button{flex:0 0 62%;max-width:260px;scroll-snap-align:start}
.p{position:relative;aspect-ratio:4/3;border-radius:calc(var(--v-r)*.75);overflow:hidden;background:#22262c;display:block;width:100%}.p img{width:100%;height:100%;object-fit:cover;display:block}
.p span{position:absolute;inset:auto 0 0;padding:20px 9px 7px;color:#fff;font-size:12px;line-height:1.3;background:linear-gradient(transparent,#000c)}.p span b{display:block;font-size:13px}.p span i{font-style:normal;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.p.s{box-shadow:inset 0 0 0 2px var(--error-color,#db4437)}.p.s::after{content:var(--sus);position:absolute;left:6px;top:6px;background:#c62f2f;color:#fff;font-size:11px;border-radius:10px;padding:2px 8px}
.e{text-align:center;padding:24px 0;color:var(--secondary-text-color)}`;
const VG_BOX = `:host{position:fixed;inset:0;z-index:9999;background:#0b0d10;color:#fff;display:flex;flex-direction:column;font-family:var(--ha-font-family-body,Roboto,sans-serif)}div{display:flex;align-items:center;gap:12px;padding:12px}div span{flex:1}img{flex:1;min-height:0;width:100%;object-fit:contain;touch-action:pinch-zoom}
button{width:46px;height:46px;border-radius:50%;border:0;background:#ffffff22;color:#fff;font-size:24px;cursor:pointer}small{display:block;opacity:.75}.b{justify-content:space-between}`;
/* As fotos ficam na pasta de mídia, que exige login: cada tela pede um link temporário ao Home Assistant. */
const vgLinks = {};
const vgLink = (h, p) => (vgLinks[p] && vgLinks[p].t > Date.now() ? vgLinks[p] : vgLinks[p] = {t: Date.now() + 3e6, u: h.callWS({type: 'auth/sign_path', path: p, expires: 3600}).then(r => h.hassUrl ? h.hassUrl(r.path) : r.path).catch(() => { delete vgLinks[p]; return '' })}).u;
const vgFill = (h, r) => r.querySelectorAll('img[data-p]').forEach(async m => { const u = await vgLink(h, m.dataset.p); if (u) m.src = u });
const vgEsc = s => String(s ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
class AssisVigiaCard extends HTMLElement {
  setConfig(c) { this.c = {columns: 3, count: 9, filter: true, layout: 'grid', ...c}; this.sig = null; this.f = ''; if (this._h) this.hass = this._h }
  static getStubConfig() { return {columns: 3, count: 9} }
  static getConfigForm() {
    return {schema: [{name: 'title', selector: {text: {}}}, {name: 'layout', selector: {select: {mode: 'dropdown', options: [{value: 'grid', label: vgT('Grade')}, {value: 'strip', label: vgT('Faixa que desliza')}]}}},
      {name: 'columns', selector: {number: {min: 1, max: 6, mode: 'box'}}}, {name: 'count', selector: {number: {min: 1, max: 40, mode: 'box'}}}, {name: 'camera', selector: {text: {}}}, {name: 'filter', selector: {boolean: {}}}, {name: 'suspicious', selector: {boolean: {}}}],
      computeLabel: s => vgT({title: 'Título', layout: 'Formato', columns: 'Colunas', count: 'Quantidade de fotos', camera: 'Só desta câmera (nome no Assis Vigia)', filter: 'Mostrar filtros por tipo', suspicious: 'Só movimento suspeito'}[s.name])};
  }
  set hass(h) {
    this._h = h; if (!this.c) return; const s = h.states, all = s['sensor.assis_vigia_galeria']?.attributes.images || [], on = s['binary_sensor.assis_vigia_status']?.state, al = s['binary_sensor.assis_vigia_alarme']?.state;
    const sig = JSON.stringify([s['sensor.assis_vigia_galeria']?.attributes.lang, all, on, al, this.f]); if (sig === this.sig) return; this.sig = sig; this.draw(all, on, al);
  }
  draw(all, on, al) {
    const c = this.c, T = t => vgT(t, this._h), low = x => String(x || '').toLowerCase(), base = all.filter(i => (!c.camera || low(i.camera) == low(c.camera)) && (!c.suspicious || i.night)), kinds = [...new Set(base.map(i => i.label))];
    if (this.f && !kinds.includes(this.f)) this.f = ''; const list = base.filter(i => !this.f || i.label == this.f).slice(0, +c.count || 9), r = this.shadowRoot || this.attachShadow({mode: 'open'});
    const [ic, col, t] = al == 'on' ? ['mdi:alarm-light', 'var(--error-color,#db4437)', T('Alarme disparado')] : on == 'on' ? ['mdi:shield-check', 'var(--success-color,#43a047)', list[0] ? T('Última: ') + list[0].when : T('Funcionando')] : ['mdi:shield-off', 'var(--secondary-text-color,#888)', T('Desligado ou com câmera em falha')];
    r.innerHTML = `<style>${VG_CSS}</style><ha-card style="--sus:'${T('Suspeito')}'"><div class="hd" style="--c:${col}"><ha-icon icon="${ic}"></ha-icon><div><b>${vgEsc(c.title ?? T('Últimas detecções'))}</b><small>${vgEsc(t)}</small></div></div>${c.filter && kinds.length > 1 ? `<div class="fl">${['', ...kinds].map(k => `<button data-f="${vgEsc(k)}" class="${k == this.f ? 'on' : ''}">${vgEsc(k || T('Tudo'))}</button>`).join('')}</div>` : ''}${list.length ? `<div class="g ${c.layout == 'strip' ? 'strip' : ''}" style="--n:${+c.columns || 3}">${list.map((i, n) => `<button class="p ${i.night ? 's' : ''}" data-i="${n}"><img data-p="${vgEsc(i.url)}" alt=""><span><b>${vgEsc(i.label)}</b><i>${vgEsc(i.camera || '')}</i>${vgEsc(i.when)}</span></button>`).join('')}</div>` : `<div class="e">${T('Nenhuma detecção')}</div>`}</ha-card>`;
    vgFill(this._h, r);
    r.querySelector('ha-card').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.i !== undefined) return this.open(list, +b.dataset.i); this.f = b.dataset.f; this.hass = this._h };
  }
  open(list, i) {
    const T = t => vgT(t, this._h), o = document.createElement('div'), r = o.attachShadow({mode: 'open'}), n = list.length, key = e => { if (e.key == 'Escape') end(); if (e.key == 'ArrowRight') go(1); if (e.key == 'ArrowLeft') go(-1) }, end = () => { removeEventListener('keydown', key); o.remove() }, go = d => { i = (i + d + n) % n; show() };
    const show = () => { const x = list[i]; r.innerHTML = `<style>${VG_BOX}</style><div><span><b>${vgEsc(x.label)} ${vgEsc(x.place || '')}</b><small>${vgEsc([x.camera, x.when].filter(Boolean).join(' · '))}</small></span><button data-x aria-label="${T('Fechar')}">✕</button></div><img data-p="${vgEsc(x.url)}" alt=""><div class="b"><button data-d="-1" aria-label="${T('Anterior')}">‹</button><small>${i + 1}${T(' de ')}${n}</small><button data-d="1" aria-label="${T('Próxima')}">›</button></div>`; vgFill(this._h, r) };
    let sx = null; o.onclick = e => { const b = e.composedPath().find(x => x.tagName == 'BUTTON'); if (b) b.dataset.d ? go(+b.dataset.d) : end() }; o.ontouchstart = e => { sx = e.touches.length == 1 ? e.touches[0].clientX : null }; o.ontouchend = e => { if (sx === null || e.touches.length) return; const d = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(d) > 60) go(d < 0 ? 1 : -1) };
    addEventListener('keydown', key); document.body.appendChild(o); show();
  }
  getCardSize() { return 5 }
}
if (!customElements.get('assis-vigia-card')) customElements.define('assis-vigia-card', AssisVigiaCard);
window.customCards = window.customCards || [];
if (!window.customCards.some(c => c.type == 'assis-vigia-card')) window.customCards.push({type: 'assis-vigia-card', name: vgT('Assis Vigia: detecções'), description: vgT('Fotos das últimas detecções do Assis Vigia'), preview: true});
