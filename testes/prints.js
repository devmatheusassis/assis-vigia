// Refaz os prints da documentação com a casa fictícia. Antes: FUSO=Asia/Tokyo python testes/simular.py (escolha um fuso em que seja dia). Com IDIOMA=en nos dois, saem os prints em inglês.
const {chromium} = require('playwright'), EN = process.env.IDIOMA == 'en', D = __dirname + '/../docs/imagens/' + (EN ? 'en/' : ''), U = 'http://localhost:' + (process.env.PORTA || 8099), Z = process.env.FUSO || 'America/Sao_Paulo';
(async () => {
  const b = await chromium.launch(), erros = [];
  const abre = async (w, h, tema) => { const p = await (await b.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 2, locale: EN ? 'en-US' : 'pt-BR', timezoneId: Z, extraHTTPHeaders: {'X-Remote-User-Id': 'ana', 'X-Remote-User-Display-Name': 'Ana'}})).newPage(); p.on('pageerror', e => erros.push(e.message)); await p.goto(U + '/painel?tema=' + tema); await p.waitForTimeout(2500); return [p, p.frames()[1]] };
  const foto = async (p, n) => { await p.waitForTimeout(900); await p.screenshot({path: D + n + '.jpg', type: 'jpeg', quality: 86}) };
  await Promise.all([
    (async () => { const [p, f] = await abre(412, 880, 'escuro'), vai = (v, n) => f.evaluate(v => { A.go(v) }, v).then(() => foto(p, n));
      await foto(p, 'inicio'); await vai('eventos', 'eventos');
      await f.locator('.ev .pic').first().click(); await foto(p, 'foto'); await p.evaluate(() => history.back()); await p.waitForTimeout(400);
      await vai('analise', 'analise'); await vai('autom', 'automacoes'); await vai('ajustes', 'ajustes'); await vai('ajustes~cam~camera.entrada', 'camera');
      await f.evaluate(() => { A.go('inicio') }); await p.waitForTimeout(500); await f.locator('input[data-b=enabled]').click(); await foto(p, 'confirmacao'); await f.locator('.keep').click(); await p.waitForTimeout(500);
      await f.evaluate(() => { put('retention', 30) }); await p.waitForTimeout(1200); await f.evaluate(() => { put('night_end', '06:00') }); await p.waitForTimeout(1200); await p.waitForTimeout(2500); await vai('ajustes~mudancas', 'alteracoes') })(),
    (async () => { const [p] = await abre(1280, 800, 'escuro'); await foto(p, 'computador') })(),
    (async () => { const [p, f] = await abre(1280, 800, 'claro'); await f.evaluate(() => { A.go('eventos') }); await foto(p, 'computador-claro') })()]);
  console.log('erros:', erros); await b.close();
})();
