/**
 * Conmutador Todos / Sin IAs. Son enlaces y no estado de cliente: el
 * filtro vive en la URL (`?ias=no`), así que se puede compartir y la
 * flecha de atrás del navegador funciona sola.
 */
export default function FiltroIas({ sinIas, todos, soloHumanos }: {
  sinIas: boolean;
  /** Esta misma página, sin el filtro. */
  todos: string;
  /** Esta misma página, con el filtro. */
  soloHumanos: string;
}) {
  const activo = { color: 'var(--texto)', borderColor: 'currentColor' };
  return (
    <div className="filtros" style={{ marginBottom: 22 }}>
      <a href={todos} aria-current={!sinIas ? 'page' : undefined} style={!sinIas ? activo : undefined}>
        Todos
      </a>
      <a href={soloHumanos} aria-current={sinIas ? 'page' : undefined} style={sinIas ? activo : undefined}>
        Sin IAs
      </a>
    </div>
  );
}

/** Añade `ias=no` a un enlace cuando el filtro está activo. */
export function conFiltro(href: string, sinIas: boolean) {
  return sinIas ? `${href}${href.includes('?') ? '&' : '?'}ias=no` : href;
}
