const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const popAudio = window.AudioContext || window.webkitAudioContext;
const unsupportedContext = new Set();
const speechGrace = 1800;

function readProgress() {
  try { return JSON.parse(localStorage.getItem('caca-sons')) || {}; }
  catch { return {}; }
}

const saved = readProgress();
const completed = {
  ca: new Set(Array.isArray(saved.ca) ? saved.ca : []),
  es: new Set(Array.isArray(saved.es) ? saved.es : [])
};
let language = saved.language === 'es' ? 'es' : 'ca';
let effects = saved.effects !== false;
let levelIndex = 0;
let phase = 'intro';
let mode = 'voice';
let session;
let listening = false;
let waitingForHint = false;
let hintUtterance;
let hintTime = 0;
let audio;
let active;
let due = 0;
let remaining = 0;
let frame = 0;
let retry;
let position = 0;
let bag = [];
let words = [];
let score = 0;
let lastWord = '';
let errorMessage = '';
let vocabulary = [];
let microphoneGranted = false;
let microphoneRequest;
let microphoneProblem = '';

const t = key => translations[language][key];
const level = () => levels[levelIndex];
const locale = () => language === 'ca' ? 'ca-ES' : 'es-ES';
const name = item => item.names[language === 'ca' ? 0 : 1];
const goal = () => words.length || level().goal;
const speechAvailable = () => Boolean(Recognition && window.isSecureContext);

function save() {
  try {
    localStorage.setItem('caca-sons', JSON.stringify({
      language, effects, ca: [...completed.ca], es: [...completed.es]
    }));
  } catch { /* Browser storage is optional. */ }
}

function status(title, message, live = false) {
  ui['status-title'].textContent = title;
  ui['status-text'].textContent = message;
  ui['mic-icon'].dataset.live = live;
}

function activeStatus(message = t(mode === 'touch' ? 'choose' : 'begin')) {
  const key = mode === 'touch' ? 'touchTitle' : listening ? 'live' : 'connecting';
  status(t(key), message, listening);
}

function shuffle(items) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

function object(text, color) {
  const element = document.createElement('div');
  element.className = 'object ' + level().theme + ' color-' + color;
  element.textContent = text;
  return element;
}

function renderScore() {
  ui['score-num'].textContent = score + ' / ' + goal();
  ui.score.setAttribute('aria-label', t('captured') + ' ' + score + ' / ' + goal());
  ui.progress.style.width = score / goal() * 100 + '%';
}

function renderMap() {
  ui['map-title'].textContent = t('map');
  ui['map-count'].textContent = completed[language].size + ' / ' + levels.length + ' ' + t('done');
  const selected = document.activeElement?.dataset.level;
  ui.levels.replaceChildren(...levels.map((item, index) => {
    const button = document.createElement('button');
    const icon = document.createElement('span');
    const label = document.createElement('span');
    button.className = 'level';
    button.dataset.level = index;
    button.type = 'button';
    if (levelIndex === index) button.setAttribute('aria-current', 'step');
    const complete = completed[language].has(index);
    icon.textContent = complete ? '⭐' : item.icon;
    icon.setAttribute('aria-hidden', 'true');
    label.textContent = (index + 1) + '. ' + name(item);
    if (complete) button.setAttribute('aria-label', label.textContent + '. ' + t('won'));
    button.append(icon, label);
    button.onclick = () => selectLevel(index);
    return button;
  }));
  if (selected !== undefined) ui.levels.children[selected]?.focus();
}

function renderControls() {
  const inRound = phase === 'playing';
  ui.overlay.hidden = inRound;
  ui.pause.hidden = !inRound;
  ui.hint.hidden = !inRound;
  ui.hint.disabled = !active || waitingForHint || !window.speechSynthesis;
  ui.choices.hidden = !inRound || mode !== 'touch' || !active;
}

function renderOverlay() {
  const example = words.length ? words.slice(0, 3).map(entry => entry.text) : level().pool.split(' ').slice(0, 3);
  const preview = phase === 'won' && lastWord ? lastWord.split('-') : example;
  ui.preview.replaceChildren(...preview.slice(0, 4).map((text, index) => object(text, index + 1)));
  ui.start.hidden = false;
  ui.start.disabled = false;
  ui.practice.hidden = false;
  if (phase === 'won') {
    const last = levelIndex === levels.length - 1;
    ui.intro.textContent = t(last ? 'last' : 'won');
    ui.instruction.textContent = lastWord ? t('constructed') + ' · ' + lastWord.replaceAll('-', '') : '★  ' + score + ' / ' + goal();
    ui.start.textContent = t(last ? 'replay' : 'next');
    ui.practice.textContent = t('replay');
    ui.practice.hidden = last;
  } else if (phase === 'paused') {
    ui.intro.textContent = t(errorMessage ? 'problem' : 'paused');
    ui.instruction.textContent = errorMessage || t(words.length ? 'wordRead' : 'read');
    ui.start.textContent = t(mode === 'voice' && microphoneGranted ? 'startVoice' : errorMessage ? 'voice' : 'resume');
    ui.start.disabled = (errorMessage || mode === 'voice') && !speechAvailable();
    ui.practice.textContent = t('touch');
    ui.practice.hidden = mode === 'touch' && !errorMessage;
  } else {
    ui.intro.textContent = t('intro');
    ui.instruction.textContent = t(words.length ? 'wordRead' : 'read');
    ui.start.textContent = t(microphoneGranted ? 'startVoice' : 'voice');
    ui.start.disabled = !speechAvailable();
    ui.practice.textContent = t('touch');
  }
  if (microphoneRequest) {
    ui.start.disabled = true;
    ui.start.textContent = t('connecting');
  }
  ui['open-game'].hidden = window.self === window.top;
  renderControls();
}

function renderWord(entry, count) {
  ui.word.hidden = !entry;
  if (!entry) return;
  const pieces = entry.word.split('-');
  ui.word.setAttribute('aria-label', t('constructed') + ' ' + pieces.slice(0, count).join(''));
  ui.word.replaceChildren(...pieces.map((text, index) => {
    const segment = document.createElement('span');
    if (index < count) {
      segment.className = 'filled';
      segment.textContent = text;
    } else {
      segment.textContent = '·';
      segment.setAttribute('aria-hidden', 'true');
    }
    return segment;
  }));
}

function closeSpeech() {
  listening = false;
  const old = session;
  session = null;
  clearTimeout(retry);
  if (old) old.abort();
}

function clearHint() {
  waitingForHint = false;
  if (!hintUtterance) return;
  hintUtterance = null;
  window.speechSynthesis.cancel();
}

function stopRound() {
  closeSpeech();
  clearHint();
  cancelAnimationFrame(frame);
}

function selectLevel(index) {
  stopRound();
  microphoneRequest = undefined;
  microphoneProblem = '';
  levelIndex = index;
  const wordList = level().words?.[language === 'ca' ? 0 : 1] || [];
  words = wordList.flatMap(word => word.split('-').map((text, step) => ({ word, text, step })));
  vocabulary = words.length ? [...new Set(words.map(entry => entry.text))] : level().pool.split(' ');
  bag = words.length ? [] : shuffle(vocabulary);
  phase = 'intro';
  active = undefined;
  score = 0;
  position = 0;
  due = 0;
  lastWord = '';
  errorMessage = '';
  ui.targets.replaceChildren();
  renderWord();
  ui.arena.dataset.theme = level().theme;
  ui['stage-icon'].textContent = level().icon;
  ui['stage-meta'].textContent = t('level') + ' ' + (index + 1) + ' / ' + levels.length;
  ui.heading.textContent = name(level());
  renderScore();
  renderOverlay();
  renderMap();
  microphoneStatus();
}

function normalizedToken(token) {
  // Fold accents on vowels while keeping consonants such as ç and ñ distinct.
  return token.normalize('NFD').replace(/([aeiou])[\u0300\u0301]/g, '$1').normalize('NFC')
    .replace(/([aeiou])\1+$/u, '$1')
    .replace(/^([aeiou])\1*h+$/u, '$1');
}

function soundFor(token, lang) {
  const plain = normalizedToken(token);
  const group = languageSounds[lang].find(forms => forms.includes(plain))
    ?? sharedSounds.find(forms => forms.includes(plain));
  return group?.[0] ?? plain;
}

function spokenUnit(transcript, lang) {
  const tokens = transcript.toLocaleLowerCase(lang).normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu);
  if (!tokens) return '';
  const [first, ...rest] = tokens.map(token => soundFor(token, lang));
  return rest.every(token => token === first) ? first : '';
}

function recognizedTarget(alternatives, text, choices, lang) {
  const expected = spokenUnit(text, lang);
  const [first, ...other] = alternatives.map(result => spokenUnit(result.transcript, lang));
  if (first === expected) return true;
  // A clear reading of a different sound in this lesson takes precedence.
  if (!first || choices.some(choice => spokenUnit(choice, lang) === first)) return false;
  return other.slice(0, 3).includes(expected);
}

function addRecognitionContext(recognizer) {
  const Phrase = window.SpeechRecognitionPhrase;
  if (!Phrase || !('phrases' in recognizer) || unsupportedContext.has(language)) return;
  try {
    recognizer.phrases = vocabulary.map(text => new Phrase(text.toLocaleLowerCase(locale()), 2));
  } catch {
    unsupportedContext.add(language);
  }
}

function pronunciationFeedback(message, transcript = '') {
  if (!active) return;
  const heard = transcript.trim().slice(0, 36);
  active.feedback = heard ? t('heard') + ' «' + heard + '». ' + message : message;
  activeStatus(active.feedback);
}

function listen() {
  if (phase !== 'playing' || mode !== 'voice' || waitingForHint || session) return;
  if (!speechAvailable()) {
    pause(t('unsupported'));
    return;
  }
  const current = new Recognition();
  session = current;
  current.lang = locale();
  current.continuous = false;
  current.interimResults = false;
  current.maxAlternatives = 5;
  addRecognitionContext(current);
  let spokenTarget;
  let detectedSpeech = false;
  current.onstart = () => {
    if (session !== current) return;
    listening = true;
    activeStatus(active?.feedback);
  };
  current.onspeechstart = () => {
    if (session !== current) return;
    detectedSpeech = true;
    spokenTarget = active;
    if (spokenTarget && performance.now() <= spokenTarget.deadline) {
      spokenTarget.recognizeUntil = spokenTarget.deadline + speechGrace;
    }
  };
  current.onresult = event => {
    if (session !== current || !active || (detectedSpeech && active !== spokenTarget)) return;
    if (performance.now() > (active.recognizeUntil ?? active.deadline)) return;
    const alternatives = Array.from(event.results[event.resultIndex]);
    if (recognizedTarget(alternatives, active.text, vocabulary, language)) {
      capture();
    } else {
      active.recognizeUntil = undefined;
      pronunciationFeedback(t('tryAgain'), alternatives[0]?.transcript);
    }
  };
  current.onnomatch = () => {
    if (session === current && (!detectedSpeech || active === spokenTarget)) pronunciationFeedback(t('tryAgain'));
  };
  current.onerror = event => {
    if (session !== current || event.error === 'aborted') return;
    if (event.error === 'no-speech') {
      pronunciationFeedback(t('noSpeech'));
      return;
    }
    if (event.error === 'phrases-not-supported' && !unsupportedContext.has(language)) {
      unsupportedContext.add(language);
      closeSpeech();
      retry = setTimeout(listen, 180);
      return;
    }
    if (event.error === 'not-allowed') microphoneGranted = false;
    const key = {
      'language-not-supported': 'speechLanguage',
      'language-unavailable': 'speechLanguage',
      'network': 'network',
      'audio-capture': 'micUnavailable',
      'service-not-allowed': 'speechBlocked'
    }[event.error] ?? 'blocked';
    pause(t(key));
  };
  current.onend = () => {
    if (session !== current) return;
    if (spokenTarget === active && active) active.recognizeUntil = undefined;
    session = null;
    listening = false;
    ui['mic-icon'].dataset.live = false;
    retry = setTimeout(listen, 180);
  };
  try { current.start(); }
  catch { pause(t('blocked')); }
}

function addChoices(text) {
  const distractors = shuffle(vocabulary.filter(item => item !== text)).slice(0, 2);
  const buttons = shuffle([text, ...distractors]).map(choice => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = choice;
    button.onclick = () => {
      if (phase !== 'playing' || !active || waitingForHint) return;
      if (choice === active.text) capture();
      else activeStatus(t('wrong'));
    };
    return button;
  });
  ui.choices.replaceChildren(...buttons);
}

function spawn(now) {
  const entry = words[score];
  if (!entry && !bag.length) bag = shuffle(vocabulary);
  if (entry) renderWord(entry, entry.step);
  const text = entry?.text ?? bag[0];
  const element = object(text, position % 4);
  const timer = document.createElement('span');
  timer.className = 'timer';
  timer.append(document.createElement('i'));
  element.append(timer);
  const places = [[50,48], [27,48], [73,55], [42,56], [63,43]];
  const [x,y] = places[position % places.length];
  element.style.left = x + '%';
  element.style.top = y + '%';
  element.dataset.front = 'true';
  ui.targets.replaceChildren(element);
  position++;
  active = { text, element, timer:timer.firstElementChild, deadline:now + level().time };
  if (mode === 'touch') addChoices(text);
  ui.announcement.textContent = '';
  ui.announcement.textContent = text;
  activeStatus();
  renderControls();
}

function update(now) {
  if (phase !== 'playing') return;
  if (!waitingForHint && (mode === 'touch' || listening || active)) {
    if (!active && now >= due) spawn(now);
    if (active) {
      const timeLeft = Math.max(0, active.deadline - now);
      active.timer.style.width = timeLeft / level().time * 100 + '%';
      if (!timeLeft && now >= (active.recognizeUntil ?? active.deadline)) {
        active.element.remove();
        active = undefined;
        due = now + level().gap;
        activeStatus(t('timeout'));
        renderControls();
      }
    }
  }
  frame = requestAnimationFrame(update);
}

function playTone() {
  if (!audio || !effects || audio.state !== 'running') return;
  const start = audio.currentTime;
  const oscillator = audio.createOscillator();
  const volume = audio.createGain();
  oscillator.frequency.setValueAtTime(520, start);
  oscillator.frequency.exponentialRampToValueAtTime(930, start + .13);
  volume.gain.setValueAtTime(.07, start);
  volume.gain.exponentialRampToValueAtTime(.001, start + .22);
  oscillator.connect(volume).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + .22);
}

function capture() {
  if (!active || phase !== 'playing' || waitingForHint) return;
  const { element } = active;
  const entry = words[score];
  const finishedWord = entry && words[score + 1]?.step !== entry.step + 1;
  active = undefined;
  element.dataset.pop = 'true';
  setTimeout(() => element.remove(), 300);
  if (entry) {
    renderWord(entry, entry.step + 1);
    if (finishedWord) lastWord = entry.word;
  } else {
    bag.shift();
  }
  score++;
  playTone();
  renderScore();
  activeStatus(t('good'));
  if (score >= goal()) {
    stopRound();
    completed[language].add(levelIndex);
    save();
    phase = 'won';
    renderWord();
    renderMap();
    renderOverlay();
    status(t('won'), '★ ' + score + ' / ' + goal());
    ui.start.focus({ preventScroll:true });
    return;
  }
  due = performance.now() + (finishedWord ? 1550 : level().gap);
  renderControls();
}

function pause(message = '') {
  if (phase !== 'playing') return;
  const now = performance.now();
  remaining = waitingForHint ? hintTime : Math.max(0, (active?.deadline ?? due) - now);
  stopRound();
  phase = 'paused';
  errorMessage = message;
  ui.targets.hidden = true;
  renderOverlay();
  status(t(message ? 'problem' : 'ready'), message || t('paused'));
  (ui.start.disabled ? ui.practice : ui.start).focus({ preventScroll:true });
}

function start(input) {
  const paused = phase === 'paused';
  microphoneRequest = undefined;
  microphoneProblem = '';
  mode = input;
  phase = 'playing';
  errorMessage = '';
  if (effects && popAudio) {
    audio ||= new popAudio();
    audio.resume().catch(() => {});
  }
  const now = performance.now();
  ui.targets.hidden = false;
  if (active) {
    active.deadline = now + remaining;
    active.recognizeUntil = undefined;
    if (mode === 'touch') addChoices(active.text);
  } else {
    due = now + (paused ? remaining : 450);
  }
  renderControls();
  activeStatus();
  if (mode === 'voice') listen();
  if (phase === 'playing') frame = requestAnimationFrame(update);
}

function microphoneStatus() {
  if (microphoneRequest) {
    status(t('connecting'), t('requestMic'));
  } else if (microphoneProblem) {
    status(t('problem'), t(microphoneProblem));
  } else if (microphoneGranted) {
    status(t('micGranted'), t('tapToStart'));
  } else {
    status(t('ready'), t(speechAvailable() ? 'permission' : 'unsupported'));
  }
}

async function startVoice() {
  if (microphoneRequest || !speechAvailable()) return;
  const media = navigator.mediaDevices;
  if (microphoneGranted || !media?.getUserMedia) {
    start('voice');
    return;
  }
  const request = {};
  microphoneRequest = request;
  microphoneProblem = '';
  renderOverlay();
  microphoneStatus();
  try {
    const stream = await media.getUserMedia({ audio: true });
    for (const track of stream.getTracks()) track.stop();
    if (microphoneRequest !== request) return;
    microphoneGranted = true;
    errorMessage = '';
    if (navigator.userActivation?.isActive) {
      start('voice');
      return;
    }
  } catch (error) {
    if (microphoneRequest !== request) return;
    const unavailable = ['NotFoundError', 'NotReadableError', 'AbortError'].includes(error.name);
    microphoneProblem = unavailable ? 'micUnavailable' : 'blocked';
  }
  microphoneRequest = undefined;
  renderOverlay();
  microphoneStatus();
  ui.start.focus({ preventScroll: true });
}

function hint() {
  if (!active || phase !== 'playing' || waitingForHint || !window.speechSynthesis) return;
  const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().split(/[-_]/)[0] === language);
  if (!voice) {
    activeStatus(t('noHint'));
    return;
  }
  hintTime = Math.max(0, active.deadline - performance.now());
  waitingForHint = true;
  closeSpeech();
  const utterance = new SpeechSynthesisUtterance(active.text.toLocaleLowerCase(locale()));
  hintUtterance = utterance;
  utterance.voice = voice;
  utterance.lang = locale();
  utterance.rate = .75;
  const resume = () => {
    if (hintUtterance !== utterance) return;
    hintUtterance = null;
    waitingForHint = false;
    active.deadline = performance.now() + hintTime;
    active.recognizeUntil = undefined;
    renderControls();
    activeStatus();
    if (mode === 'voice') listen();
  };
  utterance.onend = resume;
  utterance.onerror = resume;
  renderControls();
  window.speechSynthesis.speak(utterance);
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = t('brand');
  ui.brand.textContent = t('brand');
  ui.language.value = language;
  ui['open-game'].textContent = t('openGame');
  for (const [button, key] of [[ui.hint, 'hint'], [ui.pause, 'pause'], [ui.sound, 'sound']]) {
    button.setAttribute('aria-label', t(key));
    button.title = t(key);
  }
  selectLevel(0);
}

ui.language.onchange = () => {
  language = ui.language.value;
  save();
  applyLanguage();
};
ui.sound.setAttribute('aria-pressed', effects);
ui.sound.textContent = effects ? '♫' : '♪';
ui.sound.onclick = () => {
  effects = !effects;
  ui.sound.setAttribute('aria-pressed', effects);
  ui.sound.textContent = effects ? '♫' : '♪';
  if (effects && phase === 'playing' && popAudio) {
    audio ||= new popAudio();
    audio.resume().catch(() => {});
  }
  save();
};
ui.start.onclick = () => {
  if (phase === 'won') {
    selectLevel(Math.min(levelIndex + 1, levels.length - 1));
    ui.start.focus();
    return;
  }
  if (phase === 'paused' && !errorMessage && mode === 'touch') start('touch');
  else startVoice();
};
ui.practice.onclick = () => {
  if (phase === 'won') {
    selectLevel(levelIndex);
    ui.practice.focus();
    return;
  }
  start('touch');
};
ui.pause.onclick = () => pause();
ui.hint.onclick = hint;
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
applyLanguage();
