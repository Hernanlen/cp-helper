import { ExternalLink } from './ui.jsx';
import { clock, contestStyle, dayTitle, span, startDay } from '../contests.js';

export function JudgeTag({ id, name }) {
  const { color, short } = contestStyle(id);
  return (
    <span className="ctag" style={{ '--c': color }} title={name}>
      {short}
    </span>
  );
}

function Item({ contest: c, now, live }) {
  return (
    <li className="citem" style={{ '--c': contestStyle(c.judgeId).color }}>
      <div className="citem-when">
        <b>{live ? 'Ahora' : clock(c.start)}</b>
        <span>{span(c.end - c.start)}</span>
      </div>
      <div className="citem-main">
        <ExternalLink href={c.url} className="citem-name">{c.name}</ExternalLink>
        <div className="citem-meta">
          <JudgeTag id={c.judgeId} name={c.judgeName} />
          <span>{c.judgeName}</span>
          {c.note && <span className="chip">{c.note}</span>}
        </div>
      </div>
      <div className={`citem-left ${live ? 'live' : ''}`}>
        {live ? `termina en ${span(c.end - now / 1000)}` : `en ${span(c.start - now / 1000)}`}
      </div>
    </li>
  );
}

/** Lista de contests agrupada por día, con los que están en curso primero. */
export function ContestAgenda({ contests, now, headings = true }) {
  const groups = new Map();
  for (const c of contests) {
    const key = c.start * 1000 <= now ? 'live' : startDay(c);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(c);
  }
  return (
    <div className="agenda">
      {[...groups].map(([key, items]) => (
        <section key={key}>
          {(headings || key === 'live') && (
            <h3 className={`agenda-day ${key === 'live' ? 'live' : ''}`}>{key === 'live' ? 'En curso' : dayTitle(key, now)}</h3>
          )}
          <ul>
            {items.map((c) => (
              <Item key={c.key} contest={c} now={now} live={key === 'live'} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
