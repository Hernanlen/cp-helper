// Textos de interfaz por juez: qué pedir como nickname y qué datos se pueden mostrar.
// level: 'full' (completo) | 'partial' (parcial) | 'none' (el juez no lo publica)

export const FEATURE_LABELS = {
  solved: 'Resueltos',
  unsolved: 'Sin resolver',
  tags: 'Temas',
  verdicts: 'Veredictos',
  rating: 'Rating',
};

export const JUDGE_INFO = {
  codeforces: {
    tagline: 'El más completo: todos tus envíos con veredicto, temas y dificultad.',
    hint: 'Tu handle, como aparece en codeforces.com/profile/…',
    features: { solved: 'full', unsolved: 'full', tags: 'full', verdicts: 'full', rating: 'full' },
  },
  atcoder: {
    tagline: 'Envíos completos y dificultad estimada. Temas por tipo de concurso (ABC-D, ARC-B…).',
    hint: 'Tu usuario de atcoder.jp (distingue mayúsculas).',
    features: { solved: 'full', unsolved: 'full', tags: 'partial', verdicts: 'full', rating: 'full' },
  },
  leetcode: {
    tagline: 'Totales por tema y dificultad, calendario y concursos. Lista de resueltos parcial.',
    hint: 'Tu usuario de leetcode.com (no leetcode.cn).',
    features: { solved: 'partial', unsolved: 'partial', tags: 'full', verdicts: 'partial', rating: 'full' },
  },
  codechef: {
    tagline: 'Rating, estrellas y total de resueltos; veredictos de tus envíos recientes.',
    hint: 'Tu usuario de codechef.com/users/…',
    features: { solved: 'partial', unsolved: 'partial', tags: 'none', verdicts: 'partial', rating: 'full' },
  },
  cses: {
    tagline: 'Avance por sección del CSES Problem Set (requiere configurar tu sesión).',
    hint: 'Tu ID numérico: el número de cses.fi/user/<ID>. Para ver tus resueltos hace falta la cookie de sesión (ver README).',
    features: { solved: 'partial', unsolved: 'partial', tags: 'full', verdicts: 'none', rating: 'none' },
  },
  hackerrank: {
    tagline: 'Desafíos resueltos, avance por dominio y calendario de envíos.',
    hint: 'Tu usuario de hackerrank.com/profile/…',
    features: { solved: 'full', unsolved: 'none', tags: 'partial', verdicts: 'none', rating: 'none' },
  },
  vjudge: {
    tagline: 'Aceptados y fallidos por juez de origen (UVa, SPOJ, POJ, Codeforces…).',
    hint: 'Tu usuario de vjudge.net.',
    features: { solved: 'full', unsolved: 'full', tags: 'partial', verdicts: 'none', rating: 'none' },
  },
  umsa: {
    tagline: 'Juez Virtual de la UMSA: todo el problemario con tu estado, temas y tus últimos 200 envíos.',
    hint: 'Tu usuario de jv.umsa.bo (el que aparece en el ranking).',
    features: { solved: 'full', unsolved: 'full', tags: 'partial', verdicts: 'partial', rating: 'none' },
  },
  kattis: {
    tagline: 'Solo puesto, puntaje, país y universidad: el resto es privado en Kattis.',
    hint: 'Tu usuario de open.kattis.com/users/…',
    features: { solved: 'none', unsolved: 'none', tags: 'none', verdicts: 'none', rating: 'partial' },
  },
};

export const infoFor = (id) => JUDGE_INFO[id] ?? { tagline: '', hint: '', features: {} };
