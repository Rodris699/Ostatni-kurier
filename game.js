(function () {
  const core = window.GameCore;
  let state = core.createInitialState();
  let soundOn = false;
  let audio = null;
  let toastTimer = null;

  const byId = function (id) { return document.getElementById(id); };
  const els = {
    statDay: byId('statDay'),
    statMoney: byId('statMoney'),
    statTime: byId('statTime'),
    statBattery: byId('statBattery'),
    statCapacity: byId('statCapacity'),
    statReputation: byId('statReputation'),
    soundToggle: byId('soundToggle'),
    ordersCount: byId('ordersCount'),
    ordersList: byId('ordersList'),
    locationName: byId('locationName'),
    map: byId('map'),
    mapHint: byId('mapHint'),
    travelActions: byId('travelActions'),
    locationCard: byId('locationCard'),
    deliveryList: byId('deliveryList'),
    rechargeBtn: byId('rechargeBtn'),
    endDayBtn: byId('endDayBtn'),
    logList: byId('logList'),
    eventModal: byId('eventModal'),
    eventTitle: byId('eventTitle'),
    eventText: byId('eventText'),
    eventChoices: byId('eventChoices'),
    summaryModal: byId('summaryModal'),
    summaryEyebrow: byId('summaryEyebrow'),
    summaryTitle: byId('summaryTitle'),
    summaryContent: byId('summaryContent'),
    summaryActions: byId('summaryActions'),
    toast: byId('toast')
  };

  function formatTime(minutes) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (!hours) return rest + ' min';
    return hours + ' h ' + rest + ' min';
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { els.toast.hidden = true; }, 4200);
  }

  function act(action, withSound) {
    try {
      state = action(state);
      if (withSound) playCreak();
      render();
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderStats() {
    els.statDay.textContent = state.day;
    els.statMoney.textContent = state.money + ' zł';
    els.statTime.textContent = formatTime(state.minutesLeft);
    els.statBattery.textContent = state.battery + '%';
    els.statCapacity.textContent = core.getUsedCapacity(state) + ' / ' + state.capacity;
    els.statReputation.textContent = state.reputation;
  }

  function renderOrders() {
    els.ordersCount.textContent = state.availableOrders.length + ' aktywne';
    els.ordersList.innerHTML = '';
    if (!state.availableOrders.length) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = state.phase === 'summary' || state.phase === 'gameOver' ? 'Tablica jest pusta do końca dnia.' : 'Wszystkie zlecenia są już w sakwach.';
      els.ordersList.appendChild(empty);
      return;
    }
    state.availableOrders.forEach(function (order) {
      const card = document.createElement('article');
      card.className = 'order-card';
      const location = core.getLocation(order.location);
      const full = core.getUsedCapacity(state) + order.size > state.capacity;
      const disabled = state.phase !== 'playing' || state.currentLocation !== 'hub' || full;
      card.innerHTML =
        '<h3>' + order.item + '</h3>' +
        '<p>' + order.description + '</p>' +
        '<div class="order-meta">' +
          '<span class="tag">' + location.name + '</span>' +
          '<span class="tag">sakwy: ' + order.size + '</span>' +
          '<span class="tag good">' + order.reward + ' zł</span>' +
          (order.fragile ? '<span class="tag warning">delikatne</span>' : '') +
          (order.special === 'letter' ? '<span class="tag warning">nie otwieraj</span>' : '') +
        '</div>';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = full ? 'Za dużo w sakwach' : 'Przyjmij zlecenie';
      button.disabled = disabled;
      button.addEventListener('click', function () { act(function (current) { return core.acceptOrder(current, order.id); }); });
      card.appendChild(button);
      els.ordersList.appendChild(card);
    });
  }

  function svgElement(name, attributes) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.keys(attributes || {}).forEach(function (key) {
      element.setAttribute(key, attributes[key]);
    });
    return element;
  }

  function renderMap() {
    els.map.innerHTML = '';
    core.EDGES.forEach(function (edge) {
      const from = core.getLocation(edge.from);
      const to = core.getLocation(edge.to);
      const classes = ['map-edge'];
      if (edge.flooded) classes.push('flooded');
      if (edge.patrol >= 0.2) classes.push('patrol');
      const line = svgElement('line', {
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        class: classes.join(' ')
      });
      els.map.appendChild(line);
    });

    const adjacent = state.phase === 'playing' ? core.getAdjacent(state.currentLocation) : [];
    core.LOCATIONS.forEach(function (location) {
      const isCurrent = location.id === state.currentLocation;
      const isAdjacent = adjacent.some(function (item) { return item.location.id === location.id; });
      const group = svgElement('g', {
        class: 'map-node' + (isCurrent ? ' current' : '') + (isAdjacent ? ' adjacent' : ''),
        transform: 'translate(' + location.x + ' ' + location.y + ')'
      });
      group.appendChild(svgElement('circle', { r: 18 }));
      const label = svgElement('text', { y: 38 });
      label.textContent = location.name;
      group.appendChild(label);
      const acceptedHere = core.getAcceptedAt(state, location.id).length;
      if (acceptedHere) {
        const sub = svgElement('text', { y: 55, class: 'node-sub' });
        sub.textContent = acceptedHere + ' paczka/paczki';
        group.appendChild(sub);
      }
      if (isAdjacent) {
        group.addEventListener('click', function () {
          act(function (current) { return core.travel(current, location.id); }, true);
        });
      }
      els.map.appendChild(group);
    });

    els.locationName.textContent = core.getLocation(state.currentLocation).name;
    if (state.phase === 'event') {
      els.mapHint.textContent = 'Najpierw podejmij decyzję w aktualnym zdarzeniu.';
    } else if (state.currentLocation === 'hub') {
      els.mapHint.textContent = 'Wybierz zlecenia na tablicy, a potem kliknij sąsiedni punkt na mapie.';
    } else {
      els.mapHint.textContent = 'Kliknij sąsiedni punkt, aby jechać dalej. Zalane trasy zużywają więcej czasu i baterii.';
    }

    els.travelActions.innerHTML = '';
    if (state.phase !== 'playing') return;
    adjacent.forEach(function (item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = item.location.name + ' · ' + item.minutes + ' min · ' + item.battery + '%' + (item.edge.flooded ? ' · zalane' : '');
      button.addEventListener('click', function () {
        act(function (current) { return core.travel(current, item.location.id); }, true);
      });
      els.travelActions.appendChild(button);
    });
  }

  function renderLocation() {
    const location = core.getLocation(state.currentLocation);
    els.locationCard.innerHTML =
      '<div class="location-name">' + location.name + '</div>' +
      '<p class="location-description">' + location.description + '</p>';
    els.deliveryList.innerHTML = '';
    const here = core.getAcceptedAt(state, state.currentLocation);
    here.forEach(function (order) {
      const card = document.createElement('div');
      card.className = 'delivery-card';
      card.innerHTML =
        '<h3>' + order.item + '</h3>' +
        '<p>' + (order.damaged ? 'Paczka jest zawilgocona. Zarobek będzie niższy.' : 'Paczka jest gotowa do wydania.') + '</p>';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Wydaj paczkę · ' + order.reward + ' zł';
      button.disabled = state.phase !== 'playing';
      button.addEventListener('click', function () { act(function (current) { return core.deliverOrder(current, order.id); }); });
      card.appendChild(button);
      els.deliveryList.appendChild(card);
    });
    if (!here.length && state.acceptedOrders.length) {
      const waiting = document.createElement('p');
      waiting.className = 'muted';
      waiting.textContent = 'Pozostałe paczki czekają w: ' + state.acceptedOrders.map(function (order) { return core.getLocation(order.location).name; }).join(', ') + '.';
      els.deliveryList.appendChild(waiting);
    }
    els.rechargeBtn.disabled = state.phase !== 'playing' || state.currentLocation !== 'hub' || state.battery >= 100 || state.money < 12 || state.minutesLeft < 30;
    els.endDayBtn.disabled = state.phase !== 'playing';
  }

  function renderLog() {
    els.logList.innerHTML = '';
    state.log.slice(-10).reverse().forEach(function (entry) {
      const item = document.createElement('li');
      item.textContent = entry;
      els.logList.appendChild(item);
    });
  }

  function renderModals() {
    const eventOpen = state.phase === 'event' && state.currentEvent;
    els.eventModal.hidden = !eventOpen;
    if (eventOpen) {
      els.eventTitle.textContent = state.currentEvent.title;
      els.eventText.textContent = state.currentEvent.text;
      els.eventChoices.innerHTML = '';
      state.currentEvent.choices.forEach(function (choice) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = choice.label;
        button.addEventListener('click', function () { act(function (current) { return core.resolveEvent(current, choice.id); }); });
        els.eventChoices.appendChild(button);
      });
    }

    const summaryOpen = state.phase === 'summary' || state.phase === 'gameOver';
    els.summaryModal.hidden = !summaryOpen;
    if (!summaryOpen || !state.lastSummary) return;
    const summary = state.lastSummary;
    const failed = state.phase === 'gameOver';
    els.summaryEyebrow.textContent = failed ? 'Koniec gry' : 'Raport dnia';
    els.summaryTitle.textContent = failed ? 'Nie starczyło na rachunki' : 'Dzień ' + summary.day + ' zamknięty';
    els.summaryContent.innerHTML =
      '<div class="summary-grid">' +
        '<span>Dostarczone paczki</span><strong>' + summary.delivered + '</strong>' +
        '<span>Zarobek z dostaw</span><strong>' + summary.earned + ' zł</strong>' +
        '<span>Prąd</span><strong>−' + summary.electricity + ' zł</strong>' +
        '<span>Naprawy sprzętu</span><strong>−' + summary.repairs + ' zł</strong>' +
        '<span>Niedostarczone zlecenia</span><strong>' + summary.undelivered + '</strong>' +
        '<span>Stan konta</span><strong>' + state.money + ' zł</strong>' +
      '</div>' +
      '<p>' + (failed ? 'Miasto wciąż czeka, ale twój dzień kuriera się skończył.' : 'Możesz zacząć kolejny dzień z nowymi zleceniami.') + '</p>';
    els.summaryActions.innerHTML = '';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = failed ? 'Zacznij od nowa' : 'Następny dzień';
    button.addEventListener('click', function () {
      act(failed ? function () { return core.restart(); } : function (current) { return core.nextDay(current); });
    });
    els.summaryActions.appendChild(button);
  }

  function render() {
    renderStats();
    renderOrders();
    renderMap();
    renderLocation();
    renderLog();
    renderModals();
  }

  function setupAudio() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    const context = new AudioContext();
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * 0.35;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1000;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    source.start();
    return { context: context, gain: gain };
  }

  function playCreak() {
    if (!soundOn || !audio) return;
    const context = audio.context;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(95, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(55, context.currentTime + 0.18);
    gain.gain.setValueAtTime(0.025, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.2);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.22);
  }

  els.soundToggle.addEventListener('click', function () {
    if (!audio) audio = setupAudio();
    if (!audio) {
      showToast('Ta przeglądarka nie obsługuje generowanego dźwięku.');
      return;
    }
    soundOn = !soundOn;
    audio.context.resume();
    audio.gain.gain.setTargetAtTime(soundOn ? 0.055 : 0, audio.context.currentTime, 0.08);
    els.soundToggle.textContent = 'Dźwięk: ' + (soundOn ? 'wł.' : 'wył.');
    if (soundOn) playCreak();
  });

  els.rechargeBtn.addEventListener('click', function () { act(core.recharge); });
  els.endDayBtn.addEventListener('click', function () { act(core.endDay); });

  render();
})();
