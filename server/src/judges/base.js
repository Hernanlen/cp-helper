// Forma común de la respuesta de cualquier juez. El frontend solo conoce esta forma.
//
// capabilities indica qué tan completo es cada dato, porque cada juez expone cosas distintas:
//   solved / unsolved: 'full' | 'partial' | 'count' | 'none'
//   tags:              'full' (con fallos por tema) | 'counts' (solo resueltos) | 'none'
//   verdicts:          'full' | 'partial' (muestra de envíos) | 'binary' (aceptado/no) | 'none'
//   ratingHistory, activity: boolean
export function buildResult(judge, handle, parts) {
  return {
    judge,
    handle,
    fetchedAt: Date.now(),
    profile: null,
    capabilities: {},
    notes: [],
    stats: {},
    solved: [],
    unsolved: [],
    verdicts: null,
    tags: null,
    difficulty: null,
    ratingHistory: [],
    activity: null,
    languages: [],
    weakTopics: [],
    recommendations: [],
    groups: null,
    ...parts,
  };
}

export function formatDate(unixSeconds) {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}
