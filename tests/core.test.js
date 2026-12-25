const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');

test('przyjmowanie zleceń zużywa miejsce w sakwach', () => {
  const initial = core.createInitialState();
  let state = core.acceptOrder(initial, 'kasety-1');
  state = core.acceptOrder(state, 'podreczniki-1');
  assert.equal(core.getUsedCapacity(state), 6);
  assert.throws(() => core.acceptOrder(state, 'leki-1'), /Sakwy/);
  assert.equal(initial.acceptedOrders.length, 0);
});

test('zlecenia można przyjmować tylko w bazie', () => {
  let state = core.createInitialState();
  state = core.travel(state, 'apteka', () => 0.99);
  assert.throws(() => core.acceptOrder(state, 'leki-1'), /bazie/);
});

test('zalana trasa zużywa więcej zasobów i uszkadza delikatne paczki', () => {
  let state = core.createInitialState();
  state = core.acceptOrder(state, 'kasety-1');
  state = core.travel(state, 'mieszkanie', () => 0.99);
  assert.equal(state.minutesLeft, 385);
  assert.equal(state.battery, 87);
  assert.equal(state.stats.repairs, 4);
  assert.equal(state.acceptedOrders[0].damaged, true);
  state = core.travel(state, 'vhs', () => 0.99);
  state = core.deliverOrder(state, 'kasety-1');
  assert.equal(state.stats.earned, 16);
  assert.equal(state.money, 86);
});

test('nienaruszony list daje dodatkową reputację', () => {
  let state = core.createInitialState();
  state = core.acceptOrder(state, 'list-1');
  state = core.travel(state, 'mieszkanie', () => 0.99);
  state = core.deliverOrder(state, 'list-1');
  assert.equal(state.money, 97);
  assert.equal(state.reputation, 2);
  assert.equal(state.flags.letterOpened, undefined);
});

test('list można otworzyć w zdarzeniu i zmienia to wynik dostawy', () => {
  let state = core.createInitialState();
  state = core.acceptOrder(state, 'list-1');
  const randomValues = [0, 0.99];
  state = core.travel(state, 'mieszkanie', () => randomValues.shift());
  assert.equal(state.phase, 'event');
  assert.equal(state.currentEvent.id, 'letter');
  state = core.resolveEvent(state, 'open');
  assert.equal(state.flags.letterOpened, true);
  state = core.deliverOrder(state, 'list-1');
  assert.equal(state.money, 107);
  assert.equal(state.reputation, -3);
});

test('zdarzenie losowe pozwala pomóc komuś kosztem czasu', () => {
  let state = core.createInitialState();
  const randomValues = [0, 0];
  state = core.travel(state, 'apteka', () => randomValues.shift());
  assert.equal(state.currentEvent.id, 'stranger');
  state = core.resolveEvent(state, 'help');
  assert.equal(state.minutesLeft, 365);
  assert.equal(state.battery, 83);
  assert.equal(state.reputation, 1);
  assert.equal(state.phase, 'playing');
});

test('koniec dnia nalicza prąd i przygotowuje kolejny dzień', () => {
  let state = core.endDay(core.createInitialState());
  assert.equal(state.phase, 'summary');
  assert.equal(state.money, 60);
  assert.equal(state.lastSummary.electricity, 10);
  state = core.nextDay(state);
  assert.equal(state.day, 2);
  assert.equal(state.phase, 'playing');
  assert.equal(state.battery, 100);
  assert.equal(state.minutesLeft, 420);
  assert.equal(state.availableOrders.length, 6);
});

test('ładowanie latarki kosztuje pieniądze i czas', () => {
  let state = core.createInitialState();
  state = core.travel(state, 'apteka', () => 0.99);
  state = core.travel(state, 'hub', () => 0.99);
  state = core.recharge(state);
  assert.equal(state.battery, 100);
  assert.equal(state.money, 58);
  assert.equal(state.minutesLeft, 320);
});
