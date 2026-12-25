# CP Helper

Panel de seguimiento de programación competitiva que junta en **una sola página** tu progreso en
Codeforces, AtCoder, LeetCode, CodeChef, CSES, HackerRank, VJudge, JV UMSA (Juez Virtual de la UMSA) y Kattis. Pones tu usuario de
cada juez una vez y cambias de juez desde el menú lateral, sin abrir cada sitio por separado.

**Página en línea:** [cp-helper-kappa.vercel.app](https://cp-helper-kappa.vercel.app). No hace falta registrarse.

![Página de inicio de CP Helper con la lista de jueces](docs/capturas/inicio.webp)

| Contests | Análisis | Problemas recomendados |
|---|---|---|
| ![Calendario mensual y lista de próximos contests](docs/capturas/contests.webp) | ![Actividad diaria, veredictos y resueltos por dificultad](docs/capturas/analisis.webp) | ![Explorador de problemas con filtros y temas](docs/capturas/problemas.webp) |

**Tecnología:** React 19 y Vite en el frontend, con gráficos SVG propios; Node.js y Express en la API; publicado en Vercel.

Para cada juez muestra (cuando el juez lo publica):

- Perfil, rating actual y máximo, y la **evolución del rating** concurso a concurso.
- **Explorador de problemas** con filtros *Recomendados*, *No resueltos*, *Intentados sin resolver*,
  *Resueltos* y *Ambos*. Cada estado tiene su color: resuelto en verde, intentado en ámbar, recomendado
  en morado. En **Codeforces, AtCoder, CSES y JV UMSA** se cruza tu perfil con el catálogo completo del juez, así
  que "No resueltos" incluye también los problemas que nunca intentaste (ordenados por cercanía a tu
  nivel). En los demás jueces el explorador usa solo los problemas que publica tu perfil. Tiene
  buscador, filtro por tema, rango de dificultad y varios órdenes.
- **Temas**: resueltos, sin resolver, envíos fallidos y % de fallos por tema.
- **En qué fallas más**: reparto de veredictos (WA, TLE, RE, MLE…) con una sugerencia según el más frecuente.
- **Qué repasar**: temas débiles detectados automáticamente, con el motivo.
- **Recomendados**: problemas que no intentaste, elegidos según tus temas débiles y tu nivel.
- Actividad diaria (calendario), resueltos por dificultad y lenguajes.

La pestaña **Resumen** combina todos los jueces: total de resueltos, temas unificados (por ejemplo,
`dp` de Codeforces + `Dynamic Programming` de LeetCode + la sección de CSES), temas débiles en común,
fallos totales por veredicto, actividad y una lista única de todos tus problemas.

La pestaña **Contests** muestra un calendario mensual y una lista con los próximos concursos, en la hora
de tu navegador y con cuenta regresiva. Arriba eliges qué jueces se tienen en cuenta; la elección se
guarda en tu navegador y vale también para la tarjeta "Próximos contests" del Resumen. No hace falta
haber conectado ningún juez. Detalles por juez:

- VJudge y Kattis vienen apagados: sus contests los crean los usuarios. De VJudge se muestran los
  programados, sin contraseña y de hasta una semana.
- LeetCode solo anuncia los dos siguientes. HackerRank casi no organiza concursos públicos.
- JV UMSA marca como "Privado" los que son solo para un curso o grupo.
- CSES no publica fechas, así que no aparece en el calendario.
- Se muestran los contests que empiezan dentro de los próximos 120 días.

## Cómo usarlo

Requisitos: Node.js 22 o más nuevo.

```bash
npm install        # instala servidor y cliente (workspaces)
npm run dev        # API en http://localhost:3001 + web en http://localhost:5173
```

Abre http://localhost:5173. La página de **Inicio** explica el sistema y muestra qué publica cada juez.
Haz clic en un juez (en el Inicio o en el menú lateral) y escribe tu nickname: solo se pide la primera
vez que entras a ese juez y se guarda en tu navegador (localStorage). Desde la vista del juez puedes
cambiar el nickname o desconectarlo.

Para producción:

```bash
npm run build      # compila el frontend en client/dist
npm start          # el servidor entrega la web y la API en http://localhost:3001
```

Tests del motor de análisis: `npm test`.

## Publicar en Vercel

El proyecto ya viene preparado (`vercel.json`, `api/index.js`, `.vercelignore`):

- El frontend se compila con `npm run build` y Vercel lo sirve desde `client/dist`.
- Toda la API de Express corre como **una sola función** (`api/index.js` reexporta `server/src/app.js`),
  con un máximo de 300 s por petición (límite del plan Hobby).
- En Vercel la caché en disco va a `/tmp` y la de memoria dura mientras la instancia siga viva: la
  primera consulta tras un rato sin uso puede tardar unos segundos más.

El proyecto de Vercel está conectado al repositorio de GitHub: **cada `git push` a `main` se publica
solo en producción**, y cada rama o pull request genera una vista previa con su propia URL.

Para publicar a mano sin pasar por Git (por ejemplo, cambios sin commitear):

```bash
npx vercel login          # una vez, abre el navegador para confirmar
npx vercel deploy --prod
```

No pongas `CSES_PHPSESSID` en las variables de Vercel: cualquier visitante usaría tu sesión de CSES.

## Qué publica cada juez

Ningún juez publica lo mismo. La página avisa en cada vista qué falta y por qué.

| Juez | Fuente | Resueltos | Sin resolver | Temas | Veredictos | Rating |
|---|---|---|---|---|---|---|
| Codeforces | API oficial | todos | todos | sí, con fallos por tema | todos | sí |
| AtCoder | atcoder.jp + [AtCoder Problems](https://kenkoooo.com/atcoder/) | todos | todos | por tipo de concurso y letra (ABC-D…)¹ | todos | sí |
| LeetCode | GraphQL pública | últimos 20 (los totales sí son completos) | solo la cantidad | conteo por tema | aceptado / no aceptado | sí |
| CodeChef | página de perfil | total exacto + muestra reciente | de la muestra reciente | no | de la muestra reciente | sí |
| CSES | cses.fi | con cookie² | con cookie² | secciones del problemset | no | no existe |
| HackerRank | REST de su sitio | sí | no | avance por dominio | no | no |
| VJudge | endpoint público | todos, por juez de origen | todos | solo problemas de Codeforces³ | no | no |
| JV UMSA | [jv.umsa.bo](https://jv.umsa.bo/oj/) (datos de su propia web) | todos los del problemario⁴ | todos | sí, con fallos por tema (pocos problemas etiquetados) | últimos 200 envíos | no |
| Kattis | página de perfil | no (es privado) | no | no | no | puntaje y puesto |

1. AtCoder no etiqueta problemas por tema; la dificultad es la estimada por AtCoder Problems.
2. CSES exige haber iniciado sesión para ver estadísticas. Copia `server/.env.example` como
   `server/.env` y pon en `CSES_PHPSESSID` la cookie `PHPSESSID` de tu sesión en cses.fi. Es una
   credencial de tu cuenta: no la compartas ni la subas a un repositorio. Sin ella se muestran
   envíos, lenguajes y las secciones del problemset. En CSES el usuario es tu **ID numérico**
   (lo ves en la URL de tu perfil: `cses.fi/user/12345`).
3. Los problemas de Codeforces resueltos en VJudge se cruzan con el problemset de Codeforces para
   obtener sus temas y dificultad.
4. El Juez Virtual de la UMSA ("Patito") publica su problemario con tus aceptados y fallos por
   problema, pero no la dificultad. Su ranking cuenta también problemas de concursos, por eso el
   total del ranking puede ser mayor que los resueltos del problemario.

## Cómo se detectan los temas débiles

- **Con envíos por tema** (Codeforces, AtCoder): puntaje = 45 % tasa de envíos fallidos + 35 %
  proporción de problemas sin resolver + 20 % poca práctica relativa a tu tema más practicado. Solo
  entran temas con al menos 2 problemas y 3 envíos, y el motivo se muestra en la tarjeta. Los errores
  de compilación no cuentan como fallo del tema.
- **Con conteos** (LeetCode, CSES, HackerRank): si se conoce el total del tema, los de menor % completado;
  si no, los temas clave muy por debajo de tu mediana.
- En el **Resumen** se toman los 3 primeros de cada juez, se agrupan por tema común y se ordenan
  poniendo primero los temas algorítmicos y los que aparecen en más de un juez.

## Estructura

```
server/                 API en Node + Express
  src/index.js          servidor local: la API + el frontend compilado
  src/app.js            rutas: GET /api/judges, GET /api/profile/:juez/:usuario[?refresh=1],
                        GET /api/catalog/:juez (catálogo completo: Codeforces, AtCoder, CSES y JV UMSA),
                        GET /api/contests/:juez[?refresh=1] (contests en curso y próximos)
  src/judges/*.js       un conector por juez; todos devuelven la misma forma (judges/base.js)
  src/lib/analysis.js   resueltos, intentos, veredictos, temas y temas débiles
  src/lib/contests.js   lectura de contests de cada juez y filtro de los vigentes
  src/lib/topics.js     taxonomía común de temas entre jueces
  src/lib/http.js       peticiones con límite por host (Codeforces 1 cada 2 s, AtCoder Problems 1/s)
  src/lib/cache.js      caché: perfiles 10 min y contests 20 min en memoria; problemsets 1 día en server/.cache
api/index.js            función de Vercel (reexporta server/src/app.js)
client/                 React + Vite (tema Dark Neon morado)
  src/views/            Inicio, Resumen, Contests y vista por juez (con el pedido de nickname)
  src/contests.js       jueces elegidos para el calendario, colores y formato de fechas
  src/judgeInfo.js      textos por juez: qué pedir y qué datos publica
  src/components/       gráficos SVG propios, tablas y tarjetas
```

Para agregar otro juez: crea `server/src/judges/<juez>.js` que exporte `{ id, name, site,
handleLabel, handlePlaceholder, fetchProfile }`, haz que `fetchProfile` devuelva `buildResult(...)`
y regístralo en `server/src/judges/index.js`. El frontend lo muestra sin cambios. Si además exporta
`fetchContests` (lista de `{ id, name, url, start, end, note }`), aparece en el calendario.

## Notas

- El servidor es necesario porque casi ningún juez permite que el navegador consulte sus datos
  directamente (CORS); además centraliza los límites de peticiones y la caché.
- CodeChef, Kattis, CSES y los contests de AtCoder, Kattis y JV UMSA se leen del HTML de sus páginas: si cambian su diseño, el conector
  correspondiente puede necesitar ajustes.
- La primera carga de un usuario con muchos envíos tarda unos segundos (Codeforces exige 2 s entre
  llamadas y AtCoder Problems pagina de a 500 envíos). Después se sirve desde la caché.
- **Juki Judge** (judge.juki.app) todavía no está incluido: su API (`api.juki.app`) solo responde a
  peticiones que vienen de su propio sitio ("unknown origin") y las páginas no traen los datos en el
  HTML. Si el equipo de Juki habilita el dominio de CP Helper o una API pública, el conector se puede
  agregar como los demás (`server/src/judges/`).
