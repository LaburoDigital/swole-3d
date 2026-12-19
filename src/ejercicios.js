/* Piloto: 3 ejercicios con una variante cada uno, revisados con referencias de biomecánica (ver FUENTES).
   Músculos en tres niveles: p = trabaja más (motor principal), s = también ayuda (sinergista), e = estabiliza (trabaja quieto, sostiene).
   Las poses salen de la app (tools/sacar-poses.js → poses.json); acá va cómo se agarra, dónde se apoya y qué se pinta. */

export const MUSCULOS = {
  cuadriceps: 'Cuádriceps',
  gluteos: 'Glúteo mayor',
  aductores: 'Aductores (aductor mayor)',
  isquios: 'Isquiotibiales',
  gemelos: 'Gemelos y sóleo',
  lumbar: 'Erectores de la columna',
  abs: 'Abdominales',
  oblicuos: 'Oblicuos',
  pechoAlto: 'Pecho alto (porción clavicular)',
  pecho: 'Pecho (porción esternal)',
  deltAnt: 'Deltoides anterior',
  deltLat: 'Deltoides lateral',
  deltPost: 'Deltoides posterior',
  triceps: 'Tríceps',
  biceps: 'Bíceps y braquial',
  antebrazos: 'Antebrazos (agarre)',
  trapSup: 'Trapecio superior',
  trapMed: 'Trapecio medio e inferior y romboides',
  dorsales: 'Dorsal ancho y redondo mayor',
};

export const GRUPOS = [
  { id: 'sentadilla', n: 'Sentadilla', vars: ['squat', 'frontsquat'] },
  { id: 'banca', n: 'Press de banca', vars: ['bench', 'incbench'] },
  { id: 'dominadas', n: 'Dominadas', vars: ['pullup', 'chinup'] },
];

/* palma: hacia dónde mira la palma. fwd = adelante del cuerpo, atras = hacia la cara, pies = hacia los pies (acostado), arriba = al techo.
   apoyo: A = plantas en el piso; [] y colgado = cuelga de la barra fija (las manos mandan). barra: barra libre (sigue la pose de la app);
   fija: barra fija (aparato). agarre: cuánto se cierran los dedos (radianes por falange, aprox.). */
export const EJ = {
  squat: {
    n: 'Sentadilla trasera', corto: 'Trasera (barra alta)', apoyo: ['A'], barra: true, palma: 'fwd', agarre: 1.5,
    m: { p: ['cuadriceps', 'gluteos', 'aductores'], s: ['lumbar', 'isquios', 'abs', 'oblicuos'], e: ['trapSup', 'trapMed', 'dorsales', 'gemelos', 'antebrazos'] },
    tec: [
      ['Barra', 'Sobre el trapecio, debajo de la nuca (barra alta).'],
      ['Manos', 'Agarre cerrado a 1,5–2 veces el ancho de hombros, muñecas derechas, codos abajo y un poco atrás: la espalda alta se aprieta y hace de estante.'],
      ['Pies', 'Al ancho de los hombros, puntas abiertas 15–30°, todo el pie apoyado; las rodillas siguen la línea de las puntas.'],
      ['Espalda', 'Neutra todo el recorrido: el abdomen y los erectores la sostienen (no se redondea abajo).'],
    ],
    por: 'Cuádriceps y glúteo mayor mueven; el aductor mayor ayuda a extender la cadera, sobre todo abajo. Los isquios ayudan menos: se estiran en la cadera lo que se acortan en la rodilla.',
  },
  frontsquat: {
    n: 'Sentadilla frontal', corto: 'Frontal', apoyo: ['A'], barra: true, rack: true, palma: 'arriba', agarre: .7,
    m: { p: ['cuadriceps', 'gluteos'], s: ['aductores', 'abs', 'trapMed', 'lumbar'], e: ['trapSup', 'deltAnt', 'oblicuos', 'isquios', 'gemelos', 'antebrazos'] },
    tec: [
      ['Barra', 'Apoyada sobre los deltoides delanteros, pegada al cuello; las manos solo la acomodan.'],
      ['Manos', 'Agarre de arranque (front rack): dedos debajo de la barra, palmas hacia arriba, codos altos y adelante, brazos casi paralelos al piso.'],
      ['Pies', 'Igual que en la trasera; el torso queda más vertical y las rodillas van más adelante.'],
      ['Espalda', 'La espalda alta y el abdomen trabajan más para no dejar caer los codos ni el pecho.'],
    ],
    por: 'Recluta los mismos músculos que la trasera, con menos compresión y menos esfuerzo en la rodilla (Gullett 2009). Lo que cambia es la postura: torso vertical y codos altos, que piden espalda alta y abdomen firmes.',
  },
  bench: {
    n: 'Press de banca plano', corto: 'Plano', apoyo: ['A'], barra: true, palma: 'pies', agarre: 1.35,
    m: { p: ['pecho', 'triceps', 'deltAnt'], s: ['pechoAlto'], e: ['trapMed', 'dorsales', 'antebrazos', 'biceps'] },
    tec: [
      ['Banco', 'Cola, espalda alta y cabeza apoyadas; arco leve en la espalda baja.'],
      ['Manos', 'Agarre a 1,5–2 veces el ancho de hombros (~2 de los antebrazos en vertical abajo); la barra en la base de la palma, muñeca firme sobre el antebrazo, pulgar alrededor.'],
      ['Escápulas', 'Juntas y hacia abajo todo el recorrido: el trapecio medio y los romboides las sostienen.'],
      ['Codos', 'A ~45–70° del torso; abajo la barra toca la parte baja del esternón.'],
      ['Pies', 'Firmes en el piso, un poco atrás de las rodillas.'],
    ],
    por: 'El pecho esternal, el tríceps y el deltoides anterior empujan; el dorsal guía la barra al bajar y la espalda alta sostiene las escápulas.',
  },
  incbench: {
    n: 'Press inclinado', corto: 'Inclinado 35°', apoyo: ['A'], barra: true, palma: 'pies', agarre: 1.35,
    m: { p: ['pechoAlto', 'deltAnt'], s: ['pecho', 'triceps'], e: ['trapMed', 'dorsales', 'antebrazos', 'biceps'] },
    tec: [
      ['Banco', 'A 30–45°: más inclinado pasa a ser un press de hombros.'],
      ['Manos', 'Un poco más cerrado que en el plano; la barra baja a la parte alta del pecho, bajo las clavículas.'],
      ['Escápulas', 'Juntas y hacia abajo, igual que en el plano.'],
      ['Pies', 'En el piso, cola apoyada.'],
    ],
    por: 'Inclinado trabaja más la porción clavicular del pecho (lo máximo cerca de 30°) y el deltoides anterior, y menos la esternal; pasando 45° el deltoides toma el mando (Trebs 2010; Rodríguez-Ridao 2020).',
  },
  pullup: {
    n: 'Dominadas', corto: 'Pronas', apoyo: [], colgado: true, fija: true, palma: 'fwd', agarre: 1.5,
    m: { p: ['dorsales'], s: ['biceps', 'trapMed', 'deltPost', 'antebrazos'], e: ['pecho', 'lumbar', 'oblicuos', 'abs'] },
    tec: [
      ['Manos', 'Palmas hacia adelante, a 1,2–1,5 veces el ancho de hombros, pulgar alrededor de la barra.'],
      ['Escápulas', 'Arranca bajándolas y juntándolas (trapecio inferior y medio) antes de doblar los codos.'],
      ['Cuerpo', 'Abdomen firme y piernas juntas (un poco dobladas) para no balancearse; el mentón pasa la barra.'],
    ],
    por: 'El dorsal ancho es el que más trabaja; el trapecio inferior arranca el movimiento y trabaja más que en la supina; bíceps y pecho trabajan menos que en la supina (Youdas 2010).',
  },
  chinup: {
    n: 'Dominadas supinas', corto: 'Supinas', apoyo: [], colgado: true, fija: true, palma: 'atras', agarre: 1.5,
    m: { p: ['dorsales', 'biceps'], s: ['pecho', 'trapMed', 'antebrazos', 'deltPost'], e: ['lumbar', 'oblicuos', 'abs'] },
    tec: [
      ['Manos', 'Palmas hacia vos, al ancho de los hombros.'],
      ['Escápulas', 'Igual que en la prona: abajo y juntas primero.'],
      ['Cuerpo', 'Firme, sin balanceo; el pecho va hacia la barra.'],
    ],
    por: 'Con las palmas hacia vos trabajan más el bíceps y el pecho que en la prona (Youdas 2010); el dorsal sigue siendo el que más trabaja.',
  },
};

export const FUENTES = [
  ['Schoenfeld 2010 · Squatting kinematics and kinetics (J Strength Cond Res)', 'https://pubmed.ncbi.nlm.nih.gov/20182386/'],
  ['Gullett et al. 2009 · Back vs front squats (J Strength Cond Res)', 'https://pubmed.ncbi.nlm.nih.gov/19002072/'],
  ['Trebs et al. 2010 · Chest press at several angles, EMG (J Strength Cond Res)', 'https://pubmed.ncbi.nlm.nih.gov/20512064/'],
  ['Rodríguez-Ridao et al. 2020 · Five bench inclinations, EMG (IJERPH)', 'https://pubmed.ncbi.nlm.nih.gov/33049982/'],
  ['Youdas et al. 2010 · Pull-up vs chin-up, EMG (J Strength Cond Res)', 'https://pubmed.ncbi.nlm.nih.gov/21068680/'],
];
