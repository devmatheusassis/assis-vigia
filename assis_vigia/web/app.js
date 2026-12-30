/* Assis Vigia: interface. Sem dependências. Estado: S = servidor, C = configuração (editável), O = opções do HA. */
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const I = (n, s = 22) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`;
const pad2 = n => String(n).padStart(2, '0'), clone = o => JSON.parse(JSON.stringify(o));
const isoDay = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, today = () => isoDay(new Date());
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('assis_vigia_' + k) || ''; localStorage.setItem('assis_vigia_' + k, v) } catch { return '' } };

let S, C, O = {cameras: [], targets: [], names: {}, entities: [], all: [], states: {}};
let page = 'inicio', sub = '', camTab = 'geral', pv = '';
const PAGES = {inicio: ['Início', 'home-variant'], eventos: ['Eventos', 'image-multiple'], analise: ['Análise', 'chart-bar'], autom: ['Automações', 'lightning-bolt'], ajustes: ['Ajustes', 'cog']};
const ev = {day: today(), items: [], total: 0, hours: Array(24).fill(0), nightN: 0, days: {}, hr: '', month: new Date(), cam: '', obj: '', tag: '', pin: false, night: false, loading: true};
const st = {mode: 'day', cam: '', obj: '', heat: true}, vid = {cam: '', a: '00:00', b: '23:59'}, lg = {l: '', q: ''};
let evView = pref('view') || 'grid', wz = null, chk = null, chkBusy = false;
let img, found, drawing = '', plm = null, drag = null, pdrag = false, pstart = null, pvMsg = '';

/* ---------- servidor ---------- */
const api = async (u, b) => { const r = await fetch('api/' + u, b && {method: 'POST', body: JSON.stringify(b)}); if (!r.ok) throw new Error(r.status); return r.json() };
let sayT; const say = t => { $('#toast').textContent = t; clearTimeout(sayT); sayT = setTimeout(() => $('#toast').textContent = '', 2600) };
let B = {};  // configuração como veio do servidor, em texto
let timer = 0, dirty = false, epoch = 0;
const was = () => Object.fromEntries(Object.entries(B).map(([k, v]) => [k, JSON.parse(v)]));
let holding = false;  // esperando a pessoa confirmar
function changed() { dirty = true; epoch++; clearTimeout(timer); timer = setTimeout(save, risks(was(), C).length ? 250 : 600) }
/* Todo ajuste passa por aqui. O que reduz a proteção só é gravado depois de confirmado; cancelar volta ao que era. */
async function save() {
  timer = 0; if (holding) return; const r = risks(was(), C); if (!r.length) return store();
  holding = true; const o = was(), want = {}, set = v => { for (const k in v) v[k] === undefined ? delete C[k] : C[k] = v[k]; render(); if (L.length) redraw() };
  const old = {}; for (const x of r) for (const k of x.k) { want[k] = C[k]; old[k] = o[k] }
  set(old);  // enquanto não confirma, a tela mostra o que está valendo
  danger(r, () => { holding = false; set(want); store() }, () => { holding = false; store(true) });
}
async function store(quiet) {
  const mine = epoch, b = {};  // só o que mudou aqui: não desfaz o que outra pessoa salvou enquanto isso
  for (const k in C) if (!['snooze', 'summary_sent', 'night_sent'].includes(k) && JSON.stringify(C[k]) != B[k]) b[k] = clone(C[k]);
  try { if (Object.keys(b).length) { await api('config', b); for (const k in b) B[k] = JSON.stringify(b[k]); say('Salvo') } else say(quiet ? 'Nada foi alterado' : 'Salvo') } catch { say('Não foi possível salvar. Verifique a conexão.') }
  if (epoch == mine) { dirty = false; epoch++ }
}
async function pull(full) {
  const e0 = epoch, n = await api('state' + (full ? '' : '?lite'));
  S = {...(S || {}), ...n};
  if (!C || (!dirty && epoch == e0 && !drag && !pdrag && !plm)) { C = S.config; B = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, JSON.stringify(v)])) }
  for (const k of ['cam_rules', 'names', 'places', 'pause', 'zones']) C[k] ||= {};
}

/* ---------- textos ---------- */
const nm = e => e ? (C.names[e] || e.split('.')[1].replace(/_/g, ' ')) : '';
const en = e => O.names[e] || e, cls = k => S.classes[k] || k;
const KI = {person: 'walk', car: 'car', dog: 'dog-side', cat: 'cat', motorcycle: 'motorbike', bicycle: 'bicycle', truck: 'truck', bus: 'bus'};
const AL = {disarmed: 'Desarmado', armed_night: 'Armado noturno', armed_away: 'Armado ausente', armed_home: 'Armado em casa', armed_vacation: 'Armado férias', triggered: 'Disparado', pending: 'Pendente', arming: 'Armando'};
const hhmm = t => new Date(t * 1000).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
const ago = t => { const m = Math.round((S.now - t) / 60); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : new Date(t * 1000).toLocaleDateString('pt-BR') };
const plural = (n, a, b) => `${n} ${n == 1 ? a : b}`;
const whyTxt = w => 'Suspeito ' + ((w || '').split('+').filter(Boolean).map(x => x == 'horário' ? 'pelo horário' : 'pelo alarme (' + (AL[x.split(':')[1]] || 'ativo').toLowerCase() + ')').join(' e ') || 'pelo horário');
const paused = c => (C.pause[c] || 0) > S.now, hasAl = () => O.entities.some(e => e.startsWith('alarm_control_panel.'));
function camSt(c) {
  const h = S.health[c];
  if (!C.enabled) return ['', 'Monitoramento desligado'];
  if (paused(c)) return ['warn', C.pause[c] - S.now > 1e8 ? 'Pausada' : 'Pausada até ' + hhmm(C.pause[c])];
  if (!h) return ['', 'Aguardando'];
  return h.ok && S.now - h.time < 60 ? ['ok', 'Funcionando'] : ['bad', 'Com falha'];
}

/* ---------- peças ---------- */
const act = (a, v) => `data-a="${a}"${v === undefined ? '' : ` data-v="${esc(v)}"`}`;
const btn = (t, a, v, ic, c = '') => `<button class="b ${c}" ${act(a, v)}>${ic ? I(ic, 19) : ''}${t}</button>`;
const ib = (ic, label, a, v, c = '') => `<button class="ib ${c}" ${act(a, v)} aria-label="${label}">${I(ic)}</button>`;
const ch = (t, on, a, v, ic, c = '') => `<button class="ch ${c} ${on ? 'on' : ''}" ${act(a, v)} aria-pressed="${!!on}">${ic ? I(ic, 18) : ''}${t}</button>`;
const circ = (ic, c = '', s = 22) => `<span class="ic ${c}">${I(ic, s)}</span>`;
const card = (t, h, ic, c = '') => `<section class="card ${c}">${t ? `<div class="hd">${ic ? circ(ic) : ''}<h2>${t}</h2></div>` : ''}${h}</section>`;
const fold = (id, t, h, ic) => `<details class="card" id="${id}"><summary>${ic ? circ(ic) : ''}${t}${I('chevron-down')}</summary>${h}</details>`;
const hint = h => h ? `<small>${h}</small>` : '';
const opts = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) == String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const empty = (ic, t, h = '', x = '') => `<div class="card empty">${circ(ic, 'off', 30)}<b>${t}</b><p>${h}</p>${x}</div>`;
const seg = (l, v, a, c = '') => `<div class="seg ${c}">${l.map(([k, t]) => `<button class="${k == v ? 'on' : ''}" ${act(a, k)} aria-pressed="${k == v}">${t}</button>`).join('')}</div>`;

/* Campos ligados à configuração por caminho ("a|b|c"); "@" no início aponta para a automação em edição. */
const root = p => p[0] == '@' ? wz.r : C, keys = p => p.replace(/^@/, '').split('|');
const get = p => keys(p).reduce((o, k) => o == null ? undefined : o[k], root(p));
function put(p, v) { const k = keys(p), l = k.pop(); let o = root(p); for (const x of k) o = o[x] ??= {}; v === undefined ? delete o[l] : o[l] = v; if (p[0] != '@') changed() }
const sw = (p, t, h, re) => `<label class="f"><span><b>${t}</b>${hint(h)}</span><input type="checkbox" data-b="${esc(p)}" ${re ? 'data-re' : ''} ${get(p) ? 'checked' : ''}></label>`;
const sel = (p, t, l, h, re) => `<label class="f"><span><b>${t}</b>${hint(h)}</span><select data-b="${esc(p)}" ${re ? 'data-re' : ''}>${opts(l, get(p) ?? '')}</select></label>`;
const inp = (p, t, type = 'text', h = '', ph = '') => `<label class="f ${type == 'text' ? 'col' : ''}"><span><b>${t}</b>${hint(h)}</span><input type="${type}" data-b="${esc(p)}" value="${esc(get(p) ?? '')}" placeholder="${esc(ph)}"></label>`;
const num = (p, t, h, min, max, step = 1, def) => `<div class="f"><span><b>${t}</b>${hint(h)}</span><div class="st"><button data-a="step" data-v="-1" aria-label="Diminuir">${I('minus', 18)}</button><input type="number" inputmode="decimal" aria-label="${esc(t)}" data-b="${esc(p)}" data-n min="${min}" max="${max}" step="${step}" value="${esc(get(p) ?? def ?? '')}"><button data-a="step" data-v="1" aria-label="Aumentar">${I('plus', 18)}</button></div></div>`;
const rng = (p, t, h, min, max, u = '', def) => { const v = get(p) ?? def; return `<label class="f col"><span class="row" style="justify-content:space-between"><b>${t}</b><b class="rv">${v}${u}</b></span><input type="range" data-b="${esc(p)}" data-n data-u="${u}" min="${min}" max="${max}" value="${v}">${hint(h)}</label>` };
const multi = (p, l) => `<div class="row">${l.map(([v, n, ic]) => ch(esc(n), (get(p) || []).includes(v), 'tog', p + '~' + v, ic)).join('') || '<small>Nada encontrado</small>'}</div>`;
const one = (p, l, def) => `<div class="seg">${l.map(([v, n]) => `<button class="${(get(p) ?? def) == v ? 'on' : ''}" ${act('set', p + '~' + v)}>${n}</button>`).join('')}</div>`;
const CLS = () => Object.entries(S.classes).map(([k, v]) => [k, v, KI[k]]), CAMS = () => C.cameras.map(c => [c, nm(c)]);
const ent = (p, t, h, kind, ph = 'Escolher…') => `<div class="f col"><span><b>${t}</b>${hint(h)}</span><div class="row" style="flex-wrap:nowrap"><button class="pick" ${act('pick', p + '~' + kind)}>${I('magnify', 18)}<span>${get(p) ? esc(en(get(p))) : `<span style="color:var(--mut)">${ph}</span>`}</span></button>${get(p) ? ib('close', 'Limpar', 'set', p + '~') : ''}</div></div>`;
const elist = (p, t) => `<h3>${t}</h3><div class="row">${(get(p) || []).map(e => `<button class="ch" ${act('tog', p + '~' + e)} aria-label="Remover ${esc(en(e))}">${esc(en(e))}${I('close', 16)}</button>`).join('')}<button class="ch" ${act('pick', p + '~act~list')}>${I('plus', 18)}Adicionar</button></div>`;

/* ---------- camadas (janelas) e botão voltar ---------- */
const L = [];  // cada item: {close()}
function push(layer) { L.push(layer); try { history.pushState({v: L.length}, '') } catch {} }
const back = () => L.length ? history.back() : leave();
const leave = () => { try { parent.history.back() } catch { history.back() } };
let skip = 0; const jump = n => { skip++; history.go(-n) };  // salto feito pelo app: não fecha camada
addEventListener('popstate', () => { if (skip) return skip--; const l = L.pop(); if (l) l.close() });
addEventListener('keydown', e => { if (e.key == 'Escape' && L.length && L[L.length - 1].el) back() });

function openSheet(title, body, foot) {
  const el = document.createElement('div'); el.className = 'ov';
  const l = {el, draw() { const s = $('.bd2', el), y = s ? s.scrollTop : 0;
      el.innerHTML = `<div class="sh" role="dialog" aria-modal="true" aria-label="${esc(typeof title == 'function' ? title() : title)}"><div class="hd"><h2>${esc(typeof title == 'function' ? title() : title)}</h2>${ib('close', 'Fechar', 'back')}</div><div class="bd2">${body()}</div>${foot ? `<div class="ft">${foot()}</div>` : ''}</div>`;
      $('.bd2', el).scrollTop = y; lives() },
    close() { el.remove(); if (l.off) l.off() }};
  el.addEventListener('click', e => { if (e.target == el) back() });
  $('#layers').appendChild(el); push(l); l.draw(); return l;
}
const redraw = () => { const l = L[L.length - 1]; l && l.draw ? l.draw() : render() };
/* Fecha a janela e só então segue (history.back é assíncrono). */
const closeThen = f => { const l = L[L.length - 1]; if (!l || !l.el) return f && f(); const c = l.close; l.close = () => { c(); f && f() }; history.back() };
function ask(t, text, ok, f, danger = true) { const l = openSheet(t, () => `<p>${text}</p>`, () => btn('Cancelar', 'back') + `<button class="b ${danger ? 'dan' : 'pri'}" data-a="askok">${ok}</button>`); l.ok = f }

/* ---------- confirmação do que reduz a proteção ---------- */
const less = (a, b) => (a || []).filter(x => !(b || []).includes(x)), names = (l, f) => l.map(x => esc(f(x))).join(', '), phone = t => t.replace('mobile_app_', '').replace(/_/g, ' ');
/* Compara dois ajustes e devolve só o que pede confirmação: {k: opções, lv: 2 = mais grave, em vermelho, ic, t: pergunta, ok: botão, l: o que acontece} */
function risks(a, b) {
  const R = [], add = (k, lv, ic, t, ok, ...l) => R.push({k: [].concat(k), lv, ic, t, ok, l}), off = k => a[k] && !b[k], was1 = c => a.cameras.includes(c) && b.cameras.includes(c);
  const live = a.enabled && b.enabled, gone = less(a.cameras, b.cameras);
  if (off('enabled') && a.cameras.length) R.push({k: ['enabled'], lv: 2, ic: 'shield-off', t: 'Parar o monitoramento?', ok: 'parar', alt: 1, l: [`${a.cameras.length == 1 ? 'A câmera deixa' : `As ${a.cameras.length} câmeras deixam`} de ser vigiada${a.cameras.length == 1 ? '' : 's'}: ${names(a.cameras, nm)}.`, 'Nada será detectado, gravado ou avisado.', 'Fica parado até alguém ligar de novo.']});
  if (gone.length) add('cameras', b.cameras.length ? 1 : 2, 'cctv-off', `Parar de monitorar ${names(gone, nm)}?`, 'parar', b.cameras.length ? 'Ela deixa de detectar, gravar e avisar.' : 'Era a última câmera: o Assis Vigia não vigia mais nada.', 'As regras ficam guardadas para quando você ligar de novo.');
  for (const c of Object.keys(b.pause || {})) { const t = b.pause[c]; if (was1(c) && t > S.now && t > ((a.pause || {})[c] || 0)) add('pause', 1, 'pause', `Pausar ${esc(nm(c))}?`, 'pausar', 'Ela deixa de detectar, gravar e avisar.', t > S.now + 1e8 ? 'Fica parada até alguém retomar.' : `Volta sozinha às ${hhmm(t)}.`) }
  const tg = less(a.targets, b.targets); if (tg.length) add('targets', b.targets.length ? 1 : 2, 'bell-off', b.targets.length ? `Parar de avisar ${names(tg, phone)}?` : 'Ninguém mais será avisado?', 'parar avisos', b.targets.length ? `Continuam recebendo: ${names(b.targets, phone)}.` : `Era o último aparelho: ${names(tg, phone)}.`, 'As detecções continuam sendo gravadas.');
  const dt = less(a.detect, b.detect); if (dt.length) add('detect', b.detect.length ? 1 : 2, 'target', `Parar de detectar ${names(dt, k => cls(k).toLowerCase())}?`, 'parar', 'Não será mais gravado, avisado nem usado nas automações.', 'Câmeras com lista própria não mudam.');
  const nt = less(a.notify_on, b.notify_on); if (nt.length && !less(nt, a.detect).length) add('notify_on', 1, 'bell-off', `Parar de avisar sobre ${names(nt, k => cls(k).toLowerCase())}?`, 'parar avisos', 'Continua sendo gravado, mas sem aviso no celular.');
  for (const c of b.cameras) if (was1(c)) {
    const x = (a.cam_rules || {})[c] || {}, y = (b.cam_rules || {})[c] || {}, n = esc(nm(c)), eff = (o, r, k) => r[k] && r[k].length ? r[k] : o[k];
    if (JSON.stringify(x) == JSON.stringify(y)) continue;
    if (y.mode == 'off' && x.mode != 'off') add('cam_rules', 1, 'bell-off', `Parar os avisos de ${n}?`, 'parar avisos', 'As detecções dela continuam sendo gravadas, mas ninguém é avisado.', 'Movimento suspeito continua avisando, se estiver ligado nela.');
    if ((y.susp || {}).mode == 'off' && (x.susp || {}).mode != 'off') add('cam_rules', 1, 'shield-off', `Desligar o alerta de suspeito em ${n}?`, 'desligar', 'Movimento de madrugada ou com o alarme armado não gera mais alerta nesta câmera.');
    const d = less(eff(a, x, 'detect'), eff(b, y, 'detect')).filter(k => !dt.includes(k)), v = less(eff(a, x, 'notify_on'), eff(b, y, 'notify_on')).filter(k => !nt.includes(k) && !d.includes(k));
    if (d.length) add('cam_rules', 1, 'target', `Parar de detectar ${names(d, k => cls(k).toLowerCase())} em ${n}?`, 'parar', 'Vale só para esta câmera.'); if (v.length) add('cam_rules', 1, 'bell-off', `Parar de avisar sobre ${names(v, k => cls(k).toLowerCase())} em ${n}?`, 'parar avisos', 'Vale só para esta câmera. Continua sendo gravado.');
  }
  if (off('night')) add('night', 1, 'weather-night', 'Desligar o alerta da madrugada?', 'desligar', `Movimento das ${esc(a.night_start)} às ${esc(a.night_end)} deixa de ser tratado como suspeito.`);
  if (off('alarmo_on')) add('alarmo_on', 1, 'shield-off', 'Deixar de seguir o alarme da casa?', 'desligar', 'Com o alarme armado, o movimento deixa de ser tratado como suspeito.', 'A sirene e as luzes não disparam mais por ele.');
  else for (const m of Object.keys(a.alarmo_modes || {})) { const x = a.alarmo_modes[m], y = (b.alarmo_modes || {})[m] || {}, s = [x.suspect && !y.suspect && 'O movimento deixa de ser tratado como suspeito.', x.alarm && !y.alarm && 'A sirene e as luzes não disparam mais.'].filter(Boolean); if (b.alarmo_on && s.length) add('alarmo_modes', 1, 'shield-off', `Reduzir a proteção com o alarme ${(AL[m] || m).toLowerCase()}?`, 'reduzir', ...s) }
  if (a.mode && a.mode != 'off' && b.mode == 'off') add('mode', 1, 'alarm-light', 'Desarmar o modo alarme?', 'desarmar', 'A sirene e as luzes não disparam quando alguém aparecer.');
  const al = less(a.alarm_on, b.alarm_on); if (al.length) add('alarm_on', 1, 'alarm-light', `Tirar ${names(al, en)} do alarme?`, 'tirar', 'Não liga mais quando o alarme disparar.');
  if (off('down_alert')) add('down_alert', 1, 'cctv-off', 'Desligar o aviso de câmera parada?', 'desligar', 'Se uma câmera cair, ninguém fica sabendo pelo celular.');
  if (b.gate_entity && b.gate_entity != a.gate_entity) add(['gate_entity', 'gate_state'], 1, 'bell-off', 'Avisar só com esta condição?', 'usar condição', `Os avisos só chegam quando ${esc(en(b.gate_entity))} estiver no estado escolhido. Fora disso, ninguém é avisado.`);
  if (b.retention < a.retention) add('retention', 1, 'delete', `Guardar só ${plural(b.retention, 'dia', 'dias')}?`, 'apagar antigas', `Hoje são ${plural(a.retention, 'dia', 'dias')}. As fotos mais antigas que isso serão apagadas e não voltam.`, 'As fixadas são mantidas.');
  if (b.max_events < a.max_events) add('max_events', 1, 'delete', `Guardar no máximo ${b.max_events} registros?`, 'reduzir', 'O que passar disso será apagado, começando pelas mais antigas, e não volta.');
  return R;
}
/* Tela própria: mostra as consequências e destaca a saída segura. Fechar de qualquer jeito é cancelar. */
function danger(r, yes, no) {
  const el = document.createElement('div'), hard = r.some(x => x.lv == 2), one = r.length == 1; el.className = 'ov cfo'; $('#toast').textContent = '';
  const verb = one ? r[0].ok[0].toUpperCase() + r[0].ok.slice(1) : 'Confirmar tudo';
  el.innerHTML = `<div class="cf ${hard ? 'hard' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="cft"><div class="cfb"><span class="cfi">${I(r[0].ic, 44)}</span><h2 id="cft">${one ? r[0].t : `Confirmar ${r.length} mudanças?`}</h2><p>${r.some(x => x.n) ? 'As fotos não voltam.' : hard ? 'Sua casa fica menos protegida.' : 'Confira antes de continuar.'}</p>${r.map(x => `<div class="box pad">${one ? '' : `<b>${x.t}</b>`}<ul>${x.l.map(t => `<li>${t}</li>`).join('')}</ul></div>`).join('')}</div>
<div class="cff"><button class="b keep full" ${act('back')}>${I('shield-check', 20)}Manter como está</button>${r.some(x => x.alt) ? btn('Só silenciar os avisos', 'cfalt', undefined, 'bell-off', 'full') : ''}<button class="b go full" data-a="cfok">${verb}</button></div></div>`;
  const l = {el, draw() {}, close() { el.remove(); document.removeEventListener('keydown', trap); if (!l.done && no) no(); if (prior && prior.isConnected) prior.focus() }}, prior = document.activeElement;
  l.yes = () => { if (l.done) return; l.done = true; closeThen(yes) }; l.alt = () => closeThen(() => A.snooze());
  const trap = e => { if (e.key != 'Tab' || L[L.length - 1] != l) return; const f = $$('button', el), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus() };
  el.addEventListener('click', e => { if (e.target == el) back() });
  $('#layers').appendChild(el); push(l); document.addEventListener('keydown', trap); $('.keep', el).focus({preventScroll: true}); return l;
}
function pickSheet(title, items, f) {
  let q = ''; const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rows = () => { const w = norm(q).split(/\s+/).filter(Boolean), r = items.filter(i => w.every(x => norm(i[1] + ' ' + i[0]).includes(x)));
    return r.slice(0, 80).map(i => `<button class="f" ${act('pickok', i[0])}><span><b>${esc(i[1])}</b><small>${esc(i[0])}</small></span><span class="val">${esc(i[2] || '')}</span></button>`).join('') + (r.length > 80 ? `<small>Mais ${r.length - 80} resultados: digite para filtrar.</small>` : '') || '<p>Nada encontrado.</p>' };
  const l = openSheet(title, () => `<input type="search" placeholder="Buscar pelo nome" style="width:100%;margin-bottom:8px" aria-label="Buscar"><div class="res">${rows()}</div>`);
  l.ok = f; $('input', l.el).oninput = e => { q = e.target.value; $('.res', l.el).innerHTML = rows() };
}

function go(p, s = '', camera) {
  const prev = {page, sub, pv, y: scrollY}, next = () => {
    if (camera && camera != pv) { pv = camera; img = found = null }
    plm = null; drawing = ''; pvMsg = ''; page = p; sub = s; render(); scrollTo(0, 0); enter() };
  if (L.length && L[L.length - 1].el) return closeThen(() => go(p, s, camera));
  if (p == page && s == sub && !camera) return scrollTo({top: 0, behavior: 'smooth'});
  const isTab = !s && !camera;
  if (isTab && L.length) {  // trocar de aba não empilha: voltar leva ao Início
    if (p == 'inicio') { jump(L.splice(0).length); return next() }
    const n = L.splice(1).length; if (n) jump(n);
    return next();
  }
  push({close() { page = prev.page; sub = prev.sub; pv = prev.pv; plm = null; drawing = ''; img = found = null; if (L.length == 0) { page = 'inicio'; sub = '' } render(); scrollTo(0, prev.y); enter() }});
  next();
}
async function enter() {
  if (page == 'ajustes' && ['sistema', 'mudancas'].includes(sub)) muLoad();
  if (page == 'eventos') { ev.month = new Date(ev.day + 'T12:00'); evAll() }
  if (page == 'analise' || sub == 'registro') { try { await pull(true); render() } catch { say('Não foi possível carregar') } }
}

/* ---------- detecções ---------- */
const evq = () => `camera=${encodeURIComponent(ev.cam)}&cls=${ev.obj}&pin=${ev.pin ? 1 : ''}&night=${ev.night ? 1 : ''}&tag=${encodeURIComponent(ev.tag)}`;
let evReq = 0;
async function evLoad(more) {
  const me = ++evReq; if (!more) ev.loading = true;
  try { const r = await api(`events?day=${ev.day}&${evq()}&hours=${ev.hr}&offset=${more ? ev.items.length : 0}&limit=24`);
    if (me != evReq) return; ev.items = more ? ev.items.concat(r.items) : r.items; ev.total = r.total; ev.hours = r.hours; ev.nightN = r.night } catch { say('Não foi possível carregar') }
  if (me != evReq) return; ev.loading = false; if (page == 'eventos') render();
}
async function evDays() { try { ev.days = await api('days?' + evq()) } catch {} if (page == 'eventos') render() }
const evAll = () => { evLoad(); evDays() };
const evList = () => page == 'eventos' ? ev.items : S.events;
const members = e => [e, ...(e.peers || [])].sort((a, b) => a.time - b.time);
const flat = l => l.flatMap(members), evAny = id => flat(ev.items).concat(flat(S.events)).find(x => x.id == id);
function patch(id, p) { for (const e of [...ev.items, ...S.events]) { const m = members(e); if (m.some(x => x.id == id)) m.forEach(x => Object.assign(x, p)) } }
const figs = (l, c = '') => `<div class="evs ${c}">${l.map(e => {
  const m = members(e);
  return `<article class="ev ${e.night ? 'sus' : ''}"><button class="pic" ${act('view', m[0].id)} aria-label="Abrir foto: ${esc(cls(e.class))}, ${esc(nm(e.camera))}">${m.map(x => `<img loading="lazy" src="snap/${x.id}" alt="" style="object-position:${Math.round((x.pos || [.5])[0] * 100)}% 50%">`).join('')}
<span class="bds">${e.night ? `<i class="bd bad" style="font-style:normal">${I((e.why || '').includes('horário') || !e.why ? 'weather-night' : 'lock', 14)}<span>Suspeito</span></i>` : ''}${m.length > 1 ? `<i class="bd" style="font-style:normal">${I('link-variant', 14)}<span>${m.length} câmeras</span></i>` : ''}${e.tag ? `<i class="bd" style="font-style:normal">${I('tag', 13)}<span>${esc(e.tag)}</span></i>` : ''}</span></button>
<button class="inf" ${act('view', m[0].id)} tabindex="-1">${circ(KI[e.class] || 'eye', '', 20)}<span><b>${esc(cls(e.class))}${e.place ? ' ' + esc(e.place) : ''}</b><small style="text-transform:capitalize">${m.map(x => esc(nm(x.camera))).join(' + ')}</small><small>${hhmm(e.time)} · ${ago(e.time)}</small></span></button>
<button class="star ${e.pin ? 'on' : ''}" ${act('pin', e.id)} aria-label="${e.pin ? 'Desafixar' : 'Fixar'}">${I(e.pin ? 'star' : 'star-outline')}</button></article>` }).join('')}</div>`;

function viewer(list, i, src) {
  const el = document.createElement('div'); el.className = 'vw'; let kind = '', s = 1, x = 0, y = 0, fit = 1, sx = 0, sy = 0, mv = 0, d0 = 1, s0 = 1; const P = new Map();
  const cur = () => list[i], url = () => src || `snap/${cur().id}${kind}`;
  const l = {el, draw, ok: null, cur, close() { removeEventListener('keydown', key); removeEventListener('resize', place); el.remove(); render() }};
  function head() { const e = cur(); return src ? '<b>Vídeo da linha do tempo</b>' : `<b>${esc(cls(e.class))}${e.place ? ' ' + esc(e.place) : ''} · ${e.score}%</b><small style="text-transform:capitalize">${esc(nm(e.camera))}</small><small>${new Date(e.time * 1000).toLocaleString('pt-BR', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit'})}${list.length > 1 ? ` · ${i + 1} de ${list.length}` : ''}</small>${e.night ? `<small style="color:#ff9a92">${whyTxt(e.why)}</small>` : ''}` }
  function draw() {
    const e = cur();
    el.innerHTML = `<div class="top">${ib('arrow-left', 'Voltar', 'back')}<div>${head()}</div></div><div class="stage"><img alt="Foto da detecção" draggable="false">${list.length > 1 ? ib('chevron-left', 'Anterior', 'vgo', -1, 'pn l') + ib('chevron-right', 'Próxima', 'vgo', 1, 'pn r') : ''}</div>
${!src && (e.zoom || e.gif) ? seg([['', 'Cena'], ...(e.zoom ? [['_z', 'Zoom']] : []), ...(e.gif ? [['.gif', 'Movimento']] : [])], kind, 'vkind') : ''}
<div class="act">${src ? '' : `<button class="${e.pin ? 'on' : ''}" ${act('pin', e.id)}>${I(e.pin ? 'star' : 'star-outline')}${e.pin ? 'Fixada' : 'Fixar'}</button><button ${act('tag', e.id)}>${I(e.tag ? 'tag' : 'tag-outline')}${esc(e.tag || 'Etiqueta')}</button>`}${navigator.canShare ? `<button data-a="vshare">${I('share-variant')}Enviar</button>` : ''}<a href="${url()}" download="assis-vigia-${src ? 'video' : e.id.slice(0, 8)}.${src || kind == '.gif' ? 'gif' : 'jpg'}">${I('download')}Baixar</a>${src ? '' : `<button ${act('vdel', e.id)}>${I('delete')}Excluir</button>`}</div>`;
    const im = $('.stage img', el); im.onload = place; im.onerror = () => say('Foto não encontrada'); im.src = url(); const n = list[i + 1]; if (n && !src) new Image().src = 'snap/' + n.id;
  }
  const im = () => $('.stage img', el), ap = () => im().style.transform = `translate(${x}px,${y}px) scale(${s})`;
  function place() { const r = $('.stage', el).getBoundingClientRect(), m = im(), w = m.naturalWidth, h = m.naturalHeight; if (!w) return; s = fit = Math.min(r.width / w, r.height / h, 3); x = (r.width - w * s) / 2; y = (r.height - h * s) / 2; ap() }
  l.go = d => { if (list.length < 2) return; i = (i + d + list.length) % list.length; kind = ''; draw() };
  l.kind = k => { kind = k; draw() }; l.url = url;
  l.drop = () => { list.splice(i, 1); if (!list.length) return back(); i = Math.min(i, list.length - 1); kind = ''; draw() };
  const key = e => { if (L[L.length - 1] != l) return; if (e.key == 'ArrowLeft') l.go(-1); if (e.key == 'ArrowRight') l.go(1) };
  const zoomAt = (cx, cy, f) => { const r = $('.stage', el).getBoundingClientRect(), n = Math.min(12, Math.max(fit * .8, s * f)); cx -= r.left; cy -= r.top; x = cx - (cx - x) * n / s; y = cy - (cy - y) * n / s; s = n; ap() };
  const two = () => { const [a, b] = [...P.values()]; return [Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }, on = e => e.target.closest('.stage') && !e.target.closest('button');
  el.onwheel = e => { if (on(e)) { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : .87) } };
  el.ondblclick = e => { if (on(e)) s > fit * 1.05 ? place() : zoomAt(e.clientX, e.clientY, 2.5) };
  el.onpointerdown = e => { if (!on(e)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size == 1) { sx = e.clientX; sy = e.clientY; mv = 0 } if (P.size == 2) { d0 = two()[0]; s0 = s; mv = 1 } };
  el.onpointermove = e => { const p = P.get(e.pointerId); if (!p) return; P.set(e.pointerId, [e.clientX, e.clientY]);
    if (P.size == 2) { const [d, cx, cy] = two(); zoomAt(cx, cy, s0 * d / d0 / s) } else { x += e.clientX - p[0]; if (s > fit * 1.05) y += e.clientY - p[1]; ap() } };
  el.onpointerup = el.onpointercancel = e => { if (!P.delete(e.pointerId) || P.size) return; if (s <= fit * 1.05) { const dx = e.clientX - sx, dy = e.clientY - sy; if (!mv && e.type == 'pointerup' && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) l.go(dx < 0 ? 1 : -1); else place() } };
  addEventListener('keydown', key); addEventListener('resize', place); $('#layers').appendChild(el); push(l); draw();
}

function tagSheet(id) {
  const c = (evAny(id) || {}).tag || '', l = openSheet('Etiqueta', () => `<div class="row">${(C.tags || []).map(t => ch(esc(t), t == c, 'tagok', t)).join('')}</div><div class="row"><input class="grow" id="tgi" placeholder="Outra etiqueta" maxlength="30" value="${esc(c)}"></div>`,
    () => (c ? btn('Remover', 'tagok', '') : '') + '<button class="b pri" data-a="tagown">Salvar</button>');
  l.ok = t => closeThen(async () => { try { await api('tag', {id, tag: t}); patch(id, {tag: t || undefined}); const v = L[L.length - 1]; if (v && v.cur) v.cur().tag = t || undefined; redraw(); say(t ? 'Etiqueta salva' : 'Etiqueta removida') } catch { say('Não foi possível salvar') } });
}

/* ---------- câmeras ao vivo ---------- */
function lives() {
  if (document.hidden) return;
  $$('img[data-live]').forEach(el => {
    const c = el.dataset.live, wait = +el.dataset.ms, now = Date.now(); if (el.busy || now - (el.at || 0) < wait || (paused(c) && el.src)) return;
    const r = el.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) return;
    el.busy = true; el.at = now; const n = new Image, u = `api/live?camera=${c}&t=${now}`;
    n.onload = () => { el.busy = false; el.src = n.src; liveSrc[c] = n.src; el.classList.remove('no') }; n.onerror = () => { el.busy = false; el.at = now + 8000 }; n.src = u });
}
const liveSrc = {}; setInterval(() => S && lives(), 500);
const camTile = (c, ms = 4000, a = 'cam') => { const [k, t] = camSt(c), e = S.events.find(x => members(x).some(m => m.camera == c)); return `<button class="cam" ${act(a, c)} aria-label="Câmera ${esc(nm(c))}: ${t}"><span class="mid">${I(k == 'bad' ? 'cctv-off' : 'cctv', 34)}</span><img data-live="${esc(c)}" data-ms="${ms}" alt="" style="position:relative" ${liveSrc[c] ? `src="${liveSrc[c]}"` : 'class="no"'}><span class="cap"><span><b>${esc(nm(c))}</b><small>${k == 'ok' ? (e ? `${esc(cls(e.class))} ${ago(e.time)}` : 'Sem detecção recente') : t}</small></span><i class="dot ${k}" style="margin-bottom:6px"></i></span></button>` };
function camSheet(c) {
  openSheet(() => nm(c), () => { const h = S.health[c] || {}, [k, t] = camSt(c), p = paused(c); return camTile(c, 1000, 'nada') +
    `<div class="f"><span><b><i class="dot ${k}"></i> ${t}</b><small>${k == 'ok' ? `Imagem em ${h.fetch} s · IA em ${h.ai || 0} ms` : esc(h.ok === false ? h.error || '' : '')}</small></span></div>
<h3>${p ? 'Câmera pausada' : 'Pausar esta câmera'}</h3><div class="row">${p ? btn('Retomar agora', 'pause', c + '~-1', 'play', 'pri') : btn('30 min', 'pause', c + '~30', 'pause') + btn('2 h', 'pause', c + '~120', 'pause') + btn('Até eu retomar', 'pause', c + '~0', 'pause')}</div>` },
    () => btn('Eventos', 'camev', c, 'image-multiple') + btn('Ajustar', 'camcfg', c, 'tune', 'pri'));
}

/* ---------- gráficos (uma série, uma cor; valor no toque) ---------- */
const bars = (a, lab, o = {}) => { const mx = Math.max(0, ...a), top = a.indexOf(mx), t = o.tag || 'div'; return `<div class="bars ${o.c || ''}" role="group" aria-label="${esc(o.name || 'Gráfico')}">${a.map((n, i) => `<${t} class="${i === o.cur ? 'cur' : ''} ${o.sel && !o.sel(i) ? 'dim' : ''}" data-tip="${esc((o.tip || lab)(i))}: ${n}${o.u || ''}" ${o.act ? act(o.act, i) : ''} aria-label="${esc((o.tip || lab)(i))}: ${n}"><u>${n && i == top ? `<em>${n}</em>` : ''}<i style="height:${mx && n ? Math.max(4, n / mx * 80) : 0}%"></i></u><span>${o.every && i % o.every ? '' : lab(i)}</span></${t}>`).join('')}</div>` };
const hours = (a, o = {}) => bars(a, i => i + 'h', {every: 3, tip: i => `${i}h às ${i + 1}h`, name: 'Detecções por hora', ...o});
const hb = (o, f) => { const l = Object.entries(o).sort((a, b) => b[1] - a[1]), m = l[0] ? l[0][1] : 1; return l.map(([k, v]) => `<div class="hb"><span>${esc(f(k))}</span><u><i style="width:${v / m * 100}%"></i></u><b>${v}</b></div>`).join('') || '<small>Sem dados neste período.</small>' };
const kpi = l => `<div class="kpi">${l.map(([t, v, s]) => `<div><small>${t}</small><b class="${s ? 's' : ''}">${v}</b></div>`).join('')}</div>`;

/* ---------- telas ---------- */
const V = {};
V.inicio = () => {
  const T = S.today || {total: 0, class: {}, c: {}}, hh = Array(24).fill(0), cc = {}, n = C.cameras.length, last = S.events[0];
  Object.entries(T.c || {}).forEach(([k, q]) => { const [c, , h] = k.split('|'); hh[+h] += q; cc[c] = (cc[c] || 0) + q });
  const bad = C.cameras.filter(c => camSt(c)[0] == 'bad'), pz = C.cameras.filter(paused), sn = C.snooze > S.now, pk = Math.max(...hh);
  const [ic, k, t] = !n ? ['cctv', 'off', 'Nenhuma câmera escolhida'] : !C.enabled ? ['shield-off', 'off', 'Monitoramento desligado'] : bad.length ? ['shield-alert', 'bad', plural(bad.length, 'câmera com falha', 'câmeras com falha')] : pz.length == n ? ['pause', 'warn', 'Todas as câmeras pausadas'] : ['shield-check', 'ok', `Monitorando ${plural(n - pz.length, 'câmera', 'câmeras')}`];
  const am = S.alarmo;
  return `<section class="card"><div class="hero">${circ(ic, k, 30)}<div><h2>${t}</h2><small>${bad.length && C.enabled ? esc(bad.map(nm).join(', ')) : last ? `Última: ${esc(cls(last.class))} · ${esc(nm(last.camera))} · ${ago(last.time)}` : 'Sem detecções ainda'}</small></div>${n ? `<input type="checkbox" data-b="enabled" data-re aria-label="Ligar monitoramento" ${C.enabled ? 'checked' : ''}>` : ''}</div>
<div class="row" style="margin-top:14px">${n ? '' : btn('Escolher câmeras', 'go', 'ajustes~cameras', 'cctv', 'pri')}${ch(sn ? 'Avisos silenciados até ' + hhmm(C.snooze) : 'Avisos ligados', false, 'snooze', undefined, sn ? 'bell-off' : 'bell')}${C.alarmo_on && am ? ch(esc(AL[am] || am), false, 'go', 'ajustes~suspeitos', am == 'disarmed' ? 'shield-home' : 'shield-lock') : C.mode != 'off' && !C.alarmo_on ? ch(S.armed ? 'Alarme armado' : 'Alarme automático', false, 'go', 'ajustes~alarme', 'shield-lock') : ''}</div></section>
${n ? `<div class="sec"><h2>Câmeras</h2></div><div class="cams">${C.cameras.map(c => camTile(c)).join('')}</div>` : ''}
<div class="sec"><h2>Últimas detecções</h2><button class="lk" ${act('go', 'eventos')}>Ver todas${I('chevron-right', 20)}</button></div>${S.events.length ? figs(S.events.slice(0, 8), 'strip') : empty('image', 'Nenhuma detecção ainda', 'Quando algo aparecer nas câmeras, a foto fica aqui.')}
<div class="sec"><h2>Hoje</h2><button class="lk" ${act('go', 'analise')}>Análise${I('chevron-right', 20)}</button></div>
${kpi([['Detecções', T.total], ['Suspeitos', T.sus || 0], ['Horário de pico', pk ? hh.indexOf(pk) + 'h' : '–'], ['Câmera mais ativa', esc(nm((Object.entries(cc).sort((a, b) => b[1] - a[1])[0] || [''])[0])) || '–', 1]])}
<div class="cols">${card('Por hora', hours(hh, {cur: new Date().getHours()}))}${card('Por tipo', hb(T.class || {}, cls))}</div>`;
};

const PER = [['', 'Dia todo'], ['0-5', 'Madrugada'], ['6-11', 'Manhã'], ['12-17', 'Tarde'], ['18-23', 'Noite']];
V.eventos = () => {
  const td = today(), [a, b] = ev.hr ? ev.hr.split('-').map(Number) : [0, 23], act_ = ev.cam || ev.obj || ev.tag || ev.pin || ev.night || ev.hr;
  const base = new Date(ev.day + 'T12:00'), end = Math.min(+new Date(td + 'T12:00'), +base + 3 * 864e5), ds = [...Array(14).keys()].map(i => new Date(end - (13 - i) * 864e5));
  return `<div class="sc" data-keep="days">${ds.map(d => { const k = isoDay(d), n = ev.days[k] || [0, 0]; return `<button class="day ${k == ev.day ? 'on' : ''}" ${act('day', k)}><small>${k == td ? 'Hoje' : d.toLocaleDateString('pt-BR', {weekday: 'short'}).replace('.', '')}</small><b>${d.getDate()}</b><i class="${n[1] ? 'nt' : ''}">${n[0] || '–'}</i></button>` }).join('')}</div>
<div class="sc" data-keep="flt">${ch(ev.cam ? esc(nm(ev.cam)) : 'Câmera', ev.cam, 'evcam', undefined, 'cctv', 'glass')}${ch('Suspeitos', ev.night, 'evf', 'night', 'shield-alert', 'glass')}${ch('Fixadas', ev.pin, 'evf', 'pin', 'star', 'glass')}${CLS().filter(([k]) => C.detect.includes(k) || C.cameras.some(c => (C.cam_rules[c]?.detect || []).includes(k)) || ev.obj == k).map(([k, n, ic]) => ch(n, ev.obj == k, 'evobj', k, ic, 'glass')).join('')}</div>
${card('', `<div class="hd"><h2 class="cap1" style="flex:1">${base.toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long'})}</h2></div><small>${ev.loading ? 'Carregando…' : plural(ev.total, 'detecção', 'detecções') + (ev.hr ? ` das ${a}h às ${b + 1}h` : '') + (ev.nightN ? ` · ${plural(ev.nightN, 'suspeita', 'suspeitas')}` : '')}</small><div style="margin-top:8px">${hours(ev.hours, {c: 'lo', tag: 'button', act: 'hr', sel: i => i >= a && i <= b})}</div><div class="row" style="margin-top:10px">${act_ ? btn('Limpar filtros', 'evclear', undefined, 'close') : ''}${btn('Vídeo do dia', 'video', undefined, 'movie-open')}</div>`)}
${ev.loading && !ev.items.length ? '<div class="sk"></div><div class="sk"></div>' : ev.items.length ? figs(ev.items, evView == 'list' ? 'list' : '') : empty('image', 'Nada por aqui', act_ ? 'Nenhuma detecção com esses filtros neste dia.' : 'Nenhuma detecção neste dia.')}
${ev.items.length && flat(ev.items).length && ev.items.length < ev.total ? `<div class="sp"></div>${btn(`Ver mais (${ev.total - ev.items.length})`, 'more', undefined, 'chevron-down', 'pri full')}` : ''}`;
};

V.analise = () => {
  if (!S.daily) return '<div class="sk"></div><div class="sk"></div>';
  const wk = st.mode == 'week', t = new Date(), dow = (t.getDay() + 6) % 7, DN = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], hr = t.getHours(), ds = [...Array(7).keys()].map(i => isoDay(new Date(t.getFullYear(), t.getMonth(), t.getDate() - dow + i)));
  const rows = i => Object.entries((S.daily[ds[i]] || {}).c || {}).map(([k, n]) => { const [cam, c, h] = k.split('|'); return {cam, c, h: +h, n} }).filter(r => (!st.cam || r.cam == st.cam) && (!st.obj || r.c == st.obj)), days = wk ? [...Array(dow + 1).keys()] : [dow];
  const h = Array(24).fill(0), wd = Array(7).fill(0), mx = ds.map(() => Array(24).fill(0)), oc = {}, cc = {};
  days.forEach(i => rows(i).forEach(r => { h[r.h] += r.n; wd[i] += r.n; mx[i][r.h] += r.n; oc[r.c] = (oc[r.c] || 0) + r.n; cc[r.cam] = (cc[r.cam] || 0) + r.n }));
  const sum = a => a.reduce((x, y) => x + y, 0), tot = sum(h), peak = h.indexOf(Math.max(...h)), night = sum(h.slice(0, 6)), mm = Math.max(1, ...mx.flat()), topC = Object.entries(cc).sort((a, b) => b[1] - a[1])[0];
  const prev = [...Array(dow).keys()].filter(i => rows(i).length), upto = i => sum(rows(i).filter(r => r.h <= hr).map(r => r.n)), norm = prev.length ? sum(prev.map(upto)) / prev.length : 0, pct = norm ? Math.round((upto(dow) - norm) / norm * 100) : null;
  const tips = tot ? [['clock-outline', `O horário mais movimentado foi ${peak}h, com ${plural(h[peak], 'detecção', 'detecções')}.`], topC && ['cctv', `Câmera mais ativa: ${esc(nm(topC[0]))}, com ${Math.round(topC[1] / tot * 100)}% do total.`], wk && days.length > 1 && ['calendar-month', `Dia mais movimentado: ${DN[wd.indexOf(Math.max(...wd))]}.`], !wk && pct != null && ['trending-up', `Hoje está ${Math.abs(pct)}% ${pct >= 0 ? 'acima' : 'abaixo'} da média da semana até esta hora.`], night / tot > .25 && ['weather-night', `${Math.round(night / tot * 100)}% das detecções foram entre 0h e 6h.`]].filter(Boolean) : [];
  const d7 = [...Array(7).keys()].map(i => isoDay(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6 + i))), hi = S.hist || {}, dl = i => d7[i].slice(8);
  const health = C.cameras.map((c, ci) => { const d = d7.map(x => (hi[x] || {})[c] || {n: 0, fail: 0, fs: 0, fh: Array(24).fill(0)}), tt = sum(d.map(x => x.n)), tf = sum(d.map(x => x.fail)), p = tt ? Math.floor((1 - tf / tt) * 1000) / 10 : null;
    return fold('hl' + ci, `<span><span style="text-transform:capitalize">${esc(nm(c))}</span><small>${p == null ? 'Sem dados' : String(p).replace('.', ',') + '% das imagens recebidas'}</small></span>`, `<h3>Falhas por dia</h3>${bars(d.map(x => x.fail), dl, {c: 'lo', cur: 6, tip: i => 'Dia ' + dl(i)})}<h3>Tempo médio para receber a imagem (s)</h3>${bars(d.map(x => x.n - x.fail ? Math.round(x.fs / (x.n - x.fail) * 10) / 10 : 0), dl, {c: 'lo', cur: 6, u: ' s', tip: i => 'Dia ' + dl(i)})}<h3>Falhas de hoje por hora</h3>${hours(d[6].fh, {c: 'lo', name: 'Falhas por hora'})}`, p == null ? 'cctv' : 'heart-pulse') }).join('');
  return `${seg([['day', 'Hoje'], ['week', 'Esta semana']], st.mode, 'stmode', 'glass')}<div class="sc" data-keep="st">${ch(st.cam ? esc(nm(st.cam)) : 'Câmera', st.cam, 'stcam', undefined, 'cctv', 'glass')}${CLS().filter(([k]) => C.detect.includes(k) || st.obj == k).map(([k, n, ic]) => ch(n, st.obj == k, 'stobj', k, ic, 'glass')).join('')}</div>
${kpi([['Total', tot], wk ? ['Média por dia', (tot / days.length).toFixed(1).replace('.', ',')] : ['Comparado à média', pct == null ? '–' : (pct > 0 ? '+' : '') + pct + '%'], ['Horário de pico', tot ? peak + 'h' : '–'], ['Madrugada (0h às 6h)', night]])}
<div class="cols">${card(wk ? 'Por hora na semana' : 'Por hora', hours(h, {cur: wk ? null : hr}))}${wk ? card('Por dia', bars(wd, i => DN[i], {cur: dow})) : ''}${tips.length ? card('Destaques', tips.map(([i, x]) => `<div class="f">${circ(i)}<span>${x}</span></div>`).join('')) : ''}${card('Por tipo', hb(oc, cls))}${card('Por câmera', hb(cc, nm))}${wk ? card('Hora e dia', `<div class="mx"><span></span>${h.map((_, i) => `<span>${i % 6 ? '' : i}</span>`).join('')}${mx.map((r, d) => `<span>${DN[d]}</span>` + r.map((v, i) => `<i style="--v:${v / mm}" data-tip="${DN[d]} ${i}h: ${v}"></i>`).join('')).join('')}</div><small style="margin-top:8px">Quanto mais forte a cor, mais detecções. A semana recomeça na segunda-feira.</small>`) : ''}</div>
<div class="sec"><h2>Onde aparecem hoje</h2><input type="checkbox" data-heat-on aria-label="Mostrar mapa de calor" ${st.heat ? 'checked' : ''}></div><div class="cols">${(st.cam ? [st.cam] : C.cameras).map(c => card(`<span style="text-transform:capitalize">${esc(nm(c))}</span>`, `<canvas data-heat="${esc(c)}" width="640" height="360"></canvas>`)).join('')}</div>
<div class="sec"><h2>Saúde das câmeras, últimos 7 dias</h2></div><div class="cols">${health || empty('cctv', 'Sem câmeras')}</div>`;
};

/* automações */
const DUR = [[0, 'Manter assim'], [30, 'Por 30 segundos'], [60, 'Por 1 minuto'], [120, 'Por 2 minutos'], [300, 'Por 5 minutos'], [600, 'Por 10 minutos'], [1800, 'Por 30 minutos']], VERB = {on: 'ligar', off: 'desligar', toggle: 'alternar', run: 'executar'};
const WT = [['Acender uma luz', 'lightbulb', 'person', 'on', 120], ['Tocar a sirene', 'bullhorn', 'person', 'on', 60], ['Executar uma cena', 'playlist-play', 'car', 'run', 0]];
const newRule = (o = 'person', a = 'on', sec = 120) => ({name: '', enabled: true, objects: [o], cameras: [], place: '', start: '00:00', end: '23:59', only_night: false, alarm_states: [], if_entity: '', if_state: '', cooldown: 60, actions: [{action: a, entity: '', seconds: sec}]});
const normR = r => { r.objects ??= r.object ? [r.object] : []; r.cameras ??= r.camera ? [r.camera] : []; r.alarm_states ??= []; r.actions ??= []; r.start ||= '00:00'; r.end ||= '23:59'; delete r.object; delete r.camera; return r };
const durT = x => x >= 60 ? `${x / 60} min` : `${x} s`;
const sumR = r => `Quando ${r.objects.length ? r.objects.map(k => cls(k).toLowerCase()).join(' ou ') : 'qualquer coisa'} aparecer${r.place ? ' em ' + esc(r.place) : ''} ${r.cameras.length ? 'na câmera ' + r.cameras.map(c => esc(nm(c))).join(' ou ') : 'em qualquer câmera'}${r.only_night ? ', só à noite' : r.start != '00:00' || r.end != '23:59' ? `, das ${r.start} às ${r.end}` : ''}${r.alarm_states.length ? `, com o alarme ${r.alarm_states.map(x => (AL[x] || x).toLowerCase()).join(' ou ')}` : ''}${r.if_entity ? `, se ${esc(en(r.if_entity))} estiver “${esc(r.if_state)}”` : ''}: ${r.actions.filter(a => a.entity).map(a => `${VERB[a.action] || a.action} ${esc(en(a.entity))}${['on', 'off'].includes(a.action) && +a.seconds ? ` por ${durT(+a.seconds)}` : ''}`).join(' e ') || '<i>falta escolher o que fazer</i>'}.`;
V.autom = () => { C.rules.forEach(normR); return `<p style="color:var(--mut);margin:0 4px 14px">Quando algo aparecer na câmera, o Assis Vigia aciona o que você escolher na casa.</p>
<div class="sc">${WT.map((t, i) => ch(t[0], false, 'wnew', i, t[1], 'glass')).join('')}</div>
${C.rules.length ? `<div class="cols">${C.rules.map((r, i) => { const on = r.enabled !== false; return `<section class="card"><div class="hero" style="align-items:flex-start">${circ(KI[r.objects[0]] || 'lightning-bolt', on ? '' : 'off', 24)}<div><h2>${esc(r.name || 'Automação ' + (i + 1))}</h2><small>${sumR(r)}</small></div><input type="checkbox" data-b="rules|${i}|enabled" data-re aria-label="Ligar automação" ${on ? 'checked' : ''}></div><div class="row" style="margin-top:14px">${btn('Testar', 'run', i, 'play')}${btn('Editar', 'wedit', i, 'pencil')}${ib('content-copy', 'Duplicar', 'wdup', i)}${ib('delete', 'Excluir', 'rdel', i)}</div></section>` }).join('')}</div>` : empty('lightning-bolt', 'Nenhuma automação', 'Comece por um modelo acima ou crie do zero.', btn('Nova automação', 'wnew', undefined, 'plus', 'pri'))}` };
function wizard(i, r) {
  wz = {i, step: 1, r}; const places = [...new Set(Object.values(C.places).flat().map(p => p.name))];
  const l = openSheet(() => wz.i < 0 ? 'Nova automação' : 'Editar automação', () => { const w = wz.r, tm = wz.tm || (w.only_night ? 'night' : w.start != '00:00' || w.end != '23:59' ? 'range' : 'always');
    const s = [() => `<h3>O que deve aparecer?</h3>${multi('@objects', CLS())}<small>Nenhum marcado vale para qualquer coisa.</small><h3>Em qual câmera?</h3>${multi('@cameras', CAMS())}<small>Nenhuma marcada vale para todas.</small>${places.length ? sel('@place', 'Perto de um local', [['', 'Qualquer lugar'], ...places.map(p => [p, p])], '', 1) : ''}`,
      () => `<h3>Em que horário?</h3>${seg([['always', 'Sempre'], ['night', 'Só à noite'], ['range', 'Escolher']], tm, 'wtime')}${tm == 'range' ? inp('@start', 'Das', 'time') + inp('@end', 'Às', 'time') : ''}${hasAl() ? `<h3>Só com o alarme…</h3>${multi('@alarm_states', [['disarmed', 'Desarmado'], ['armed_night', 'Armado noturno'], ['armed_away', 'Armado ausente']])}<small>Nenhum marcado vale para qualquer estado.</small>` : ''}<h3>Outra condição (opcional)</h3>${ent('@if_entity', 'Só se este dispositivo ou sensor', '', 'all')}${w.if_entity ? inp('@if_state', 'estiver no estado', 'text', O.states[w.if_entity] !== undefined ? `Agora está: ${esc(O.states[w.if_entity])}` : '', 'Ex.: on') : ''}`,
      () => w.actions.map((a, j) => `<div class="box">${sel(`@actions|${j}|action`, 'Ação', [['on', 'Ligar'], ['off', 'Desligar'], ['toggle', 'Alternar'], ['run', 'Executar cena ou script']], '', 1)}${ent(`@actions|${j}|entity`, 'Dispositivo', '', 'act')}${['on', 'off'].includes(a.action) ? sel(`@actions|${j}|seconds`, 'Duração', DUR) : ''}${w.actions.length > 1 ? btn('Remover ação', 'wrm', j, 'delete', 'dan') + '<div class="sp"></div>' : ''}</div>`).join('') + btn('Outra ação', 'wadd', undefined, 'plus') + inp('@name', 'Nome', 'text', '', 'Ex.: Luz do portão') + sel('@cooldown', 'Repetir no máximo a cada', [[30, '30 segundos'], [60, '1 minuto'], [300, '5 minutos'], [900, '15 minutos'], [3600, '1 hora']])][wz.step - 1]();
    return `${seg([[1, 'Quando'], [2, 'Condições'], [3, 'O que fazer']], wz.step, 'wgo')}${s}<div class="box pad"><small>Resumo</small>${sumR(w)}</div>` },
    () => (wz.step > 1 ? btn('Voltar', 'wgo', wz.step - 1) : btn('Cancelar', 'back')) + (wz.step < 3 ? btn('Continuar', 'wgo', wz.step + 1, '', 'pri') : btn('Salvar', 'wsave', undefined, 'check', 'pri')));
}

/* ajustes */
const SET = {cameras: ['Câmeras', 'cctv', 'Imagem, áreas e regras de cada uma'], deteccao: ['Detecção', 'target', 'O que procurar e com que sensibilidade'], avisos: ['Avisos', 'bell-ring', 'Quem recebe, quando e como aparece'], suspeitos: ['Movimento suspeito', 'shield-alert', 'Madrugada e estado do alarme'], alarme: ['Modo alarme', 'alarm-light', 'Sirene, luzes e aviso que se repete'], fotos: ['Fotos e aparência', 'palette', 'Tema, marcação, qualidade e GIF'], sistema: ['Sistema', 'harddisk', 'Verificação, alterações e armazenamento'], mudancas: ['Alterações', 'history', 'Quem mudou, como estava e desfazer'], registro: ['Registro', 'text-box-outline', 'O que o Assis Vigia fez e erros']};
const PRE = [['Econômico', 'Poupa o servidor, bom com muitas câmeras', 'nano', 55, 3, .8, 2], ['Equilibrado', 'Recomendado para começar', 'tiny', 50, 2, .3, 2], ['Sensível', 'Pega mais, com mais alarmes falsos', 'tiny', 40, 1, .2, 1], ['Pessoas distantes', 'Rua e portão, objetos pequenos', 'tiny', 45, 1.5, .15, 2], ['Poucos falsos alarmes', 'Só avisa quando tem certeza', 'tiny', 65, 2, .5, 3]];
const isPre = p => p[2] == C.model && p[3] == C.confidence && p[4] == C.interval && p[5] == C.motion && p[6] == C.confirm;
V.ajustes = () => sub ? (sub == 'cam' ? camPage() : X[sub]()) : `<section class="card">${Object.entries(SET).map(([k, [t, ic, h]]) => { const e = k == 'cameras' ? plural(C.cameras.length, 'ativa', 'ativas') : k == 'deteccao' ? (PRE.find(isPre) || ['Personalizado'])[0] : k == 'avisos' ? plural(C.targets.length, 'aparelho', 'aparelhos') : ''; return `<button class="f" ${act('go', 'ajustes~' + k)}>${circ(ic)}<span><b>${t}</b><small>${h}</small></span><span class="val">${e}${I('chevron-right', 20)}</span></button>` }).join('')}</section><p style="text-align:center;color:var(--mut)">Assis Vigia ${esc(S.version)}</p>`;
const X = {};
X.cameras = () => { const rest = O.cameras.filter(c => !C.cameras.includes(c)); return `<div class="two"><div>${card('Monitoradas', C.cameras.map(c => { const [k, t] = camSt(c), r = C.cam_rules[c] || {}; return `<button class="f" ${act('go', 'ajustes~cam~' + c)}><i class="dot ${k}"></i><span><b style="text-transform:capitalize">${esc(nm(c))}</b><small>${t}${r.mode == 'off' ? ' · sem avisos' : r.mode == 'place' ? ' · avisa só perto de um local' : ''}</small></span><span class="val">${I('chevron-right', 20)}</span></button>` }).join('') || '<small>Ligue uma câmera na lista “Disponíveis”.</small>')}
${card('Mesma detecção em várias câmeras', sw('link_cameras', 'Juntar detecções iguais', 'Mostra lado a lado e envia só um aviso', 1) + (C.link_cameras ? num('link_window', 'Tempo máximo entre elas (s)', '', 2, 60) + `<h3>Câmeras que podem se juntar</h3>${multi('link_set', CAMS())}<small>Nenhuma marcada vale para todas.</small>` : ''))}</div>
${card('Disponíveis', (rest.length ? rest.map(c => `<label class="f"><span><b>${esc(en(c))}</b><small>${esc(c)}</small></span><input type="checkbox" data-tg="cameras~${esc(c)}"></label>`).join('') : '<small>Todas as câmeras já estão em uso.</small>') + '<small style="margin-top:10px">Quanto mais câmeras, mais o servidor trabalha.</small>')}</div>` };
const canvasCard = () => `<section class="card"><canvas id="cv" class="${drawing ? 'draw' : ''}" width="640" height="360"></canvas><small style="margin:8px 0">${drawing == 'zone' ? 'Arraste na imagem para desenhar a área monitorada.' : drawing == 'place' && plm.mode == 'edit' ? 'Arraste os pontos. Toque numa linha para criar outro ponto.' : drawing == 'place' ? 'Toque na imagem para colocar pontos ao redor do local. Toque no primeiro ponto para fechar.' : pvMsg || 'Tracejado: área monitorada. Azul: locais marcados.'}</small><div class="row">${btn('Atualizar', 'pvre', undefined, 'refresh')}${btn('Testar detecção', 'pvtest', undefined, 'target')}</div></section>`;
function placePick(c, p) { const l = (C.places[c] || []).map(x => [x.name, x.name, 'map-marker']); return l.length ? `<h3>Quais locais valem?</h3>${multi(p, l)}<small>Nenhum marcado vale para todos.</small>` : '<small>Marque um local primeiro, na aba Áreas.</small>' }
const own = (p, t, h, ks, body) => { const on = ks.some(k => get(p + '|' + k) !== undefined && get(p + '|' + k) !== ''); return `<label class="f"><span><b>${t}</b><small>${h}</small></span><input type="checkbox" data-own="${esc(p)}~${ks.join(',')}" ${on ? 'checked' : ''}></label>${on ? body() : ''}` };
function camPage() {
  const c = pv, p = 'cam_rules|' + c, r = C.cam_rules[c] || {}, su = r.susp || {}, tabs = [['geral', 'Geral'], ['areas', 'Áreas'], ['avisos', 'Avisos'], ['susp', 'Suspeitos']], h = S.health[c] || {}, [k, t] = camSt(c), pz = paused(c); let b = '';
  if (camTab == 'geral') b = card('Situação', `<div class="f"><i class="dot ${k}"></i><span><b>${t}</b><small>${k == 'ok' ? `Imagem em ${h.fetch} s · IA em ${h.ai || 0} ms` : esc(h.ok === false ? h.error || '' : '')}</small></span></div><div class="row">${pz ? btn('Retomar', 'pause', c + '~-1', 'play', 'pri') : btn('Pausar 30 min', 'pause', c + '~30', 'pause') + btn('Pausar até eu retomar', 'pause', c + '~0', 'pause')}</div>`)
    + card('Identificação', inp('names|' + c, 'Apelido', 'text', '', en(c)))
    + card('O que detectar aqui', multi(p + '|detect', CLS()) + '<small>Nenhum marcado usa o padrão de Ajustes, Detecção.</small>')
    + card('Sensibilidade', own(p, 'Usar ajuste próprio', 'Desligado: segue o padrão geral', ['confidence', 'motion', 'min_area'], () => rng(p + '|confidence', 'Confiança mínima', 'Maior evita alarmes falsos', 10, 95, '%', C.confidence) + num(p + '|motion', 'Movimento mínimo (%)', 'Menor enxerga coisas pequenas', .1, 20, .1, C.motion) + num(p + '|min_area', 'Ignorar objetos menores que (%)', 'Porcentagem da imagem, 0 desliga', 0, 50, .1, C.min_area)))
    + card('Mais', `<div class="row">${C.cameras.length > 1 ? btn('Copiar regras para outra câmera', 'camcopy', c, 'content-copy') : ''}${btn('Parar de monitorar', 'camoff', c, 'cctv-off', 'dan')}</div>`);
  if (camTab == 'areas') b = placesCard() + card('Área monitorada', `<small>Só detecta dentro da área tracejada. Útil para ignorar rua e calçada.</small><div class="row">${drawing == 'zone' ? btn('Concluir', 'zone', undefined, 'check', 'pri') : btn('Desenhar área', 'zone', undefined, 'vector-square')}${C.zones[c] ? btn('Usar imagem inteira', 'zfull') : ''}</div>`);
  if (camTab == 'avisos') b = card('Quando avisar', one(p + '|mode', [['all', 'Tudo'], ['place', 'Perto de local'], ['off', 'Nunca']], 'all') + (r.mode == 'place' ? placePick(c, p + '|places') : '') + `<h3>O que avisa aqui</h3>${multi(p + '|notify_on', CLS())}<small>Nenhum marcado usa o padrão de Avisos.</small>`)
    + card('Horário e intervalo', own(p, 'Horário próprio de avisos', `Desligado: ${C.start} às ${C.end}`, ['start', 'end'], () => inp(p + '|start', 'A partir de', 'time') + inp(p + '|end', 'Até', 'time')) + own(p, 'Intervalo próprio', `Desligado: ${C.cooldown} s entre detecções iguais`, ['cooldown'], () => num(p + '|cooldown', 'Intervalo (s)', '', 0, 3600, 10)) + '<small>Movimento suspeito avisa em qualquer horário.</small>');
  if (camTab == 'susp') b = card('Onde vale o alerta de suspeito', one(p + '|susp|mode', [['all', 'Em tudo'], ['place', 'Perto de local'], ['off', 'Nunca']], 'all') + (su.mode == 'place' ? placePick(c, p + '|susp|places') : '') + `<h3>O que é suspeito aqui</h3>${multi(p + '|susp|objects', CLS())}<small>Nenhum marcado usa o padrão de Movimento suspeito.</small>`);
  return `<div class="two"><div>${canvasCard()}</div><div>${seg(tabs, camTab, 'camtab', 'glass')}${b}</div></div>`;
}
function placesCard() {
  const PL = C.places[pv] = (C.places[pv] || []).map(p => { if (!p.poly && p.box) { const b = p.box; p.poly = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]; delete p.box } return p }); let c = '';
  if (!plm) c = btn('Marcar novo local', 'pnew', undefined, 'map-marker-plus', 'pri');
  else if (plm.mode == 'add') c = `<div class="row"><b>${plural(plm.pts.length, 'ponto', 'pontos')}</b>${btn('Desfazer', 'pundo', undefined, 'undo')}${plm.pts.length > 2 ? btn('Fechar forma', 'pclose', undefined, 'check', 'pri') : ''}${btn('Cancelar', 'pcancel')}</div>`;
  else if (plm.mode == 'name') c = `<div class="row"><input class="grow" id="pn" placeholder="Nome (ex.: Portão)" value="${esc(plm.name || '')}"><input class="grow" id="pp" placeholder="Frase do aviso (ex.: perto do portão)" value="${esc(plm.phrase || '')}"></div><div class="row">${btn('Salvar local', 'psave', undefined, 'check', 'pri')}${btn('Cancelar', 'pcancel')}</div>`;
  else c = `<div class="row">${plm.sel >= 0 && PL[plm.idx].poly.length > 3 ? btn('Remover ponto', 'prmv', undefined, 'delete') : ''}${btn('Concluir', 'pdone', undefined, 'check', 'pri')}</div>`;
  return card('Locais marcados', `<small style="margin-bottom:10px">Marque portão, porta ou calçada. O aviso informa quando alguém estiver ali.</small>${c}${PL.map((p, i) => `<div class="f">${circ('map-marker')}<span><b>${esc(p.name)}</b><small>${esc(p.phrase || '')}</small></span>${plm ? '' : ib('vector-square', 'Editar pontos', 'pedit', i) + ib('pencil', 'Renomear', 'pren', i) + ib('delete', 'Excluir', 'pdel', i)}</div>`).join('')}${PL.length ? num('place_margin', 'Distância considerada perto (%)', 'Vale para todas as câmeras', 0, 30) : ''}`);
}
X.deteccao = () => card('Perfil', `<div class="presets">${PRE.map((p, i) => `<button class="preset ${isPre(p) ? 'on' : ''}" ${act('pre', i)}><b>${p[0]}</b><small>${p[1]}</small></button>`).join('')}</div>`, 'tune') + `<div class="cols">${card('O que detectar', multi('detect', CLS()) + '<small>Cada câmera pode ter a própria lista.</small>', 'eye')}
${card('Ajuste fino', sel('model', 'Modelo de IA', [['nano', 'Nano (leve)'], ['tiny', 'Tiny (preciso)']], 'Tiny acerta mais, Nano pesa menos') + rng('confidence', 'Confiança mínima', 'Maior evita alarmes falsos', 10, 95, '%') + num('interval', 'Analisar a cada (s)', 'Menor pega passagens rápidas e usa mais processador', .5, 60, .5) + num('motion', 'Movimento mínimo (%)', 'Menor enxerga coisas pequenas', .1, 20, .1) + num('confirm', 'Confirmações', 'Quantas vezes ver antes de avisar', 1, 5) + num('min_area', 'Ignorar objetos menores que (%)', 'Porcentagem da imagem, 0 desliga', 0, 50, .1), 'tune')}</div>`;
X.avisos = () => `<div class="cols">${card('Quem recebe', O.targets.map(t => `<label class="f">${circ('cellphone')}<span><b>${esc(t.replace('mobile_app_', '').replace(/_/g, ' '))}</b></span><input type="checkbox" data-tg="targets~${esc(t)}" ${C.targets.includes(t) ? 'checked' : ''}></label>`).join('') + `<div class="sp"></div>${btn('Enviar aviso de teste', 'ntest', undefined, 'bell-ring')}`)}
${card('O que avisar', multi('notify_on', CLS()) + `<h3>Regras por câmera</h3>${C.cameras.map(c => { const m = (C.cam_rules[c] || {}).mode; return `<button class="f" ${act('camrule', c)}><span><b style="text-transform:capitalize">${esc(nm(c))}</b><small>${m == 'off' ? 'Não avisa' : m == 'place' ? 'Só perto de um local' : 'Avisa tudo'}</small></span><span class="val">${I('chevron-right', 20)}</span></button>` }).join('')}`)}
${card('Quando avisar', inp('start', 'A partir de', 'time') + inp('end', 'Até', 'time') + num('cooldown', 'Intervalo entre iguais (s)', 'Evita repetir a mesma detecção', 0, 3600, 10) + num('max_per_hour', 'Máximo por hora', '0 é sem limite', 0, 500) + sw('priority', 'Alta prioridade', 'Toca mesmo no silencioso, se o celular permitir'))}
${card('Como aparece', inp('title', 'Título') + inp('message', 'Mensagem') + `<div class="row">${[['{objeto}', 'Objeto'], ['{camera}', 'Câmera'], ['{hora}', 'Hora'], ['{confianca}', 'Confiança']].map(x => ch(x[1], false, 'ins', x[0], 'plus')).join('')}</div><div class="box pad"><small>Exemplo</small><b>${esc(C.title)}</b><br>${esc(C.message.replace(/{objeto}/g, 'Pessoa').replace(/{camera}/g, nm(C.cameras[0]) || 'garagem').replace(/{hora}/g, '18:42').replace(/{confianca}/g, '87%'))}</div>` + sw('image', 'Enviar foto', '', 1) + (C.image ? sel('notify_photo', 'Foto enviada', [['full', 'Cena inteira'], ['zoom', 'Zoom no objeto']]) : ''))}
${card('Outros avisos', sw('down_alert', 'Câmera parou', 'Depois de 2 minutos sem resposta') + sw('unusual', 'Horário incomum', 'Pessoa em horário em que ninguém costuma passar') + num('loiter', 'Pessoa parada por (s)', '0 desliga', 0, 3600, 10) + `<div class="f"><span><b>Resumo diário às</b><small>Vazio é desligado</small></span><input type="time" data-b="summary" value="${esc(C.summary)}" aria-label="Resumo diário"></div>`)}
${card('Condição para avisar', ent('gate_entity', 'Só avisar se', 'Opcional. Exemplo: uma pessoa fora de casa', 'all') + (C.gate_entity ? inp('gate_state', 'estiver no estado', 'text', O.states[C.gate_entity] !== undefined ? 'Agora está: ' + esc(O.states[C.gate_entity]) : '', 'Ex.: not_home') : ''))}</div>`;
X.suspeitos = () => { const ha = hasAl(), mo = C.alarmo_modes; return `<div class="cols">${card('O que é suspeito', multi('night_objects', CLS()) + '<small>Gera aviso prioritário e um filtro próprio em Eventos.</small>')}
${card('Pelo horário', sw('night', 'Considerar a madrugada', '', 1) + (C.night ? inp('night_start', 'Das', 'time') + inp('night_end', 'Até', 'time') + inp('night_report', 'Relatório da manhã às', 'time') : ''), 'weather-night')}
${ha ? card('Pelo alarme da casa', sw('alarmo_on', 'Seguir o painel de alarme', '', 1) + (C.alarmo_on ? ent('alarmo_entity', 'Painel de alarme', '', 'alarm') + [['disarmed', 'Desarmado', 'Alguém em casa'], ['armed_night', 'Armado noturno', 'Todos dormindo'], ['armed_away', 'Armado ausente', 'Ninguém em casa']].map(([m, t, h]) => `<h3>${t}: ${h.toLowerCase()}</h3><div class="box">${sw(`alarmo_modes|${m}|suspect`, 'Tratar como suspeito')}${sw(`alarmo_modes|${m}|alarm`, 'Disparar o modo alarme', 'Sirene e luzes escolhidas em Modo alarme')}</div>`).join('') : ''), 'shield-lock') : ''}</div>` };
X.alarme = () => `<div class="cols">${card('Quando arma', hasAl() && C.alarmo_on ? `<small>Segue o painel de alarme da casa.</small><div class="row">${btn('Escolher os estados', 'go', 'ajustes~suspeitos', 'shield-lock')}</div>` : one('mode', [['off', 'Desarmado'], ['on', 'Armado'], ['auto', 'Fora de casa']], 'off') + (C.mode == 'auto' ? ent('away_entity', 'Pessoa que sai de casa', 'Arma quando ela não está em casa', 'person') : ''))}
${card('O que dispara', multi('alarm_objects', CLS()) + `<h3>Câmeras</h3>${multi('alarm_cameras', CAMS())}<small>Nenhuma marcada vale para todas.</small>`)}${card('O que acontece', elist('alarm_on', 'Ligar') + elist('alarm_off', 'Desligar') + num('alarm_repeat', 'Repetir o aviso a cada (s)', 'Até alguém confirmar', 10, 600, 5) + num('alarm_max', 'Parar depois de (min)', '', 1, 120))}</div>`;
X.fotos = () => `<div class="two"><div>${card('Prévia', `<canvas id="cv" width="640" height="360"></canvas><small style="margin-top:8px">Exemplo de como a marcação sai nas fotos.</small>`)}</div><div>${card('Tema', seg([['', 'Igual ao painel'], ['light', 'Claro'], ['dark', 'Escuro']], pref('theme'), 'theme') + '<small>“Igual ao painel” usa as cores do tema ativo no Home Assistant. Vale só para este aparelho.</small>', 'theme-light-dark')}
${card('Marcação', `<div class="row">${[['#ffbe00', 'Amarelo'], ['#ff3b30', 'Vermelho'], ['#34c759', 'Verde'], ['#00d1ff', 'Azul'], ['#ffffff', 'Branco'], ['#ff8a00', 'Laranja']].map(([c, n]) => `<button class="sw ${C.color == c ? 'on' : ''}" style="background:${c}" ${act('set', 'color~' + c)} aria-label="${n}"></button>`).join('')}<input type="color" data-b="color" data-re value="${esc(C.color)}" aria-label="Outra cor"></div>` + rng('thickness', 'Espessura da linha', '', 1, 10) + sw('label', 'Mostrar nome e confiança'))}
${card('Fotos salvas', sel('photo_size', 'Resolução', [[960, '960 px (leve)'], [1920, '1920 px'], [0, 'Original da câmera']]) + rng('quality', 'Qualidade', 'Maior é mais nítida e ocupa mais espaço', 60, 95, '%') + sw('gif', 'Gravar movimento (GIF)', 'Alguns segundos antes e depois de cada detecção'))}</div></div>`;
X.sistema = () => `<div class="cols">${card('Verificação', `<small>Testa o Home Assistant, a IA, as câmeras, o espaço e envia um aviso de teste aos celulares.</small>${(chk || []).map(x => `<div class="f">${circ(x.ok === true ? 'check-circle' : x.ok === false ? 'close-circle' : 'alert-circle', x.ok === true ? 'ok' : x.ok === false ? 'bad' : 'warn')}<span><b>${esc(x.name)}</b><small>${esc(x.detail)}</small></span></div>`).join('')}<div class="row"><button class="b pri" data-a="chk" ${chkBusy ? 'disabled' : ''}>${I('heart-pulse', 19)}${chkBusy ? 'Verificando…' : 'Verificar agora'}</button></div>`)}
${card('Alterações', `<small>Quem mudou cada opção, como estava e como ficou.</small>${mu ? mu.slice(0, 3).map(e => muRow(e, true)).join('') || '<small>Nenhuma alteração ainda.</small>' : ''}<div class="row">${btn('Ver todas e desfazer', 'go', 'ajustes~mudancas', 'history')}</div>`)}
${card('Armazenamento', num('retention', 'Guardar por (dias)', 'Fotos fixadas ficam para sempre', 1, 365) + num('max_events', 'Máximo de registros', 'Cada um ocupa cerca de 0,5 MB', 10, 100000, 100) + sw('gallery', 'Galeria no painel', 'Publica as 40 fotos mais recentes para o cartão do Home Assistant'))}
${card('Etiquetas', `<label class="f col"><span><b>Etiquetas rápidas</b><small>Separe por vírgula</small></span><input data-tags value="${esc((C.tags || []).join(', '))}"></label>`)}
${card('Limpeza', `<small>Fotos fixadas são mantidas.</small><div class="row"><input type="date" id="cd" max="${today()}" aria-label="Dia para apagar">${btn('Apagar este dia', 'clrday', undefined, 'delete')}</div><div class="row">${btn('Apagar todo o histórico', 'clrall', undefined, 'delete', 'dan')}</div>`)}
${card('Sobre', `<div class="f"><span>Versão</span><b>${esc(S.version)}</b></div><div class="f"><span>Hora do servidor</span><b>${esc(S.clock)}</b></div><div class="f"><span>Fuso horário</span><b>${esc(S.tz)}</b></div>`)}</div>`;
const logRows = () => { const q = lg.q.toLowerCase(), g = {}; (S.logs || []).filter(l => (!lg.l || l.level == lg.l) && (!q || l.msg.toLowerCase().includes(q))).forEach(l => (g[isoDay(new Date(l.time * 1000))] ??= []).push(l)); return Object.entries(g).map(([d, a]) => `<h3>${d == today() ? 'Hoje' : new Date(d + 'T12:00').toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'short'})}</h3>${a.map(l => `<div class="lg"><i class="dot ${l.level == 'erro' ? 'bad' : 'ok'}"></i><time>${new Date(l.time * 1000).toLocaleTimeString('pt-BR')}</time><span>${esc(l.msg)}</span></div>`).join('')}`).join('') || '<small>Nenhum registro.</small>' };
X.registro = () => card('', `${seg([['', 'Tudo'], ['erro', `Erros (${(S.logs || []).filter(l => l.level == 'erro').length})`], ['info', 'Atividade']], lg.l, 'lgl')}<div class="row"><input type="search" class="grow" data-lq placeholder="Buscar" value="${esc(lg.q)}">${ib('refresh', 'Atualizar', 'lgre')}${ib('content-copy', 'Copiar', 'lgcopy')}${ib('download', 'Baixar', 'lgdl')}${ib('delete', 'Limpar', 'lgclr')}</div><div class="sp"></div><div class="lgs">${logRows()}</div>`);
const logTxt = () => (S.logs || []).map(l => `${new Date(l.time * 1000).toLocaleString('pt-BR')} [${l.level}] ${l.msg}`).join('\n');

/* alterações: quem mudou, como estava e como ficou */
let mu = null; const mf = {who: '', n: 40};
const secs = v => +v ? `${v} s` : 'Desligado', pct = v => `${String(v).replace('.', ',')}%`, onoff = v => v ? 'Ligado' : 'Desligado', txt = v => v === '' || v == null ? 'Vazio' : `“${esc(v)}”`;
const lst = f => v => (v || []).map(x => esc(f(x))).join(', ') || 'Nenhum', cl = lst(k => cls(k)), cm = lst(c => nm(c)), es = lst(e => en(e)), eo = v => v ? esc(en(v)) : 'Nenhum', alm = lst(x => AL[x] || x), pick1 = o => v => o[v] ?? esc(v ?? 'Padrão');
const tgt = lst(t => t.replace('mobile_app_', '').replace(/_/g, ' ')), when = v => v > S.now + 1e8 ? 'Até alguém retomar' : v ? 'Até ' + new Date(v * 1000).toLocaleString('pt-BR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}) : 'Não';
const WHERE = {all: 'Tudo', place: 'Perto de um local', off: 'Nunca'}, dv = f => v => v == null || (Array.isArray(v) && !v.length) ? 'Padrão geral' : f(v);
/* opção: [nome, onde fica, como mostrar o valor] */
const LB = {
 
  enabled: ['Monitoramento', '', onoff], cameras: ['Câmeras monitoradas', 'Câmeras', cm], color: ['Cor da marcação', 'Fotos', v => `<i class="swc" style="background:${esc(v)}"></i>${esc(v)}`], thickness: ['Espessura da linha', 'Fotos'], label: ['Mostrar nome e confiança', 'Fotos', onoff],
  detect: ['O que detectar', 'Detecção', cl], notify_on: ['O que avisar', 'Avisos', cl], targets: ['Quem recebe os avisos', 'Avisos', tgt], model: ['Modelo de IA', 'Detecção', pick1({nano: 'Nano (leve)', tiny: 'Tiny (preciso)'})], confidence: ['Confiança mínima', 'Detecção', pct], interval: ['Analisar a cada', 'Detecção', secs], motion: ['Movimento mínimo', 'Detecção', pct], confirm: ['Confirmações', 'Detecção'], min_area: ['Ignorar objetos menores que', 'Detecção', pct],
  cooldown: ['Intervalo entre iguais', 'Avisos', secs], start: ['Avisar a partir de', 'Avisos'], end: ['Avisar até', 'Avisos'], image: ['Enviar foto', 'Avisos', onoff], message: ['Mensagem do aviso', 'Avisos', txt], title: ['Título do aviso', 'Avisos', txt], priority: ['Alta prioridade', 'Avisos', onoff], down_alert: ['Aviso de câmera parada', 'Avisos', onoff], gate_entity: ['Só avisar se', 'Avisos', eo], gate_state: ['Estado da condição', 'Avisos', txt], max_per_hour: ['Máximo de avisos por hora', 'Avisos', v => +v ? v : 'Sem limite'], notify_photo: ['Foto enviada', 'Avisos', pick1({full: 'Cena inteira', zoom: 'Zoom no objeto'})], loiter: ['Pessoa parada por', 'Avisos', secs], unusual: ['Horário incomum', 'Avisos', onoff], summary: ['Resumo diário', 'Avisos', v => v ? 'Às ' + esc(v) : 'Desligado'], snooze: ['Silenciar avisos', 'Início', when],
  gallery: ['Galeria no painel', 'Sistema', onoff], retention: ['Guardar por', 'Sistema', v => plural(v, 'dia', 'dias')], max_events: ['Máximo de registros', 'Sistema'], tags: ['Etiquetas rápidas', 'Sistema', lst(x => x)], photo_size: ['Resolução das fotos', 'Fotos', v => +v ? v + ' px' : 'Original da câmera'], quality: ['Qualidade das fotos', 'Fotos', pct], gif: ['Gravar movimento (GIF)', 'Fotos', onoff],
  night: ['Considerar a madrugada', 'Movimento suspeito', onoff], night_start: ['Madrugada das', 'Movimento suspeito'], night_end: ['Madrugada até', 'Movimento suspeito'], night_objects: ['O que é suspeito', 'Movimento suspeito', cl], night_report: ['Relatório da manhã às', 'Movimento suspeito', v => v ? esc(v) : 'Desligado'], alarmo_on: ['Seguir o painel de alarme', 'Movimento suspeito', onoff], alarmo_entity: ['Painel de alarme', 'Movimento suspeito', eo],
  link_cameras: ['Juntar detecções iguais', 'Câmeras', onoff], link_window: ['Tempo máximo entre câmeras', 'Câmeras', secs], link_set: ['Câmeras que podem se juntar', 'Câmeras', v => v && v.length ? cm(v) : 'Todas'], place_margin: ['Distância considerada perto', 'Câmeras', pct],
  mode: ['Modo alarme', 'Modo alarme', pick1({off: 'Desarmado', on: 'Armado', auto: 'Fora de casa'})], away_entity: ['Pessoa que sai de casa', 'Modo alarme', eo], alarm_objects: ['O que dispara', 'Modo alarme', cl], alarm_cameras: ['Câmeras que disparam', 'Modo alarme', v => v && v.length ? cm(v) : 'Todas'], alarm_on: ['Dispositivos que ligam', 'Modo alarme', es], alarm_off: ['Dispositivos que desligam', 'Modo alarme', es], alarm_repeat: ['Repetir o aviso a cada', 'Modo alarme', secs], alarm_max: ['Parar depois de', 'Modo alarme', v => v + ' min']};
const RB = {detect: ['O que detectar', dv(cl)], confidence: ['Confiança mínima', dv(pct)], motion: ['Movimento mínimo', dv(pct)], min_area: ['Ignorar objetos menores que', dv(pct)], mode: ['Quando avisar', v => WHERE[v || 'all']], places: ['Locais que valem', v => v && v.length ? lst(x => x)(v) : 'Todos'], notify_on: ['O que avisa', dv(cl)], start: ['Avisar a partir de', dv(esc)], end: ['Avisar até', dv(esc)], cooldown: ['Intervalo próprio', dv(secs)], 'susp.mode': ['Alerta de suspeito', v => WHERE[v || 'all']], 'susp.places': ['Locais do alerta de suspeito', v => v && v.length ? lst(x => x)(v) : 'Todos'], 'susp.objects': ['O que é suspeito', dv(cl)]};
/* devolve {t: o que mudou, s: onde, a: como estava, b: como ficou} */
function chg(d) {
  const [k, ...r] = d.p, has = x => x in d, cam = r[0] ? esc(nm(r[0])) : '';
  if (k == 'rules') {
    const x = normR(clone(d.b || d.a)), n = `Automação “${esc(x.name || 'sem nome')}”`; if (!has('a')) return {t: n + ' criada', s: 'Automações', b: sumR(x)}; if (!has('b')) return {t: n + ' excluída', s: 'Automações', a: sumR(x)};
    const a = normR(clone(d.a)), A1 = [], B1 = [], add = (l, u, v) => { if (u != v) { A1.push(l + u); B1.push(l + v) } };
    add('', a.enabled === false ? 'Desligada' : 'Ligada', x.enabled === false ? 'Desligada' : 'Ligada'); add('Nome: ', txt(a.name), txt(x.name)); add('Repetir no máximo a cada: ', secs(a.cooldown), secs(x.cooldown)); add('', sumR(a), sumR(x));
    return {t: n, s: 'Automações', a: A1.join('<br>') || 'Outros detalhes', b: B1.join('<br>') || 'Outros detalhes'};
  }
  if (k == 'places') { const x = d.b || d.a, n = `Local “${esc(x.name)}”`, f = p => `Nome: ${txt(p.name)}<br>Frase: ${txt(p.phrase)}`, shape = has('a') && has('b') && d.a.name == d.b.name && d.a.phrase == d.b.phrase; return shape ? {t: n + ' redesenhado', s: cam, a: 'Forma anterior', b: 'Forma nova'} : {t: n + (!has('a') ? ' criado' : !has('b') ? ' excluído' : ''), s: cam, a: has('a') ? f(d.a) : undefined, b: has('b') ? f(d.b) : undefined} }
  let l, f, s = '';
  if (k == 'cam_rules') { [l, f] = RB[r.slice(1).join('.')] || [r.slice(1).join(' '), esc]; s = cam }
  else if (k == 'alarmo_modes') { l = {suspect: 'Tratar como suspeito', alarm: 'Disparar o modo alarme', objects: 'Objetos'}[r[1]] || r[1]; f = r[1] == 'objects' ? cl : onoff; s = 'Alarme ' + (AL[r[0]] || r[0]).toLowerCase() }
  else if (k == 'names') { l = 'Apelido da câmera'; f = v => v ? txt(v) : 'Sem apelido'; s = esc(O.names[r[0]] || r[0]) }
  else if (k == 'pause') { l = 'Pausar câmera'; f = when; s = cam }
  else if (k == 'zones') { l = 'Área monitorada'; f = v => v ? 'Só dentro da área desenhada' : 'Imagem inteira'; s = cam; if (d.a && d.b) return {t: l, s, a: 'Área anterior', b: 'Área nova'} }
  else [l, s, f] = LB[k] || [esc(k), ''];
  f ||= v => esc(typeof v == 'object' ? JSON.stringify(v) : v);
  return {t: l, s, a: f(d.a), b: f(d.b)};
}
const whoN = e => e.who || (e.uid ? 'Usuário sem nome' : 'Não identificado'), mt = t => new Date(t * 1000).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit', second: '2-digit'});
const dayT = d => d == today() ? 'Hoje' : d == isoDay(new Date(Date.now() - 864e5)) ? 'Ontem' : new Date(d + 'T12:00').toLocaleDateString('pt-BR', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'});
const abRow = c => `<div class="ab">${c.a !== undefined ? `<span>Estava</span><div>${c.a}</div>` : ''}${c.b !== undefined ? `<span>Ficou</span><div class="nw">${c.b}</div>` : ''}</div>`;
function muRow(e, brief) {
  const cs = (e.changes || []).map(chg), one = cs.length == 1, W = {clear: ['Apagou o histórico', () => `${e.day ? 'Dia ' + e.day.split('-').reverse().join('/') : 'Todos os dias'}: ${plural(e.n, 'detecção', 'detecções')}. As fotos não voltam.`], delete: ['Excluiu uma detecção', () => `${esc(cls(e.class))} em ${esc(nm(e.camera))}, ${new Date(e.when * 1000).toLocaleString('pt-BR')}. A foto não volta.`], clearlogs: ['Limpou o registro', () => 'As detecções não foram afetadas.']}[e.what];
  const body = W ? `<b>${W[0]}</b><small>${W[1]()}</small>` : one ? `<b>${cs[0].t}</b>${cs[0].s ? `<small>${cs[0].s}</small>` : ''}${abRow(cs[0])}` : `<b>${plural(cs.length, 'opção mudada', 'opções mudadas')}</b>${brief ? `<small>${cs.slice(0, 3).map(c => c.t).join(', ')}${cs.length > 3 ? '…' : ''}</small>` : cs.map(c => `<div class="ml"><b>${c.t}</b>${c.s ? `<small>${c.s}</small>` : ''}${abRow(c)}</div>`).join('')}`;
  return `<div class="mu ${e.undone ? 'dn' : ''}"><span class="ic av" aria-hidden="true">${esc(whoN(e).trim()[0].toUpperCase())}</span><div><small><b>${esc(whoN(e))}</b> às ${mt(e.time)}${e.via ? ', pela ' + esc(e.via) : ''}${e.undo ? ', desfazendo uma alteração' : ''}</small>${body}${e.undone ? '<small class="un">Desfeita</small>' : W || brief ? '' : `<div class="row">${btn('Desfazer', 'undo', e.id, 'undo')}</div>`}</div></div>`;
}
const muLoad = async () => { try { mu = await api('changes') } catch { mu ||= [] } if (page == 'ajustes' && ['sistema', 'mudancas'].includes(sub) && !L.some(l => l.el) && !document.activeElement.matches('#page input,#page select')) render() };
X.mudancas = () => {
  if (!mu) return '<div class="sk"></div>'; const W = [...new Set(mu.map(whoN))], l = mu.filter(e => !mf.who || whoN(e) == mf.who), g = {}; l.slice(0, mf.n).forEach(e => (g[isoDay(new Date(e.time * 1000))] ??= []).push(e));
  if (!mu.length) return empty('history', 'Nenhuma alteração ainda', 'A partir de agora, cada mudança feita no Assis Vigia aparece aqui, com quem fez, como estava e como ficou.');
  return `${W.length > 1 ? `<div class="sc" data-keep="mu">${ch('Todos', !mf.who, 'mwho', '', '', 'glass')}${W.map(w => ch(esc(w), mf.who == w, 'mwho', w, 'account', 'glass')).join('')}</div>` : ''}${Object.entries(g).map(([d, a]) => `<div class="sec"><h2 class="cap1">${dayT(d)}</h2></div><section class="card">${a.map(e => muRow(e)).join('')}</section>`).join('')}${l.length > mf.n ? btn('Ver mais', 'mmore', undefined, '', 'full') : ''}`;
};

/* ---------- desenho ---------- */
function draw() {
  const cv = $('#cv'); if (!cv) return; const g = cv.getContext('2d'); if (img) { cv.width = img.width; cv.height = img.height; g.drawImage(img, 0, 0) } else if (page) { g.fillStyle = '#22262c'; g.fillRect(0, 0, cv.width, cv.height) }
  const W = cv.width, H = cv.height, demo = sub == 'fotos';
  if (!demo) { const z = C.zones[pv] || [0, 0, 100, 100]; g.setLineDash([10, 8]); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(z[0] * W / 100, z[1] * H / 100, (z[2] - z[0]) * W / 100, (z[3] - z[1]) * H / 100); g.setLineDash([]); drawPlaces(g, W, H) }
  for (const d of demo ? [{class: 'person', score: 87, box: [.4, .25, .58, .85]}] : found || []) { const [a, b, c, e] = d.box, u = W / 960; g.strokeStyle = g.fillStyle = C.color; g.lineWidth = C.thickness * u; g.strokeRect(a * W, b * H, (c - a) * W, (e - b) * H); if (C.label) { const t = `${cls(d.class)} ${d.score}%`, y = Math.max(0, b * H - 24 * u); g.font = 18 * u + 'px sans-serif'; g.fillRect(a * W, y, g.measureText(t).width + 6, 24 * u); g.fillStyle = '#000'; g.fillText(t, a * W + 3, y + 18 * u) } }
}
function drawPlaces(g, W, H) {
  const X = q => q[0] * W / 100, Y = q => q[1] * H / 100, path = (p, c) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(X(q), Y(q)) : g.moveTo(X(q), Y(q))); if (c) g.closePath() }, dot = (q, r, c) => { g.beginPath(); g.arc(X(q), Y(q), r * W / 640, 0, 7); g.fillStyle = c; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke() };
  (C.places[pv] || []).forEach((p, i) => { if (!p.poly) return; const ed = plm && plm.mode == 'edit' && plm.idx == i, n = p.poly.length; path(p.poly, 1); g.fillStyle = ed ? 'rgba(255,190,0,.25)' : 'rgba(0,209,255,.22)'; g.fill(); g.strokeStyle = ed ? '#ffbe00' : '#00d1ff'; g.lineWidth = 3; g.stroke();
    if (ed) return p.poly.forEach((q, j) => dot(q, j == plm.sel ? 11 : 8, j == plm.sel ? '#ff3b30' : '#fff'));
    const f = Math.round(W / 42), cx = p.poly.reduce((a, q) => a + X(q), 0) / n, cy = p.poly.reduce((a, q) => a + Y(q), 0) / n; g.font = `bold ${f}px sans-serif`; const w = g.measureText(p.name).width + f; g.fillStyle = '#000c'; g.fillRect(cx - w / 2, cy - f * .8, w, f * 1.6); g.fillStyle = '#fff'; g.fillText(p.name, cx - w / 2 + f / 2, cy + f * .36) });
  if (plm && plm.pts && plm.pts.length) { const cl = plm.mode == 'name'; path(plm.pts, cl); if (cl) { g.fillStyle = 'rgba(255,190,0,.25)'; g.fill() } g.strokeStyle = '#ffbe00'; g.lineWidth = 3; g.stroke(); plm.pts.forEach((q, i) => dot(q, i ? 7 : 10, i ? '#fff' : '#ffbe00')) }
}
function loadPv() { found = null; const c = pv ||= C.cameras[0] || O.cameras[0] || ''; if (!c) return; const i = new Image; i.onload = () => { if (c == pv) { img = i; draw() } }; i.onerror = () => { if ($('#cv')) say('Sem imagem da câmera agora') }; i.src = `api/preview?camera=${c}&t=${Date.now()}` }
function heat() {
  $$('[data-heat]').forEach(cv => { const c = cv.dataset.heat, g = cv.getContext('2d'), i = new Image; i.onload = () => { cv.width = 640; cv.height = 640 * i.height / i.width; g.drawImage(i, 0, 0, cv.width, cv.height); if (!st.heat) return; const cells = {};
    for (const [k, n] of Object.entries((S.daily[today()] || {}).h || {})) { const [cam, o, xy] = k.split('|'); if (cam == c && (!st.obj || o == st.obj)) cells[xy] = (cells[xy] || 0) + n } const mx = Math.max(1, ...Object.values(cells));
    for (const [xy, n] of Object.entries(cells)) { const [a, b] = xy.split(',').map(Number), x = (a + .5) / 16 * cv.width, y = (b + .5) / 9 * cv.height, r = g.createRadialGradient(x, y, 0, x, y, 60); r.addColorStop(0, `rgba(255,60,0,${.25 + .6 * n / mx})`); r.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = r; g.fillRect(x - 60, y - 60, 120, 120) } }; i.src = `api/live?camera=${c}&t=${Date.now()}` });
}
const pos = e => { const r = e.target.getBoundingClientRect(), f = v => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 10; return [f((e.clientX - r.left) / r.width), f((e.clientY - r.top) / r.height)] };
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = dx || dy ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy) };
document.addEventListener('pointerdown', e => {
  if (e.target.id != 'cv' || !drawing) return; const p = pos(e); try { e.target.setPointerCapture(e.pointerId) } catch {}
  if (drawing == 'zone') { drag = p; return }
  if (plm.mode == 'add') { pstart = p; return }
  if (plm.mode == 'edit') { const pts = C.places[pv][plm.idx].poly; let b = -1, bd = 6; pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = i } });
    if (b < 0) { let be = 0, ed = 1e9; pts.forEach((q, i) => { const d = segD(p, q, pts[(i + 1) % pts.length]); if (d < ed) { ed = d; be = i } }); if (ed < 5) { pts.splice(be + 1, 0, p); b = be + 1 } }
    plm.sel = b; pdrag = b >= 0; draw() }
});
document.addEventListener('pointermove', e => {
  if (e.target.id != 'cv') return; if (pdrag) { C.places[pv][plm.idx].poly[plm.sel] = pos(e); return draw() }
  if (drag) { const [x, y] = pos(e), [a, b] = drag; if (Math.abs(x - a) < 5 || Math.abs(y - b) < 5) return; C.zones[pv] = [Math.min(a, x), Math.min(b, y), Math.max(a, x), Math.max(b, y)]; draw() }
});
const pend = e => {
  if (pdrag) { pdrag = false; changed(); return render() }
  if (drag) { drag = null; changed(); return render() }
  if (pstart && plm && plm.mode == 'add') { const [x, y] = pos(e), o = pstart, pts = plm.pts; pstart = null; if (e.type == 'pointerup' && Math.hypot(x - o[0], y - o[1]) < 3) { if (pts.length > 2 && Math.hypot(x - pts[0][0], y - pts[0][1]) < 5) plm.mode = 'name', drawing = ''; else pts.push([x, y]); render() } }
};
document.addEventListener('pointerup', pend); document.addEventListener('pointercancel', pend);

/* ---------- render ---------- */
const titles = () => page == 'ajustes' && sub ? (sub == 'cam' ? nm(pv) : SET[sub][0]) : page == 'inicio' ? 'Assis Vigia' : PAGES[page][0];
function render() {
  if (!S || !C) return; const keep = {}, open = $$('details[id]').filter(d => d.open).map(d => d.id); $$('[data-keep]').forEach(x => keep[x.dataset.keep] = x.scrollLeft); const ly = $('.lgs')?.scrollTop;
  const filt = ev.tag || ev.hr;
  $('#head').innerHTML = `${ib('arrow-left', 'Voltar', 'back')}<div class="t"><h1 ${sub == 'cam' ? 'style="text-transform:capitalize"' : ''}>${esc(titles())}</h1></div>${page == 'eventos' ? ib('calendar-month', 'Calendário', 'cal') + ib('filter-variant', 'Filtros', 'filt', undefined, filt ? 'on' : '') + ib(evView == 'list' ? 'view-grid' : 'view-list', evView == 'list' ? 'Ver em grade' : 'Ver em lista', 'evview') : page == 'autom' ? ib('plus', 'Nova automação', 'wnew') : page == 'inicio' ? ib('cog', 'Ajustes das câmeras', 'go', 'ajustes~cameras') : ''}`;
  $('#page').innerHTML = V[page](); $('#nav').innerHTML = Object.entries(PAGES).map(([p, [t, i]]) => `<button class="${p == page ? 'on' : ''}" ${act('go', p)} ${p == page ? 'aria-current="page"' : ''}>${I(i, 24)}${t}</button>`).join('');
  open.forEach(i => { const d = document.getElementById(i); if (d) d.open = true });
  $$('[data-keep]').forEach(x => { if (keep[x.dataset.keep] !== undefined) x.scrollLeft = keep[x.dataset.keep]; else { const o = $('.day.on', x); if (o) x.scrollLeft = o.offsetLeft - x.clientWidth / 2 } }); if (ly) $('.lgs').scrollTop = ly;
  banner(); if ($('#cv')) { draw(); if (!img) loadPv() } heat(); lives();
}
let bsig = '';
function banner() { const a = S.alarm, g = JSON.stringify(a); if (g == bsig) return; bsig = g; $('#alarm').innerHTML = a.since ? `<div class="alarm" role="alert">${I('alarm-light', 34)}<span><b>Alarme disparado</b>${esc(a.object)} em ${esc(nm(a.camera))}, ${hhmm(a.since)}</span>${btn('Confirmar e desligar', 'ack', undefined, 'check')}</div>` : '' }

/* ---------- ações ---------- */
const split = v => { const i = v.indexOf('~'); return i < 0 ? [v, ''] : [v.slice(0, i), v.slice(i + 1)] };
const camPick = f => pickSheet('Câmera', [['', 'Todas as câmeras'], ...CAMS()], f);
const A = {
  back, nada() {}, go(v) { const [p, s, c] = v.split('~'); if (s == 'cam') camTab = 'geral'; go(p, s || '', c) },
  askok() { const f = L[L.length - 1].ok; closeThen(f) }, pickok(v) { const f = L[L.length - 1].ok; closeThen(() => f(v)) },
  step(v, el) { const i = $('input', el.parentNode), s = +i.step || 1; i.value = Math.min(+i.max, Math.max(+i.min, Math.round((+i.value + v * s) * 100) / 100)); bind(i) },
  tog(v) { const [p, x] = split(v), l = [...(get(p) || [])], i = l.indexOf(x); i < 0 ? l.push(x) : l.splice(i, 1); put(p, l); redraw() },
  set(v) { const [p, x] = split(v); put(p, x); redraw() },
  pick(v) { const [p, kind, list] = v.split('~'), src = kind == 'all' ? (O.all || O.entities) : O.entities, re = {alarm: /^alarm_control_panel\./, person: /^(person|device_tracker)\./}[kind], ok = e => re ? re.test(e) : kind != 'act' || !/^(person|device_tracker|alarm_control_panel)\./.test(e);
    pickSheet('Escolher dispositivo', src.filter(ok).map(e => [e, en(e), O.states[e]]).sort((a, b) => a[1].localeCompare(b[1])), e => { if (list) { const l = get(p) || []; if (!l.includes(e)) put(p, [...l, e]) } else put(p, e); redraw() }) },
  snooze() { openSheet('Avisos', () => `<p>${C.snooze > S.now ? `Silenciados até ${hhmm(C.snooze)}. As detecções continuam sendo salvas.` : 'Silencie os avisos por um tempo. As detecções continuam sendo salvas.'}</p><div class="row">${[[.5, '30 min'], [1, '1 h'], [3, '3 h'], [8, '8 h'], [24, '24 h']].map(([h, t]) => btn(t, 'snz', h, 'bell-off')).join('')}</div>${C.snooze > S.now ? `<div class="sp"></div>${btn('Reativar avisos', 'snz', 0, 'bell-ring', 'pri full')}` : ''}`) },
  cfok() { L[L.length - 1].yes() }, cfalt() { L[L.length - 1].alt() },
  snz(h) { if (+h < 8) return A.snzok(h); closeThen(() => danger([{lv: 1, ic: 'bell-off', t: `Silenciar os avisos por ${h} horas?`, ok: 'silenciar', l: [`Ninguém é avisado até ${hhmm(S.now + h * 3600)}${+h >= 24 ? ' de amanhã' : ''}.`, 'As detecções continuam sendo gravadas.']}], () => A.snzok(h))) },
  async snzok(h) { const v = +h ? S.now + h * 3600 : 0; try { await api('config', {snooze: v}); C.snooze = S.config.snooze = v; epoch++; say(+h ? 'Avisos silenciados' : 'Avisos reativados') } catch { say('Não foi possível salvar') } closeThen(render) },
  cam: camSheet, camev(c) { ev.cam = c; ev.obj = ev.tag = ev.hr = ''; ev.pin = ev.night = false; ev.day = today(); go('eventos') }, camcfg(c) { camTab = 'geral'; go('ajustes', 'cam', c) }, camrule(c) { camTab = 'avisos'; go('ajustes', 'cam', c) },
  camtab(t) { camTab = t; plm = null; drawing = ''; render() },
  pause(v) { const [c, m] = split(v); if (+m < 0) delete C.pause[c]; else C.pause[c] = S.now + (+m ? m * 60 : 4e9); changed(); render(); if (L.length) redraw() },
  camoff(c) { danger(risks(C, {...C, cameras: C.cameras.filter(x => x != c)}), () => { C.cameras = C.cameras.filter(x => x != c); dirty = true; epoch++; clearTimeout(timer); store(); back() }) },
  camcopy(c) { pickSheet('Copiar regras para', CAMS().filter(x => x[0] != c), d => { const r = clone(C.cam_rules[c] || {}); delete r.places; if (r.susp) delete r.susp.places; C.cam_rules[d] = r; changed(); render(); say('Regras copiadas. Os locais marcados não são copiados.') }) },
  zone() { drawing = drawing == 'zone' ? '' : 'zone'; plm = null; render(); if (drawing) $('#cv').scrollIntoView({block: 'nearest', behavior: 'smooth'}) }, zfull() { delete C.zones[pv]; drawing = ''; changed(); render() },
  pvre() { pvMsg = ''; loadPv() },
  async pvtest() { say('Analisando…'); try { found = await api('test?camera=' + pv); pvMsg = found.length ? 'Detectou agora: ' + found.map(x => `${esc(cls(x.class))} ${x.score}%`).join(', ') : 'Nada detectado agora.'; if ($('#cv')) render() } catch { say('Não foi possível testar esta câmera') } },
  pnew() { plm = {mode: 'add', pts: []}; drawing = 'place'; render(); $('#cv').scrollIntoView({block: 'nearest', behavior: 'smooth'}) }, pundo() { plm.pts.pop(); render() }, pclose() { plm.mode = 'name'; drawing = ''; render() }, pcancel() { plm = null; drawing = ''; render() },
  pedit(i) { plm = {mode: 'edit', idx: +i, sel: -1}; drawing = 'place'; render(); $('#cv').scrollIntoView({block: 'nearest', behavior: 'smooth'}) }, prmv() { C.places[pv][plm.idx].poly.splice(plm.sel, 1); plm.sel = -1; changed(); render() }, pdone() { plm = null; drawing = ''; changed(); render() },
  pren(i) { const p = C.places[pv][i]; plm = {mode: 'name', ren: +i, name: p.name, phrase: p.phrase}; render() },
  psave() { const n = $('#pn').value.trim(); if (!n) return say('Dê um nome ao local'); const phrase = $('#pp').value.trim() || 'perto de ' + n, l = C.places[pv]; if (plm.ren !== undefined) { const old = l[plm.ren].name, r = C.cam_rules[pv] || {}; for (const o of [r, r.susp || {}]) if (o.places) o.places = o.places.map(x => x == old ? n : x); C.rules.forEach(x => { if (x.place == old) x.place = n }); Object.assign(l[plm.ren], {name: n, phrase}) } else l.push({name: n, phrase, poly: plm.pts}); plm = null; changed(); render() },
  pdel(i) { ask('Excluir local?', esc(C.places[pv][i].name), 'Excluir', () => { C.places[pv].splice(i, 1); changed(); render() }) },
  pre(i) { [C.model, C.confidence, C.interval, C.motion, C.confirm] = PRE[i].slice(2); changed(); render() },
  ins(v) { C.message = (C.message + ' ' + v).trim(); changed(); render() }, async ntest() { try { if (dirty) { clearTimeout(timer); await save() } await api('notify', {}); say('Aviso de teste enviado') } catch { say('Não foi possível enviar') } },
  async ack() { try { await api('ack', {}); say('Alarme confirmado') } catch { say('Falhou. Tente de novo.') } },
  view(id) { const l = flat(evList()), i = l.findIndex(x => x.id == id); if (i >= 0) viewer(l, i) }, vgo(d) { L[L.length - 1].go(+d) }, vkind(k) { L[L.length - 1].kind(k) },
  async vshare() { try { const b = await (await fetch(L[L.length - 1].url())).blob(); await navigator.share({files: [new File([b], 'assis-vigia.' + (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg'), {type: b.type})]}) } catch (e) { if (e.name != 'AbortError') say('Este aparelho não permitiu enviar. Use Baixar.') } },
  vdel(id) { const v = L[L.length - 1]; ask('Excluir detecção?', 'A foto será apagada e não dá para recuperar.', 'Excluir', async () => { try { await api('delete', {id}) } catch { return say('Não foi possível excluir') } say('Excluída'); v.drop(); await pull().catch(() => {}); page == 'eventos' ? evAll() : render() }) },
  async pin(id) { const e = evAny(id), v = L[L.length - 1], n = !(e || v.cur()).pin; try { await api('pin', {id}) } catch { return say('Não foi possível salvar') } patch(id, {pin: n}); if (v && v.cur) v.cur().pin = n; say(n ? 'Fixada: não será apagada' : 'Desafixada'); redraw() },
  tag: tagSheet, tagok(t) { L[L.length - 1].ok(t) }, tagown() { L[L.length - 1].ok($('#tgi').value.trim()) },
  day(d) { ev.day = d; ev.hr = ''; const f = () => { ev.month = new Date(d + 'T12:00'); render(); evLoad() }; closeThen(f) }, hr(h) { const v = `${h}-${h}`; ev.hr = ev.hr == v ? '' : v; evLoad() }, more() { evLoad(true) },
  evf(k) { ev[k] = !ev[k]; evAll() }, evobj(k) { ev.obj = ev.obj == k ? '' : k; evAll() }, evcam() { camPick(c => { ev.cam = c; evAll() }) }, evclear() { ev.cam = ev.obj = ev.tag = ev.hr = ''; ev.pin = ev.night = false; evAll() }, evview() { evView = evView == 'list' ? 'grid' : 'list'; pref('view', evView); render() },
  cal() { openSheet(() => ev.month.toLocaleDateString('pt-BR', {month: 'long', year: 'numeric'}).replace(/^./, c => c.toUpperCase()), () => { const Y = ev.month.getFullYear(), M = ev.month.getMonth(), p = (new Date(Y, M, 1).getDay() + 6) % 7, n = new Date(Y, M + 1, 0).getDate(); return `<div class="row" style="justify-content:space-between;margin-bottom:8px">${btn('Mês anterior', 'mon', -1, 'chevron-left')}${btn('Próximo', 'mon', 1, 'chevron-right')}</div><div class="cal">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(x => `<small>${x}</small>`).join('')}${'<span></span>'.repeat(p)}${[...Array(n).keys()].map(i => { const d = isoDay(new Date(Y, M, i + 1)), q = ev.days[d] || [0, 0]; return `<button class="${d == ev.day ? 'on' : ''}" ${act('day', d)} ${d > today() ? 'disabled' : ''}>${i + 1}<i class="${q[1] ? 'nt' : ''}">${q[0] || '·'}</i></button>` }).join('')}</div><small style="margin-top:10px">Em vermelho: dias com movimento suspeito. As fotos ficam guardadas por ${C.retention} dias.</small>` }) },
  mon(d) { ev.month = new Date(ev.month.getFullYear(), ev.month.getMonth() + +d, 1); redraw() },
  filt() { openSheet('Filtros', () => `<h3>Período do dia</h3><div class="row">${PER.map(p => ch(p[1], ev.hr == p[0], 'per', p[0])).join('')}</div><h3>Etiqueta</h3><div class="row">${ch('Todas', !ev.tag, 'evtag', '')}${(C.tags || []).map(t => ch(esc(t), ev.tag == t, 'evtag', t, 'tag')).join('')}</div>`, () => btn('Ver resultados', 'back', undefined, '', 'pri')) },
  per(v) { ev.hr = v; evLoad(); redraw() }, evtag(v) { ev.tag = v; evAll(); redraw() },
  video() { vid.cam = ev.cam; openSheet('Vídeo do dia', () => `<p>Junta até 40 momentos de ${ev.day.split('-').reverse().join('/')} em uma animação.</p><label class="f"><span><b>Câmera</b></span><select data-vf="cam">${opts([['', 'Todas'], ...CAMS()], vid.cam)}</select></label><label class="f"><span><b>Das</b></span><input type="time" data-vf="a" value="${vid.a}"></label><label class="f"><span><b>Até</b></span><input type="time" data-vf="b" value="${vid.b}"></label>`, () => btn('Gerar', 'mkvid', undefined, 'movie-open', 'pri')) },
  async mkvid(_, el) { el.disabled = true; say('Gerando, pode levar alguns segundos…'); try { const r = await fetch(`api/timelapse?day=${ev.day}&camera=${vid.cam}&from=${vid.a}&to=${vid.b}`); if (r.status == 404) throw 0; if (!r.ok) throw 1; const u = URL.createObjectURL(await r.blob()); closeThen(() => viewer([{}], 0, u)) } catch (e) { el.disabled = false; say(e === 0 ? 'Sem detecções nesse período' : 'Não foi possível gerar') } },
  stmode(v) { st.mode = v; render() }, stobj(k) { st.obj = st.obj == k ? '' : k; render() }, stcam() { camPick(c => { st.cam = c; render() }) },
  wnew(i) { const t = WT[i]; wizard(-1, t ? newRule(t[2], t[3], t[4]) : newRule()) }, wedit(i) { wizard(+i, normR(clone(C.rules[i]))) }, wdup(i) { const r = clone(C.rules[i]); r.name = (r.name || 'Automação') + ' (cópia)'; r.enabled = false; C.rules.push(r); changed(); render(); say('Cópia criada, desligada') },
  wgo(s) { wz.step = +s; redraw(); $('.bd2').scrollTop = 0 }, wtime(v) { const w = wz.r; wz.tm = v; w.only_night = v == 'night'; if (v == 'range') { if (w.start == '00:00' && w.end == '23:59') { w.start = '18:00'; w.end = '06:00' } } else { w.start = '00:00'; w.end = '23:59' } redraw() },
  wadd() { wz.r.actions.push({action: 'on', entity: '', seconds: 60}); redraw() }, wrm(j) { wz.r.actions.splice(j, 1); redraw() },
  wsave() { const w = wz.r; w.actions = w.actions.map(a => ({...a, seconds: +a.seconds || 0})); w.cooldown = +w.cooldown || 60; if (!w.actions.some(a => a.entity)) return say('Escolha ao menos um dispositivo'); if (w.if_entity && !(w.if_state || '').trim()) { wz.step = 2; redraw(); return say('Informe o estado da condição') } w.actions = w.actions.filter(a => a.entity); w.name ||= WT.find(t => t[3] == w.actions[0].action)?.[0] || 'Automação'; wz.i < 0 ? C.rules.push(w) : C.rules[wz.i] = w; changed(); closeThen(render) },
  rdel(i) { ask('Excluir automação?', esc(C.rules[i].name || 'Automação ' + (+i + 1)), 'Excluir', () => { C.rules.splice(i, 1); changed(); render() }) },
  run(i) { ask('Testar agora?', 'Isto aciona os dispositivos de verdade: ' + sumR(C.rules[i]).split(': ').slice(1).join(': '), 'Testar', async () => { try { if (dirty) { clearTimeout(timer); await save() } await api('runrule', {i: +i}); say('Automação executada') } catch { say('Não foi possível executar') } }, false) },
  theme(v) { pref('theme', v); tsig = ''; theme(); render() },
  async chk() { chkBusy = true; render(); try { chk = await api('check', {}) } catch { say('Falha na verificação') } chkBusy = false; render() },
  clrday() { const day = $('#cd').value; if (!day) return say('Escolha um dia'); ask('Apagar este dia?', `Todas as detecções de ${day.split('-').reverse().join('/')} serão apagadas, menos as fixadas.`, 'Apagar', () => clr({day})) }, clrall() { danger([{lv: 2, ic: 'delete', t: 'Apagar todo o histórico?', ok: 'apagar tudo', n: 1, l: ['Todas as fotos e detecções serão apagadas.', 'As fixadas são mantidas.', 'Não dá para desfazer.']}], () => clr({})) },
  mwho(v) { mf.who = v; mf.n = 40; render() }, mmore() { mf.n += 40; render() },
  undo(id) { const e = mu.find(x => x.id == id), cs = e.changes.map(chg), to = clone(C);
    for (const d of e.changes) if (d.p[0] != 'rules' && d.p[0] != 'places') { const p = [...d.p], q = p.pop(); let o = to; for (const x of p) o = o[x] ??= {}; 'a' in d ? o[q] = clone(d.a) : delete o[q] }
    const rk = risks(C, to), run = async () => {
    try { if (dirty) { clearTimeout(timer); await store() } await api('undo', {id}); epoch++; await pull(); say('Voltou como estava') } catch (x) { say(x.message == '409' ? 'Isto mudou de novo depois. Desfaça primeiro a alteração mais recente.' : 'Não foi possível desfazer') } muLoad() };
    if (rk.length) return danger(rk, run);
    ask('Desfazer esta alteração?', cs.map(c => `<span class="uq"><b>${c.t}</b>${c.s ? ` (${c.s})` : ''}<br>${c.a === undefined ? 'Será removido.' : c.b === undefined ? 'Volta a existir.' : 'Volta para: ' + c.a}</span>`).join(''), 'Desfazer', run, false) },
  lgl(v) { lg.l = v; render() }, async lgre() { await pull(true).catch(() => say('Sem conexão')); render() }, lgcopy() { navigator.clipboard ? navigator.clipboard.writeText(logTxt()).then(() => say('Registro copiado'), () => say('Não foi possível copiar')) : say('Não foi possível copiar. Use Baixar.') },
  lgdl() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([logTxt()], {type: 'text/plain'})); a.download = 'assis-vigia-registro.txt'; a.click() }, lgclr() { ask('Limpar o registro?', 'As detecções não são afetadas.', 'Limpar', async () => { try { await api('clearlogs', {}); S.logs = []; render() } catch { say('Não foi possível limpar') } }) },
};
async function clr(b) { try { await api('clear', b); await pull(); say('Apagado') } catch { say('Não foi possível apagar') } render() }
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && S) { A[b.dataset.a]?.(b.dataset.v, b) } });
function bind(t) { const d = t.dataset; let v = t.type == 'checkbox' ? t.checked : t.value; if (d.n !== undefined) { if (t.value === '' || isNaN(+t.value)) { t.value = get(d.b) ?? ''; return } v = Math.min(+t.max, Math.max(+t.min, +t.value)); t.value = v } if (['photo_size', '@cooldown'].includes(d.b) || d.b.endsWith('|seconds')) v = +v; put(d.b, v) }
document.addEventListener('change', e => { const t = e.target, d = t.dataset;
  if (d.b) { bind(t); if (d.re !== undefined || t.type == 'color') redraw(); else if ($('#cv')) draw(); if (['title', 'message'].includes(d.b)) render() }
  else if (d.tg) A.tog(d.tg)
  else if (d.own) { const [p, ks] = split(d.own); ks.split(',').forEach(k => put(p + '|' + k, t.checked ? C[k] : undefined)); render() }
  else if (d.vf) vid[d.vf] = t.value
  else if (d.tags !== undefined) { C.tags = t.value.split(',').map(x => x.trim()).filter(Boolean); changed() }
  else if (d.heatOn !== undefined) { st.heat = t.checked; heat() } });
document.addEventListener('input', e => { const t = e.target; if (t.type == 'range') { $('.rv', t.parentNode).textContent = t.value + t.dataset.u; const s = C[t.dataset.b]; if (t.dataset.b == 'thickness') { C.thickness = +t.value; draw() } } if (t.dataset.lq !== undefined) { lg.q = t.value; $('.lgs').innerHTML = logRows() } });
const tip = e => { const b = e.target.closest?.('[data-tip]'), t = $('#tip'); if (!b) return t.hidden = true; const r = b.getBoundingClientRect(); t.textContent = b.dataset.tip; t.hidden = false; const w = t.offsetWidth / 2; t.style.left = Math.max(w + 6, Math.min(innerWidth - w - 6, r.left + r.width / 2)) + 'px'; t.style.top = Math.max(34, r.top - 4) + 'px' };
document.addEventListener('pointerover', tip); document.addEventListener('focusin', tip); addEventListener('scroll', () => $('#tip').hidden = true, {passive: true});

/* ---------- tema do Home Assistant ---------- */
let tsig = '';
const probe = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
const rgba = c => { if (!c || !CSS.supports('color', c)) return null; probe.clearRect(0, 0, 1, 1); probe.fillStyle = c; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] };
const lum = c => { const f = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]) }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
const css = c => `rgb(${c.slice(0, 3).map(Math.round).join(',')})`, over = (a, b) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3])).concat(1), mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t).concat(1);
function theme() {
  const R = document.documentElement, mode = pref('theme'); let P = null; try { if (parent != window) P = parent.getComputedStyle(parent.document.documentElement) } catch {}
  const raw = k => P ? P.getPropertyValue(k).trim() : '', K = ['--primary-background-color', '--ha-card-background', '--card-background-color', '--primary-text-color', '--secondary-text-color', '--divider-color', '--primary-color', '--error-color', '--success-color', '--warning-color', '--ha-card-border-radius', '--lovelace-background', '--ha-font-family-body', '--safe-area-inset-bottom'];
  const sig = mode + matchMedia('(prefers-color-scheme:dark)').matches + K.map(raw).join('|'); if (sig == tsig) return; tsig = sig; R.removeAttribute('style'); R.className = '';
  const set = (k, v) => R.style.setProperty(k, v), bg0 = rgba(raw(K[0])), auto = !mode && bg0 && bg0[3] > .5;
  let sab = parseFloat(raw('--safe-area-inset-bottom')) || 0; set('--sab', Math.min(sab, 40) + 'px'); const f = raw('--ha-font-family-body'); if (f) set('--font', f);
  if (!auto) { if (mode == 'dark' || (!mode && matchMedia('(prefers-color-scheme:dark)').matches)) R.className = 'dark'; return }
  const bg = over(bg0, [255, 255, 255, 1]), dark = lum(bg) < .2; R.className = dark ? 'dark' : '';
  let cd = rgba(raw(K[1])) || rgba(raw(K[2])) || mix(bg, [255, 255, 255], .07); const glass = cd[3] < .95; if (glass) cd = [...(cd[3] < .05 ? mix(bg, [255, 255, 255], .1) : over(cd, bg)).slice(0, 3), .72];  // vidro: mantém o tom do tema com fundo legível
  const solid = over(cd, bg), ink0 = rgba(raw(K[3])), base = dark ? [255, 255, 255, 1] : [20, 22, 26, 1], ink = ink0 && ratio(over(ink0, solid), solid) > 4.5 ? over(ink0, solid) : base;
  let mut = rgba(raw(K[4])); mut = mut ? over(mut, solid) : mix(ink, solid, .4); for (let i = 0; i < 8 && ratio(mut, solid) < 4.5; i++) mut = mix(mut, ink, .25);
  let acc = rgba(raw(K[6])); acc = acc ? over(acc, solid) : null;
  set('--bg', css(bg)); set('--card', glass ? `rgba(${cd.slice(0, 3).map(Math.round).join(',')},${cd[3]})` : css(cd)); set('--solid', css(solid)); set('--ink', css(ink)); set('--mut', css(mut)); if (glass) set('--blur', 'blur(18px)');
  if (acc) { for (let i = 0; i < 8 && ratio(acc, solid) < 3; i++) acc = mix(acc, ink, .15); set('--acc', css(acc)); set('--accink', ratio(acc, [255, 255, 255]) >= 3 ? '#fff' : '#101418') }
  for (const [k, v] of [['--bad', K[7]], ['--ok', K[8]], ['--warn', K[9]]]) { const c = rgba(raw(v)); if (c && ratio(c, solid) >= 3) set(k, css(c)) }
  if (rgba(raw(K[5]))) set('--line', raw(K[5])); if (ratio(solid, bg) < 1.04 && !glass) set('--bd', '1px solid var(--line)');
  const r = parseFloat(raw(K[10])); if (r >= 0 && raw(K[10]).endsWith('px')) set('--r', Math.min(28, Math.max(8, r)) + 'px');
  const w = raw(K[11]); if (w && !/^var|^none/.test(w)) set('--wall', w);
}
/* No app do celular a moldura pode passar da área visível: sobe a barra de baixo. */
function dock() { let d = 0; try { if (innerWidth < 900 && frameElement) { const r = frameElement.getBoundingClientRect(), v = parent.visualViewport; d = Math.max(0, Math.round(r.bottom - (v ? v.offsetTop + v.height : parent.innerHeight))) } } catch {} if (d > 300) d = 0; if (d != dock.d) document.body.style.setProperty('--dock', (dock.d = d) + 'px') }
setInterval(() => { dock(); theme() }, 1000);

/* ---------- atualização ---------- */
let last = '', offline = 0;
const homeSig = () => JSON.stringify([S.events[0]?.id, S.events.length, S.today?.total, S.alarmo, S.armed, C.enabled, C.snooze > S.now, C.cameras.map(c => camSt(c)), Math.floor(S.now / 60)]);
async function refresh() {
  if (document.hidden) return;
  try { await pull(); if (offline > 2) say('Conexão restabelecida'); offline = 0 } catch { if (++offline == 3) say('Sem conexão com o Assis Vigia. Tentando de novo…'); return }
  banner(); const g = homeSig(); if (g == last) return; last = g; if (page == 'inicio' && !L.some(l => l.el) && !document.activeElement.matches('select,input:not([type=checkbox])')) render();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S) refresh() });
async function start() {
  try { theme(); dock(); await pull(true); pv = C.cameras[0] || ''; render(); last = homeSig(); setInterval(refresh, 4000) } catch (e) { console.error(e); $('#page').innerHTML = empty('alert', 'O Assis Vigia não respondeu', 'Ele pode estar iniciando. Tentando de novo em alguns segundos.'); return setTimeout(start, 4000) }
  for (let i = 0; i < 5; i++) try { const o = await api('options'); O = {...O, ...o}; pv ||= O.cameras[0] || ''; if (page != 'inicio') render(); break } catch { await new Promise(r => setTimeout(r, 4000)) }
}
start();
