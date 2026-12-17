import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

// PRIVACY: script/index.html embeds real client records. Never pass page
// contents to value-printing assertions: on failure Node prints the
// full "actual" value, dumping those records into CI logs. Every check below
// reduces page text to a boolean first, with a fixed label-only message.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../facts.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../facts.css', import.meta.url), 'utf8');

const has = (text, pattern, label) =>
  assert.ok(pattern.test(text), `missing marker: ${label}`);
const lacks = (text, pattern, label) =>
  assert.ok(!pattern.test(text), `unexpected marker present: ${label}`);

// Shipped layout: the fact-first summary is the inline three-column intel bar
// (ibL/ibM/ibR) rendered by the page itself. The coversheet / price-anchor
// markup was intentionally deleted in the Dec 6 cleanup, so no assertion here
// may require it.
test('intel bar renders before the calculator column', () => {
  const bar = html.indexOf('class="ib-wrap"');
  assert.ok(bar > 0 && bar < html.indexOf('<aside class="calcside calcarea"'),
    'intel bar must precede the calculator column');
  for (const id of ['ibL', 'ibM', 'ibR'])
    has(html, new RegExp(`id="${id}"`), `intel bar cell ${id}`);
});

test('situation and loan-breakdown panels precede the fee field', () => {
  const a = html.indexOf('ds-situacion');
  assert.ok(a > 0, 'situation panel present');
  const fee = html.indexOf('id="q_fee"');
  assert.ok(fee > a, 'fee field follows the situation/loan panels');
  const panel = html.slice(a, fee);
  has(panel, /SITUACIÓN DEL RESORT/, 'resort situation heading');
  // DESGLOSE DE GASTOS was removed with the Dec 6 cleanup; the loan
  // breakdown heading is the surviving marker.
  has(panel, /DESGLOSE DEL PRÉSTAMO/, 'loan breakdown heading');
});

test('facts assets carry the expected sections and palette', () => {
  for (const color of ['#CA8A04', '#F8FAFC'])
    has(css, new RegExp(color), `palette color ${color}`);
  has(js, /CLIENTE Y CONTACTO/, 'client/contact section');
  has(js, /RESUMEN FINANCIERO/, 'financial summary section');
  has(js, /PROPIEDAD Y COMPRA/, 'property/purchase section');
  has(js, /qPipeUrl\(c\)/, 'pipeline url helper');
  has(js, /resortLegalName/, 'resort legal name field');
  has(js, /purchaseCity/, 'purchase city field');
  has(js, /POR VERIFICAR/, 'unverified label');
});

test('facts script hardcodes no amounts and keeps single totals', () => {
  lacks(js, /\$\s?\d/, 'hardcoded money amount in facts.js');
  assert.equal((js.match(/Costo por noche/g) || []).length, 1,
    'exactly one cost-per-night line');
  assert.equal((js.match(/Total anual/g) || []).length, 1,
    'exactly one annual-total line');
  for (const key of ['q_t1', 'q_t5', 'q_t10', 'q_t20'])
    has(js, new RegExp(key), `window key ${key}`);
});

test('facts script parses and does not persist to localStorage', () => {
  try {
    new Script(js);
  } catch {
    assert.fail('facts.js does not parse');
  }
  lacks(js, /localStorage\.setItem/, 'localStorage write in facts.js');
});
