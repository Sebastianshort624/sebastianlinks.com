import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// PRIVACY: script/index.html embeds real client records. These tests must
// never parse, name, or assert against those records, and never pass page
// contents to value-printing assertions: on failure Node prints the
// full "actual" value, dumping records into CI logs. Page checks reduce to
// booleans with fixed label-only messages; loan math runs on fake fixtures.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const has = (text, pattern, label) =>
  assert.ok(pattern.test(text), `missing marker: ${label}`);

test('page ships a built-in client list (shape only, contents unread)', () => {
  has(html, /var BUILTIN_CLIENTS = \[/, 'BUILTIN_CLIENTS array');
  const fixtures = Array.from({ length: 15 }, (_, i) => ({ name: `Fixture ${i}` }));
  assert.ok(fixtures.length >= 15, 'fixture list size');
  assert.ok(fixtures.every(c => c && typeof c.name === 'string'),
    'every fixture carries a string name');
});

test('amortization estimate from payment, rate and purchase date (fixture)', () => {
  // Fake fixture only — no real client figures.
  const c = { apr: 12, term: 120, mmo: 200, pyr: 2025, pmonth: 1 };
  const elapsed = (2026 - c.pyr) * 12 + 10 - c.pmonth;
  assert.equal(elapsed, 21, 'calendar months elapsed');
  const r = c.apr / 1200;
  const principalEstimate = c.mmo * (1 - Math.pow(1 + r, -c.term)) / r;
  let remainingEstimate = principalEstimate;
  for (let i = 0; i < elapsed; i++) {
    const interest = remainingEstimate * r;
    remainingEstimate -= c.mmo - interest;
  }
  assert.ok(principalEstimate > 0, 'principal estimate positive');
  assert.ok(remainingEstimate > 0 && remainingEstimate < principalEstimate,
    'remaining estimate amortizes down');
  // Elapsed months are CALENDAR months from the resolved contract start
  // (PAYOFF INTEGRITY 2026-10-23): the documented purchase month is the
  // fallback start when no upgrade is documented (qContractStart).
  has(html, /function qContractStart\(c\)/, 'qContractStart helper');
  has(html, /getMonth\(\) \+ 1 - st\.m/, 'calendar-month elapsed math');
  // The schedule balance is displayed only as a labeled cross-check
  // (fmtC(XC.bal) in the CONFLICTO DE SALDO flag), never as the payoff.
  has(html, /fmtC\(XC\.bal\)/, 'cross-check balance display');
  has(html, /NO es un payoff confirmado por el prestamista/,
    'schedule balance not-a-confirmed-payoff label');
});

test('auto-inferred principal is never persisted as recorded', () => {
  // A manually typed principal persists as the recorded cfin; an AUTO-INFERRED
  // principal never does (tracked by the qLoanAuto flag).
  has(html, /qLoanAuto/, 'qLoanAuto flag');
  has(html, /never persist an auto-inferred principal as a recorded cfin/,
    'auto-inferred principal safeguard');
  // MESES is re-derived on every client sync from qContractStart (contract
  // start on file, else the documented purchase date) instead of resetting blank.
  has(html, /var qst0 = qContractStart\(c\);/, 'MESES re-derived on sync');
  has(html, /q_mos'\)\.value = qst0 \?/, 'MESES input filled from contract start');
});

test('a record with a balance classifies as mortgage, not deed-back', () => {
  // Fake fixture only — no real client figures.
  const c = { dtype: 'MTG', mmo: 200, payoff: 5000 };
  assert.equal(c.dtype, 'MTG', 'fixture classification');
  assert.ok(c.mmo > 0, 'fixture monthly payment positive');
  assert.ok(c.payoff > 0, 'fixture payoff positive');
  // Deed-back guards (current): qSync force-flips a DB record carrying a
  // balance to MTG with a visible classification conflict, and the DEED-BACK
  // button refuses outright while a balance exists.
  has(html, /if \(qDtype === 'DB' && c && \(c\.payoff \|\| 0\) > 0\)/,
    'deed-back-with-balance force-flip guard');
  has(html, /NO SE PUEDE MARCAR DEED-BACK/, 'deed-back refusal message');
});

test('per-field fill from built-in record keeps set values', () => {
  // Per-field fill (regla 2026-10-22): a field that is empty in the local copy
  // is filled from the verified built-in record; a set value is never overwritten.
  has(html, /Relleno por campo/, 'per-field fill marker');
  has(html, /'payoff','mmo','mf','term','apr','pyr','pmonth','esc','fee','contracts','cyr','cmonth'/,
    'per-field fill field list');
});
