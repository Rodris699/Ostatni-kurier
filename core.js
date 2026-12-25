(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GameCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const LOCATIONS = [
    { id: 'hub', name: 'Baza', x: 90, y: 260, description: 'Rower, sakwy i tablica zleceń.' },
    { id: 'apteka', name: 'Apteka', x: 250, y: 90, description: 'Światło świeci tylko w oknie.' },
    { id: 'vhs', name: 'Sklep VHS', x: 450, y: 150, description: 'Kasety czekają na ostatnich klientów.' },
    { id: 'mieszkanie', name: 'Mieszkanie', x: 250, y: 330, description: 'Ktoś czeka na list, którego nie wolno otworzyć.' },
    { id: 'nadajnik', name: 'Nadajnik', x: 650, y: 90, description: 'Ostatni punkt, gdzie jeszcze coś nadaje.' },
    { id: 'szkola', name: 'Szkoła', x: 650, y: 340, description: 'Zalane korytarze i ciche klasy.' }
  ];

  const EDGES = [
    { from: 'hub', to: 'apteka', minutes: 35, battery: 12, flooded: false, patrol: 0.08 },
    { from: 'hub', to: 'mieszkanie', minutes: 25, battery: 8, flooded: true, patrol: 0.05 },
    { from: 'hub', to: 'vhs', minutes: 45, battery: 15, flooded: false, patrol: 0.18 },
    { from: 'apteka', to: 'vhs', minutes: 20, battery: 6, flooded: true, patrol: 0.08 },
    { from: 'apteka', to: 'nadajnik', minutes: 40, battery: 12, flooded: false, patrol: 0.22 },
    { from: 'mieszkanie', to: 'vhs', minutes: 30, battery: 10, flooded: true, patrol: 0.08 },
    { from: 'mieszkanie', to: 'szkola', minutes: 35, battery: 10, flooded: false, patrol: 0.14 },
    { from: 'vhs', to: 'nadajnik', minutes: 25, battery: 8, flooded: false, patrol: 0.18 },
    { from: 'vhs', to: 'szkola', minutes: 30, battery: 9, flooded: true, patrol: 0.1 },
    { from: 'nadajnik', to: 'szkola', minutes: 35, battery: 10, flooded: true, patrol: 0.28 }
  ];

  const ORDER_TEMPLATES = [
    { key: 'leki', location: 'apteka', item: 'Leki', size: 2, reward: 35, fragile: false, description: 'Leki dla dyżurnego farmaceuty.' },
    { key: 'kasety', location: 'vhs', item: 'Kasety VHS', size: 3, reward: 32, fragile: true, description: 'Stare kasety. Nie wolno ich zamoczyć.' },
    { key: 'list', location: 'mieszkanie', item: 'List', size: 1, reward: 22, fragile: false, special: 'letter', description: 'List, którego nie powinieneś otwierać.' },
    { key: 'baterie', location: 'nadajnik', item: 'Baterie', size: 2, reward: 28, fragile: false, description: 'Baterie dla ostatniej nadającej stacji.' },
    { key: 'podreczniki', location: 'szkola', item: 'Podręczniki', size: 3, reward: 34, fragile: true, description: 'Podręczniki dla szkolnej biblioteki.' },
    { key: 'herbata', location: 'mieszkanie', item: 'Herbata', size: 1, reward: 18, fragile: false, description: 'Thermos herbaty dla kogoś na górze.' }
  ];

  const GENERIC_EVENTS = [
    {
      id: 'stranger',
      title: 'Ktoś na przejściu',
      text: 'Na zalanym przejściu stoi starsza osoba z torbą. Woda sięga jej do kostek.',
      choices: [
        { id: 'help', label: 'Zatrzymaj się i pomóż', effects: { minutesLeft: -20, battery: -5, reputation: 1 }, log: 'Pomogłeś nieznajomemu. Straciłeś czas, ale dzielnica zapamięta.' },
        { id: 'leave', label: 'Jedź dalej', effects: { reputation: -1 }, log: 'Nie zatrzymałeś się. Cisza za plecami robi swoje.' }
      ]
    },
    {
      id: 'patrol',
      title: 'Patrol na ulicy',
      text: 'Dwie sylwetki wychodzą z bramy. Mają latarki i listę kontrolną.',
      choices: [
        { id: 'hide', label: 'Schowaj się i poczekaj', effects: { minutesLeft: -15 }, log: 'Przeczekałeś patrol. Godziny uciekły.' },
        { id: 'run', label: 'Przejedź prosto przez kontrolę', effects: { money: -15, reputation: -1 }, log: 'Zapłaciłeś mandat i straciłeś sympatię dzielnicy.' }
      ]
    },
    {
      id: 'storm',
      title: 'Załamanie pogody',
      text: 'Deszcz uderza w kaptur. Łańcuch zaczyna szwankować.',
      choices: [
        { id: 'shelter', label: 'Odczekaj pod daszkiem', effects: { minutesLeft: -10, battery: 5 }, log: 'Odczekałeś burzę. Latarka odzyskała trochę siły.' },
        { id: 'continue', label: 'Jedź dalej', effects: { battery: -5 }, log: 'Przemokłeś do nitki. Bateria szybciej traci energię.' }
      ]
    }
  ];

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function makeOrders(day) {
    return ORDER_TEMPLATES.map(function (template) {
      return Object.assign({}, template, {
        id: template.key + '-' + day,
        reward: template.reward + (day - 1) * 4
      });
    });
  }

  function createInitialState() {
    return {
      day: 1,
      phase: 'playing',
      money: 70,
      battery: 100,
      minutesLeft: 420,
      capacity: 6,
      reputation: 0,
      currentLocation: 'hub',
      availableOrders: makeOrders(1),
      acceptedOrders: [],
      deliveredOrders: [],
      flags: {},
      currentEvent: null,
      lastSummary: null,
      stats: { flooded: 0, repairs: 0, delivered: 0, earned: 0, events: 0 },
      log: ['Dzień 1. Miasto jest zalane, a sieć nie działa. Tablica zleceń czeka.']
    };
  }

  function addLog(state, text) {
    state.log.push('Dzień ' + state.day + ': ' + text);
  }

  function getLocation(id) {
    return LOCATIONS.find(function (location) { return location.id === id; });
  }

  function getEdge(from, to) {
    return EDGES.find(function (edge) {
      return (edge.from === from && edge.to === to) || (edge.from === to && edge.to === from);
    });
  }

  function getAdjacent(locationId) {
    return EDGES.filter(function (edge) {
      return edge.from === locationId || edge.to === locationId;
    }).map(function (edge) {
      return {
        location: getLocation(edge.from === locationId ? edge.to : edge.from),
        edge: edge,
        minutes: edge.minutes + (edge.flooded ? 10 : 0),
        battery: edge.battery + (edge.flooded ? 5 : 0)
      };
    });
  }

  function getUsedCapacity(state) {
    return state.acceptedOrders.reduce(function (sum, order) { return sum + order.size; }, 0);
  }

  function getAcceptedAt(state, locationId) {
    return state.acceptedOrders.filter(function (order) { return order.location === locationId; });
  }

  function acceptOrder(state, orderId) {
    const next = clone(state);
    if (next.phase !== 'playing') throw new Error('Teraz nie można przyjąć zlecenia.');
    if (next.currentLocation !== 'hub') throw new Error('Zlecenia przyjmujesz tylko w bazie.');
    const index = next.availableOrders.findIndex(function (order) { return order.id === orderId; });
    if (index === -1) throw new Error('To zlecenie nie jest już dostępne.');
    const order = next.availableOrders[index];
    if (getUsedCapacity(next) + order.size > next.capacity) throw new Error('Sakwy nie mają wystarczająco miejsca.');
    next.availableOrders.splice(index, 1);
    next.acceptedOrders.push(order);
    addLog(next, 'Przyjąłeś zlecenie: ' + order.item + ' → ' + getLocation(order.location).name + '.');
    return next;
  }

  function createEvent(state, rng) {
    const hasLetter = state.acceptedOrders.some(function (order) { return order.special === 'letter'; }) && !state.flags.letterResolved;
    const pool = GENERIC_EVENTS.slice();
    if (hasLetter) {
      pool.push({
        id: 'letter',
        title: 'List w sakwie',
        text: 'Kopertę można otworzyć. Nikt nie widzi, a ciekawość jest silniejsza niż zasady.',
        choices: [
          { id: 'open', label: 'Otwórz list', effects: { reputation: -1 }, log: 'Przeczytałeś list. Wieczorem poczujesz się inaczej.', flag: 'letterOpened' },
          { id: 'seal', label: 'Zostaw zaklejony', effects: { reputation: 1 }, log: 'Dostarczyłeś list bez czytania. To coś znaczy.' }
        ]
      });
    }
    return pool[Math.floor(rng() * pool.length)];
  }

  function applyEffects(state, effects) {
    if (effects.money) state.money += effects.money;
    if (effects.reputation) state.reputation += effects.reputation;
    if (effects.minutesLeft) state.minutesLeft = Math.max(0, state.minutesLeft + effects.minutesLeft);
    if (effects.battery) state.battery = Math.max(0, Math.min(100, state.battery + effects.battery));
  }

  function settleDay(state) {
    const electricity = 8 + state.day * 2;
    const repairs = state.stats.repairs;
    const undelivered = state.acceptedOrders.length;
    state.money -= electricity + repairs;
    state.reputation -= undelivered;
    state.lastSummary = {
      day: state.day,
      electricity: electricity,
      repairs: repairs,
      undelivered: undelivered,
      delivered: state.stats.delivered,
      earned: state.stats.earned
    };
    state.acceptedOrders = [];
    state.availableOrders = [];
    state.currentEvent = null;
    state.phase = state.money < 0 ? 'gameOver' : 'summary';
    addLog(state, 'Koniec dnia. Prąd: ' + electricity + ' zł, naprawy: ' + repairs + ' zł.');
    return state;
  }

  function travel(state, locationId, rng) {
    const next = clone(state);
    const random = rng || Math.random;
    if (next.phase !== 'playing') throw new Error('Najpierw rozstrzygnij bieżące zdarzenie.');
    if (locationId === next.currentLocation) throw new Error('Już jesteś w tym miejscu.');
    const edge = getEdge(next.currentLocation, locationId);
    if (!edge) throw new Error('Nie ma bezpośredniego połączenia. Wybierz sąsiedni punkt.');
    const minutes = edge.minutes + (edge.flooded ? 10 : 0);
    const battery = edge.battery + (edge.flooded ? 5 : 0);
    if (minutes > next.minutesLeft) throw new Error('Na tę trasę nie starczy czasu.');
    if (battery > next.battery) throw new Error('Za mało baterii na tę trasę. Wróć do bazy i naładuj latarkę.');
    next.minutesLeft -= minutes;
    next.battery -= battery;
    next.currentLocation = locationId;
    if (edge.flooded) {
      next.stats.flooded += 1;
      next.stats.repairs += 4;
      next.acceptedOrders.forEach(function (order) {
        if (order.fragile) order.damaged = true;
      });
      addLog(next, 'Zalało ulicę do ' + getLocation(locationId).name + '. Sprzęt i paczki są narażone.');
    } else {
      addLog(next, 'Dotarłeś do: ' + getLocation(locationId).name + '.');
    }
    const risk = edge.patrol + (edge.flooded ? 0.08 : 0);
    if (random() < risk) {
      next.phase = 'event';
      next.currentEvent = createEvent(next, random);
      next.stats.events += 1;
    }
    if (next.minutesLeft <= 0) return settleDay(next);
    return next;
  }

  function resolveEvent(state, choiceId) {
    const next = clone(state);
    if (next.phase !== 'event' || !next.currentEvent) throw new Error('Nie ma aktywnego zdarzenia.');
    const choice = next.currentEvent.choices.find(function (item) { return item.id === choiceId; });
    if (!choice) throw new Error('Taka decyzja nie jest dostępna.');
    applyEffects(next, choice.effects);
    if (choice.flag) next.flags[choice.flag] = true;
    if (next.currentEvent.id === 'letter') next.flags.letterResolved = true;
    addLog(next, choice.log);
    next.currentEvent = null;
    next.phase = 'playing';
    if (next.minutesLeft <= 0) return settleDay(next);
    return next;
  }

  function deliverOrder(state, orderId) {
    const next = clone(state);
    if (next.phase !== 'playing') throw new Error('Najpierw rozstrzygnij bieżące zdarzenie.');
    const index = next.acceptedOrders.findIndex(function (order) { return order.id === orderId; });
    if (index === -1) throw new Error('Nie masz tego zlecenia w sakwach.');
    const order = next.acceptedOrders[index];
    if (order.location !== next.currentLocation) throw new Error('To zlecenie dostarczysz w innym miejscu.');
    let reward = order.reward;
    let reputation = 1;
    if (order.damaged) {
      reward = Math.floor(reward / 2);
      addLog(next, order.item + ' uległy zawilgoceniu. Klient zapłacił mniej.');
    }
    if (order.special === 'letter') {
      if (next.flags.letterOpened) {
        reward += 15;
        reputation = -2;
        addLog(next, 'List został otwarty. Klient zapłacił, ale nie ufa już kurierowi.');
      } else {
        reward += 5;
        reputation = 2;
        addLog(next, 'List dotarł nienaruszony. To gest, który coś zmienia.');
      }
    }
    next.acceptedOrders.splice(index, 1);
    next.deliveredOrders.push(order);
    next.money += reward;
    next.reputation += reputation;
    next.stats.delivered += 1;
    next.stats.earned += reward;
    addLog(next, 'Dostarczono: ' + order.item + '. Zarobek: ' + reward + ' zł.');
    return next;
  }

  function recharge(state) {
    const next = clone(state);
    if (next.phase !== 'playing') throw new Error('Teraz nie można ładować.');
    if (next.currentLocation !== 'hub') throw new Error('Latarkę ładujesz tylko w bazie.');
    if (next.battery >= 100) throw new Error('Bateria jest już pełna.');
    if (next.money < 12) throw new Error('Brakuje 12 zł na prąd.');
    if (next.minutesLeft < 30) throw new Error('Za mało czasu na ładowanie.');
    next.money -= 12;
    next.minutesLeft -= 30;
    next.battery = 100;
    addLog(next, 'Naładowano latarkę. Koszt prądu: 12 zł, czas: 30 min.');
    if (next.minutesLeft <= 0) return settleDay(next);
    return next;
  }

  function endDay(state) {
    const next = clone(state);
    if (next.phase !== 'playing') throw new Error('Najpierw rozstrzygnij bieżące zdarzenie.');
    return settleDay(next);
  }

  function nextDay(state) {
    const next = clone(state);
    if (next.phase !== 'summary') throw new Error('Dzień nie został jeszcze rozliczony.');
    next.day += 1;
    next.phase = 'playing';
    next.minutesLeft = 420;
    next.battery = 100;
    next.currentLocation = 'hub';
    next.availableOrders = makeOrders(next.day);
    next.acceptedOrders = [];
    next.deliveredOrders = [];
    next.flags = {};
    next.currentEvent = null;
    next.lastSummary = null;
    next.stats = { flooded: 0, repairs: 0, delivered: 0, earned: 0, events: 0 };
    addLog(next, 'Nowy dzień. Bateria naładowana, tablica zleceń znów pełna.');
    return next;
  }

  function restart() {
    return createInitialState();
  }

  return {
    LOCATIONS: LOCATIONS,
    EDGES: EDGES,
    createInitialState: createInitialState,
    getLocation: getLocation,
    getEdge: getEdge,
    getAdjacent: getAdjacent,
    getUsedCapacity: getUsedCapacity,
    getAcceptedAt: getAcceptedAt,
    acceptOrder: acceptOrder,
    travel: travel,
    resolveEvent: resolveEvent,
    deliverOrder: deliverOrder,
    recharge: recharge,
    endDay: endDay,
    nextDay: nextDay,
    restart: restart
  };
});
