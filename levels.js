const levels = [
  { names: ['Globus de vocals', 'Globos de vocales'], theme: 'balloon', icon: '🎈', time: 12500, gap: 1300, pool: 'A E I O U', goal: 5 },
  { names: ['Vocals a tota vela', 'Vocales a toda vela'], theme: 'balloon', icon: '🎈', time: 10200, gap: 1000, pool: 'A E I O U', goal: 5 },
  { names: ['Primeres síl·labes', 'Primeras sílabas'], theme: 'rocket', icon: '🚀', time: 9400, gap: 850, pool: 'MA ME MI MO MU PA PE PI PO PU', goal: 6 },
  { names: ['Síl·labes amb L i S', 'Sílabas con L y S'], theme: 'animal', icon: '🐻', time: 8700, gap: 740, pool: 'LA LE LI LO LU SA SE SI SO SU', goal: 6 },
  { names: ['Els sons de C i QU', 'Los sonidos de C y QU'], theme: 'can', icon: '🥫', time: 8000, gap: 630, pool: 'CA CO CU CE CI QUE QUI', goal: 7 },
  { names: ['La LL i les triples', 'La LL y las triples'], theme: 'animal', icon: '🐻', time: 7300, gap: 520, pool: 'LLA LLE LLI LLO LLU PLA PLE PLI FLO FLA TRA TRI', goal: 7 },
  { names: ['Fem paraules', 'Formamos palabras'], theme: 'rocket', icon: '🚀', time: 6800, gap: 440, words: [['CA-SA','MA-PA','PI-LO-TA'], ['CA-SA','MA-PA','PE-LO-TA']] },
  { names: ['Paraules amb més ritme', 'Palabras con más ritmo'], theme: 'can', icon: '🥫', time: 6200, gap: 360, words: [['CA-MI-SA','CRO-QUE-TA','SA-BA-TA','PA-PA-LLO-NA'], ['CA-MI-SA','CRO-QUE-TA','ZA-PA-TO','MA-RI-PO-SA']] }
];

const translations = {
  ca: {
    brand: 'Caça-sons', level: 'Nivell', map: 'Mapa de nivells', done: 'completats',
    intro: 'A punt per caçar sons?', voice: 'Juga amb el micro', touch: 'Practica tocant',
    read: 'Digues en veu alta el que surt dins de cada objecte.', wordRead: 'Llegeix les síl·labes en ordre per formar una paraula.',
    ready: 'Micròfon apagat', permission: 'El navegador pot enviar la veu al seu servei de reconeixement. El joc només desa el progrés i les preferències.',
    connecting: 'Activant el micròfon…', begin: 'Quan surti l’objecte, llegeix-lo en veu alta.',
    live: 'T’escolto', touchTitle: 'Mode tàctil', choose: 'Llegeix en veu alta i toca el text que coincideix.',
    tryAgain: 'Digues només la lletra o la síl·laba.', heard: 'He sentit', noSpeech: 'Apropa’t al micro i torna-ho a dir.',
    wrong: 'Busca les mateixes lletres que a l’objecte.', good: 'Molt bé!',
    timeout: 'Tornarà a sortir. Ho pots tornar a provar!',
    waiting: 'Prepara’t per al següent!', blocked: 'Revisa el permís del micro o practica tocant.',
    unsupported: 'Aquest navegador no ofereix reconeixement de veu. Pots practicar tocant.',
    speechLanguage: 'El navegador no reconeix aquest idioma. Pots practicar tocant.',
    network: 'El reconeixement de veu no està disponible ara. Torna-ho a provar o practica tocant.',
    problem: 'El micròfon no està disponible', pause: 'Pausa', paused: 'Partida en pausa', resume: 'Continua',
    hint: 'Escolta el so', sound: 'Efectes de so', noHint: 'No hi ha una veu disponible per a aquest idioma.',
    won: 'Nivell completat!', last: 'Has completat l’últim nivell!', next: 'Següent nivell', replay: 'Torna a jugar',
    captured: 'Captures', constructed: 'Paraula'
  },
  es: {
    brand: 'Cazasonidos', level: 'Nivel', map: 'Mapa de niveles', done: 'completados',
    intro: '¿Listo para cazar sonidos?', voice: 'Juega con el micro', touch: 'Practica tocando',
    read: 'Di en voz alta lo que aparece dentro de cada objeto.', wordRead: 'Lee las sílabas en orden para formar una palabra.',
    ready: 'Micrófono apagado', permission: 'El navegador puede enviar la voz a su servicio de reconocimiento. El juego solo guarda el progreso y las preferencias.',
    connecting: 'Activando el micrófono…', begin: 'Cuando aparezca el objeto, léelo en voz alta.',
    live: 'Te escucho', touchTitle: 'Modo táctil', choose: 'Lee en voz alta y toca el texto que coincide.',
    tryAgain: 'Di solo la letra o la sílaba.', heard: 'He oído', noSpeech: 'Acércate al micro y vuelve a decirlo.',
    wrong: 'Busca las mismas letras que en el objeto.', good: '¡Muy bien!',
    timeout: 'Volverá a salir. ¡Inténtalo otra vez!',
    waiting: '¡Prepárate para el siguiente!', blocked: 'Revisa el permiso del micro o practica tocando.',
    unsupported: 'Este navegador no ofrece reconocimiento de voz. Puedes practicar tocando.',
    speechLanguage: 'El navegador no reconoce este idioma. Puedes practicar tocando.',
    network: 'El reconocimiento de voz no está disponible ahora. Reintenta o practica tocando.',
    problem: 'El micrófono no está disponible', pause: 'Pausa', paused: 'Partida en pausa', resume: 'Continuar',
    hint: 'Escucha el sonido', sound: 'Efectos de sonido', noHint: 'No hay una voz disponible para este idioma.',
    won: '¡Nivel completado!', last: '¡Has completado el último nivel!', next: 'Siguiente nivel', replay: 'Volver a jugar',
    captured: 'Capturas', constructed: 'Palabra'
  }
};

// Speech recognition can write the same syllable several ways.
const sharedSounds = [
  ['a', 'ha'], ['e', 'he'], ['i', 'hi'], ['o', 'ho'], ['u', 'hu'],
  ['pe', 'p'], ['ca', 'ka', 'k'], ['co', 'ko'], ['cu', 'ku', 'q'],
  ['que', 'ke'], ['qui', 'ki']
];

const languageSounds = {
  ca: [['ce', 'se', 'c'], ['ci', 'si'], ['sa', 'ça'], ['so', 'ço'], ['su', 'çu']],
  es: [['i', 'y'], ['ce', 'c', 'ze'], ['ci', 'zi'],
    ['lla', 'ya'], ['lle', 'ye'], ['lli', 'yi'], ['llo', 'yo'], ['llu', 'yu']]
};
