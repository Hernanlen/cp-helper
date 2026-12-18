import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';

// Un único tooltip flotante para toda la app. Los gráficos llaman a
// show(evento, contenido) en hover/foco y a hide() al salir.
const TooltipContext = createContext({ show() {}, hide() {} });

export function TooltipProvider({ children }) {
  const [tip, setTip] = useState(null);
  const api = useMemo(
    () => ({
      show(event, content) {
        let x = event.clientX;
        let y = event.clientY;
        if (event.type === 'focus' || x == null) {
          const rect = event.currentTarget.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top;
        }
        setTip({ x, y, content });
      },
      hide() {
        setTip(null);
      },
    }),
    [],
  );
  return (
    <TooltipContext.Provider value={api}>
      {children}
      {tip && <TooltipBox {...tip} />}
    </TooltipContext.Provider>
  );
}

function TooltipBox({ x, y, content }) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ left: x + 14, top: y + 14 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    let left = x + 14;
    let top = y + 14;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    if (top + h > window.innerHeight - 8) top = y - h - 14;
    setPos({ left: Math.max(8, left), top: Math.max(8, top) });
  }, [x, y, content]);
  return (
    <div ref={ref} className="tooltip" role="tooltip" style={pos}>
      {content}
    </div>
  );
}

export const useTooltip = () => useContext(TooltipContext);

/** Contenido estándar: el valor primero (fuerte), la etiqueta después. */
export function TipContent({ value, label, lines = [] }) {
  return (
    <div>
      <div className="tip-value">{value}</div>
      {label && <div className="tip-label">{label}</div>}
      {lines.filter(Boolean).map((line, i) => (
        <div key={i} className="tip-label">
          {line}
        </div>
      ))}
    </div>
  );
}

/** Props para que un elemento muestre el tooltip con mouse y con teclado. */
export function useTipHandlers() {
  const tip = useTooltip();
  return (content) => ({
    onPointerMove: (e) => tip.show(e, typeof content === 'function' ? content() : content),
    onPointerLeave: tip.hide,
    onFocus: (e) => tip.show(e, typeof content === 'function' ? content() : content),
    onBlur: tip.hide,
  });
}
