(() => {
  'use strict';

  const engine = window.BattleEngine;
  const find = id => document.getElementById(id);
  const screens = [...document.querySelectorAll('[data-screen]')];
  const arena = find('arenaCanvas').closest('.arena');
  const actionButton = find('turnAction');
  const turnTitle = find('turnTitle');
  const turnText = find('turnText');
  const dialog = find('questionPanel');
  const questionTitle = find('questionTitle');
  const questionContext = find('questionContext');
  const cancelQuestion = find('cancelQuestion');
  const questionAction = find('questionAction');
  const answers = find('answers');
  const feedback = find('feedback');
  const log = find('battleLog');
  const impact = find('arenaImpact');
  const soundButton = find('sound');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sampleCode = 'BIONOVA-DEMO';

  // Nimbel conserva los datos de combate del catálogo de la Liga. El encuentro
  // breve con Caelix usa un perfil de muestra y el motor de la Liga sin cambios.
  const nimbel = {
    id: 'B001', name: 'Nimbel', type: 'Aurora', skill: 'Destello del sendero',
    stats: { vida: 42, analisis: 46, evidencia: 40, comunicacion: 62, energia: 55 }
  };
  const mission = {
    id: 'umbral-demo',
    phases: [{
      id: 'B023', name: 'Caelix', type: 'Umbral', baseHp: 20,
      moves: [
        { name: 'Pulso del Umbral', kind: 'attack', power: 29 },
        { name: 'Estela de la gruta', kind: 'attack', power: 24 },
        { name: 'Oleada del Umbral', kind: 'attack', power: 32 }
      ]
    }]
  };
  const turns = [
    {
      action: 'guard',
      title: 'Defiende a Nimbel',
      button: 'Defender',
      icon: '⬡',
      effectButton: 'Ver la defensa',
      question: '¿Cómo evaluarías el efecto de la luz?',
      context: 'Un curso quiere saber si la luz cambia el crecimiento de los porotos. ¿Qué condiciones debería comparar?',
      choices: [
        'Igual luz y distinto riego.',
        'Distinta luz e igual riego.',
        'Distinta luz y distinto riego.'
      ],
      answer: 1,
      explanation: 'Si solo cambia la luz y mantienes iguales las demás condiciones, puedes evaluar su efecto en el crecimiento.',
      success: 'Defensa activada.'
    },
    {
      action: 'skill',
      title: 'Lanza el Destello del sendero',
      button: 'Usar habilidad',
      icon: '✦',
      effectButton: 'Ver el ataque',
      question: '¿Qué conclusión permiten los datos?',
      context: 'Tras la prueba, las plantas con más luz crecieron 12 cm y las de menos luz, 7 cm.',
      choices: [
        'En esta prueba, el grupo con más luz creció 5 cm más.',
        'Más luz siempre duplica el crecimiento.',
        'El grupo con menos luz creció un 5 % menos.'
      ],
      answer: 0,
      explanation: 'La diferencia es de 5 cm. Los datos permiten comparar estos grupos bajo las condiciones de la prueba.',
      success: 'Habilidad activada.'
    }
  ];

  let renderer;
  let battle;
  let challenge = 0;
  let capturesInProgress = false;
  let resolving = false;
  let soundEnabled = false;
  let currentSound;

  function playSound(name) {
    if (!soundEnabled) return;
    if (currentSound) currentSound.pause();
    currentSound = new Audio('assets/audio/' + name + '.mp3');
    currentSound.volume = 0.38;
    currentSound.play().catch(() => {});
  }

  function routeStep(id, statusId, active, complete, completeLabel) {
    const step = find(id);
    step.classList.toggle('is-done', complete);
    if (active) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
    find(statusId).textContent = complete ? completeLabel : '';
  }

  function show(screen) {
    for (const section of screens) section.hidden = section.dataset.screen !== screen;
    document.body.dataset.screen = screen;
    const home = screen === 'home';
    const done = screen === 'complete';
    routeStep('routeCapture', 'captureProgress', screen === 'capture' || home, screen === 'reveal' || screen === 'battle' || done, ' completada');
    routeStep('routeBattle', 'battleProgress', screen === 'battle', done, ' superado');
    window.scrollTo(0, 0);
    if (!home) {
      screens.find(section => section.dataset.screen === screen).querySelector('h1').focus({ preventScroll: true });
    }
  }

  function makeSparks() {
    const sparks = document.createDocumentFragment();
    for (let index = 0; index < 20; index++) {
      const angle = index * Math.PI / 10;
      const radius = 91 + (index % 4) * 16;
      const spark = document.createElement('i');
      spark.style.setProperty('--x', Math.round(Math.cos(angle) * radius) + 'px');
      spark.style.setProperty('--y', Math.round(Math.sin(angle) * radius) + 'px');
      spark.style.setProperty('--lag', (index % 5) * 45 + 'ms');
      sparks.append(spark);
    }
    find('sparks').replaceChildren(sparks);
  }

  function capture(event) {
    event.preventDefault();
    if (capturesInProgress) return;

    const form = event.currentTarget;
    const field = find('orbCode');
    const error = find('scanError');
    if (field.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') !== 'BIONOVADEMO') {
      error.textContent = 'Usa el código de muestra ' + sampleCode + '.';
      field.setAttribute('aria-invalid', 'true');
      field.focus();
      playSound('error');
      return;
    }

    const button = form.querySelector('button');
    const section = form.closest('section');
    capturesInProgress = true;
    button.disabled = true;
    button.textContent = 'Escaneando…';
    section.classList.add('is-scanning');
    playSound('scan');

    window.setTimeout(() => {
      makeSparks();
      show('reveal');
      playSound('capture');
      section.classList.remove('is-scanning');
      button.disabled = false;
      button.textContent = 'Escanear orbe';
      capturesInProgress = false;
    }, media.matches ? 35 : 670);
  }

  function updateHealth(barId, labelId, character) {
    const meter = find(barId);
    meter.max = character.maxHp;
    meter.value = character.hp;
    find(labelId).textContent = character.hp + ' / ' + character.maxHp;
  }

  function renderVitals(state) {
    const ally = state.team[state.active];
    updateHealth('playerBar', 'playerHealth', ally);
    updateHealth('enemyBar', 'enemyHealth', state.enemy);
    find('playerEnergy').textContent = 'Energía ' + ally.energy + ' / 3';
  }

  function setCommand(label, icon, handler) {
    find('commandIcon').textContent = icon;
    find('commandName').textContent = label;
    actionButton.onclick = handler;
    actionButton.disabled = false;
  }

  function renderDecision(retry = false) {
    const turn = turns[challenge];
    const forecast = engine.forecast(battle);
    const lead = challenge === 0
      ? 'Caelix prepara un golpe de ' + forecast + ' puntos de daño. Acierta una pregunta para activar el escudo.'
      : 'Nimbel tiene energía para usar su habilidad. Acierta otra pregunta para lanzar el Destello del sendero.';
    find('roundLabel').textContent = 'Turno ' + (challenge + 1) + ' de ' + turns.length;
    find('rivalIntent').hidden = false;
    find('intentName').textContent = engine.intent(battle).name;
    turnTitle.textContent = turn.title;
    turnText.textContent = retry ? 'Puedes volver a intentarlo. ' + lead : lead;
    setCommand(turn.button, turn.icon, showQuestion);
  }

  function startBattle() {
    challenge = 0;
    battle = engine.create([nimbel], mission);
    show('battle');
    if (!renderer) renderer = new window.PixelBattleRenderer(find('arenaCanvas'));
    renderer.start();
    renderer.setBattle(battle);
    renderVitals(battle);
    renderDecision();
    log.textContent = 'Iria envió a Caelix. Nimbel entra al gimnasio.';
    playSound('tap');
  }

  function showQuestion() {
    const turn = turns[challenge];
    cancelQuestion.hidden = false;
    feedback.hidden = true;
    find('questionOrder').textContent = turn.button + ' · Turno ' + (challenge + 1);
    questionTitle.textContent = turn.question;
    questionContext.textContent = turn.context;
    questionAction.textContent = 'Confirmar respuesta';
    questionAction.disabled = true;

    const options = turn.choices.map((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'answer';
      button.setAttribute('aria-pressed', 'false');

      const letter = document.createElement('span');
      letter.textContent = 'ABC'[index];
      letter.setAttribute('aria-hidden', 'true');
      button.append(letter, document.createTextNode(choice));
      button.addEventListener('click', () => {
        for (const option of options) option.setAttribute('aria-pressed', String(option === button));
        questionAction.disabled = false;
        questionAction.onclick = () => gradeAnswer(index, options);
      });
      return button;
    });

    answers.replaceChildren(...options);
    dialog.showModal();
    document.body.classList.add('question-active');
    questionTitle.focus({ preventScroll: true });
    playSound('tap');
  }

  function gradeAnswer(index, options) {
    const turn = turns[challenge];
    const correct = index === turn.answer;
    for (const option of options) option.disabled = true;
    options[index].dataset.result = correct ? 'correct' : 'incorrect';
    options[turn.answer].dataset.result = 'correct';

    feedback.dataset.correct = String(correct);
    feedback.textContent = (correct ? turn.success : 'La acción queda sin activar.') + ' ' + turn.explanation;
    feedback.hidden = false;
    cancelQuestion.hidden = true;
    questionAction.textContent = correct ? turn.effectButton : 'Ver el turno';
    questionAction.onclick = () => resolveTurn(turn, correct);
    feedback.scrollIntoView({ block: 'nearest' });
    questionAction.focus({ preventScroll: true });
    playSound(correct ? 'success' : 'error');
  }

  async function animateEvent(event) {
    renderVitals(event.snapshot);
    await renderer.setBattle(event.snapshot);
    if (event.type === 'ready') return;
    log.textContent = event.text;
    find('combatStatus').textContent = log.textContent;

    const impactLabel = {
      guard: 'ESCUDO',
      playerSkill: '−' + event.damage,
      enemyAttack: '−' + event.damage
    };
    if (impactLabel[event.type]) {
      impact.dataset.effect = event.type;
      find('impactText').textContent = impactLabel[event.type];
      playSound(event.type === 'playerSkill' ? 'capture' : 'tap');
    }
    if (['guard', 'enemyAttack', 'playerSkill', 'playerMiss'].includes(event.type)) {
      await renderer.play(event.type, event);
    }
    delete impact.dataset.effect;
  }

  async function resolveTurn(turn, correct) {
    if (resolving) return;
    resolving = true;
    dialog.close();
    actionButton.disabled = true;
    find('commandName').textContent = 'Resolviendo turno…';
    if (window.innerWidth <= 680) arena.scrollIntoView({ block: 'nearest' });
    const events = engine.act(battle, turn.action, null, { correct });
    for (const event of events) await animateEvent(event);
    resolving = false;

    if (battle.status === 'won') {
      find('roundLabel').textContent = 'Reto completado';
      find('rivalIntent').hidden = true;
      turnTitle.textContent = '¡El sello es tuyo!';
      turnText.textContent = 'El Destello del sendero de Nimbel decidió el encuentro.';
      setCommand('Recibir el sello', '✦', finish);
      playSound('medal');
    } else if (battle.status === 'lost') {
      find('rivalIntent').hidden = true;
      turnTitle.textContent = 'Nimbel necesita descansar';
      turnText.textContent = 'Puedes volver a empezar el combate con la vida y energía completas.';
      setCommand('Reintentar el gimnasio', '↺', startBattle);
    } else {
      if (correct) challenge++;
      renderDecision(!correct);
    }

    actionButton.focus({ preventScroll: true });
  }

  function finish() {
    renderer.stop();
    show('complete');
  }

  function begin() {
    find('orbCode').value = sampleCode;
    find('orbCode').removeAttribute('aria-invalid');
    find('scanError').textContent = '';
    show('capture');
    playSound('tap');
  }

  soundButton.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundButton.setAttribute('aria-pressed', String(soundEnabled));
    if (soundEnabled) playSound('tap');
    else currentSound?.pause();
  });
  find('start').addEventListener('click', begin);
  find('scanForm').addEventListener('submit', capture);
  find('orbCode').addEventListener('input', () => {
    find('scanError').textContent = '';
    find('orbCode').removeAttribute('aria-invalid');
  });
  cancelQuestion.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (!feedback.hidden) event.preventDefault();
  });
  dialog.addEventListener('close', () => {
    document.body.classList.remove('question-active');
    if (!resolving) actionButton.focus({ preventScroll: true });
  });
  find('enterGym').addEventListener('click', startBattle);
  find('replay').addEventListener('click', () => {
    show('home');
    find('start').focus({ preventScroll: true });
  });
  show('home');
})();
