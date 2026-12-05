import { clienteServidor } from '@/lib/supabase';
import { clasificarGP } from '@/lib/puntaje';

export const revalidate = 60;

type FilaAcumulado = {
  participante: string; tipo: string; total: number;
  puntos_sesiones: number; puntos_medallas: number; puntos_boost: number;
  oros: number; platas: number; bronces: number; cuartos: number;
};

type FilaF1 = {
  participante: string; tipo: string; puntos: number;
  victorias: number; podios: number; rondas_en_puntos: number;
};

type FilaMedallero = {
  participante: string; tipo: string;
  oros: number; platas: number; bronces: number; cuartos: number; podios: number;
};

type Fila = FilaAcumulado | FilaF1 | FilaMedallero;

/** Lo que hace falta para desempatar por criterio olímpico. */
type Medallable = { oros?: number; platas?: number; bronces?: number; cuartos?: number };

/**
 * Las medallas se leen en el mismo orden que las ordena: oro, plata,
 * bronce y, como último desempate, cuartos puestos. Los colores son los
 * de la tira de rondas, para que una fila y su tira se lean igual.
 *
 * Los rótulos van una sola vez en la cabecera: repetirlos en cada fila
 * era lo que descolocaba los números, porque "oro" y "cuartos" no miden
 * lo mismo.
 */
const ESCALONES = [
  { clave: 'oros'    as const, rotulo: 'Oro',    color: 'var(--violeta)' },
  { clave: 'platas'  as const, rotulo: 'Plata',  color: 'var(--verde)' },
  { clave: 'bronces' as const, rotulo: 'Bronce', color: 'var(--ambar)' },
  { clave: 'cuartos' as const, rotulo: '4º',     color: 'var(--tenue)' },
];

function Medallas({ fila }: { fila: FilaMedallero }) {
  return (
    <div className="medallas">
      {ESCALONES.map((e) => (
        <span key={e.clave} style={{ color: fila[e.clave] ? e.color : '#3F4A57' }}>
          {fila[e.clave]}
        </span>
      ))}
    </div>
  );
}

function CabeceraMedallero() {
  return (
    <div className="cabecera-medallero">
      <span />
      <span />
      <div className="medallas">
        {ESCALONES.map((e) => <span key={e.clave}>{e.rotulo}</span>)}
      </div>
    </div>
  );
}

export default async function Clasificacion({
  searchParams,
}: { searchParams: Promise<{ tabla?: string; tipo?: string; ias?: string }> }) {
  const { tabla, tipo, ias } = await searchParams;
  const sinIas = ias === 'no';
  const esF1 = tabla === 'f1';
  const esMedallero = tabla === 'podios';
  const esBoosts = tabla === 'boosts';
  const supabase = await clienteServidor();

  const [acumulado, campeonato, medallero, { data: gps }, { data: posiciones }, { data: comodines }, { data: puntajesGp }] =
    await Promise.all([
      supabase.from('clasificacion').select('*'),
      supabase.from('campeonato_f1').select('*'),
      supabase.from('medallero').select('*'),
      supabase.from('gps').select('id, ronda, nombre, slug, estado').order('ronda'),
      supabase.from('posiciones_gp').select('participante, gp_id, medalla, total_gp'),
      // RLS sólo deja ver los comodines ajenos una vez cerrada su ronda,
      // así que un boost de la ronda en curso no se le filtra a nadie.
      supabase.from('comodines').select('participante, tipo, gp_id'),
      supabase.from('puntajes').select('participante, gp_id, puntos').eq('sesion', 'gp'),
    ]);

  // Sin IAs: cada ronda se reordena sólo entre humanos, como si las IAs
  // no hubieran corrido, con `clasificarGP`, la misma función que reparte
  // medallas y puntos F1 en la tabla general, así que empates y escalas
  // son idénticos. Lo que no depende del rival -el puntaje de cada sesión
  // y el boost- no cambia.
  const filasAcum = (acumulado.data ?? []) as FilaAcumulado[];
  const humanos = new Set(filasAcum.filter((f) => f.tipo === 'humano').map((f) => f.participante));

  const porRonda = new Map<number, { participante: string; total_gp: number }[]>();
  (posiciones ?? []).forEach((p) => {
    if (!humanos.has(p.participante)) return;
    const lista = porRonda.get(p.gp_id) ?? [];
    lista.push({ participante: p.participante, total_gp: p.total_gp });
    porRonda.set(p.gp_id, lista);
  });
  const posHumanas = [...porRonda].flatMap(([gp_id, lista]) =>
    clasificarGP(lista).map((f) => ({ ...f, gp_id })));

  const CERO = { medallas: 0, f1: 0, oros: 0, platas: 0, bronces: 0, cuartos: 0, victorias: 0, podios: 0, enPuntos: 0 };
  const entreHumanos = new Map<string, typeof CERO>();
  posHumanas.forEach((p) => {
    const a = { ...(entreHumanos.get(p.participante) ?? CERO) };
    a.medallas += p.medalla;
    a.f1 += p.puntos_f1;
    if (p.medalla === 3) a.oros++;
    if (p.medalla === 2) a.platas++;
    if (p.medalla === 1) a.bronces++;
    if (p.posicion === 4) a.cuartos++;
    if (p.posicion === 1) a.victorias++;
    if (p.posicion <= 3) a.podios++;
    if (p.puntos_f1 > 0) a.enPuntos++;
    entreHumanos.set(p.participante, a);
  });
  const de = (n: string) => entreHumanos.get(n) ?? CERO;

  const medallaDe = new Map<string, number>();
  (sinIas ? posHumanas : posiciones ?? [])
    .forEach((p) => medallaDe.set(`${p.participante}|${p.gp_id}`, p.medalla));

  // El boost duplica la sesión de Gran Premio, así que lo que sumó es
  // exactamente el puntaje de esa sesión: se cobra una segunda vez.
  const puntajeGpDe = new Map<string, number>();
  (puntajesGp ?? []).forEach((p) => puntajeGpDe.set(`${p.participante}|${p.gp_id}`, p.puntos));

  const gpPorId = new Map(gps?.map((g) => [g.id, g]) ?? []);
  const todosLosBoosts = (comodines ?? [])
    .map((c) => ({
      participante: c.participante as string,
      tipo: c.tipo as string,
      gp: gpPorId.get(c.gp_id),
      // El Cambio no suma: sólo deja reescribir la carrera. `null` lo
      // distingue de una ronda que aún no se corrió, que es `undefined`.
      puntos: c.tipo === 'cambio' ? null : puntajeGpDe.get(`${c.participante}|${c.gp_id}`),
    }))
    .filter((b) => !sinIas || humanos.has(b.participante))
    .sort((a, b) => (b.puntos ?? -1) - (a.puntos ?? -1));

  const filtroTipo = tipo === 'boost' || tipo === 'boost_ciegas' || tipo === 'cambio' ? tipo : null;
  const boosts = filtroTipo ? todosLosBoosts.filter((b) => b.tipo === filtroTipo) : todosLosBoosts;

  const FILTROS = [
    { valor: null,            rotulo: 'Todos',    color: 'var(--texto)' },
    { valor: 'boost',         rotulo: 'Normal',   color: 'var(--violeta)' },
    { valor: 'boost_ciegas',  rotulo: 'A ciegas', color: 'var(--ambar)' },
    { valor: 'cambio',        rotulo: 'Cambio',   color: 'var(--verde)' },
  ] as const;

  // El orden se decide aquí y no en el `order by` de la vista, por dos
  // razones. PostgREST no garantiza que ese orden sobreviva a la
  // consulta, que es de donde salía que dos empatados a puntos
  // aparecieran en cualquier orden. Y así la regla se lee de un vistazo
  // en vez de estar enterrada en SQL.
  //
  // `?? 0` para que una vista sin `cuartos` degrade en lugar de romper.
  const porMedallas = (a: Medallable, b: Medallable) =>
    (b.oros ?? 0)    - (a.oros ?? 0)
    || (b.platas ?? 0)  - (a.platas ?? 0)
    || (b.bronces ?? 0) - (a.bronces ?? 0)
    || (b.cuartos ?? 0) - (a.cuartos ?? 0);

  const desempate = (a: Fila, b: Fila) => a.participante.localeCompare(b.participante);

  const datosAcum: FilaAcumulado[] = sinIas
    ? filasAcum.filter((f) => humanos.has(f.participante)).map((f) => {
        const a = de(f.participante);
        return {
          ...f,
          puntos_medallas: a.medallas,
          total: f.puntos_sesiones + a.medallas + f.puntos_boost,
          oros: a.oros, platas: a.platas, bronces: a.bronces, cuartos: a.cuartos,
        };
      })
    : filasAcum;

  const datosF1: FilaF1[] = sinIas
    ? [...humanos].map((n) => {
        const a = de(n);
        return { participante: n, tipo: 'humano', puntos: a.f1, victorias: a.victorias,
                 podios: a.podios, rondas_en_puntos: a.enPuntos };
      })
    : (campeonato.data ?? []) as FilaF1[];

  const datosMedallero: FilaMedallero[] = sinIas
    ? [...humanos].map((n) => {
        const a = de(n);
        return { participante: n, tipo: 'humano', oros: a.oros, platas: a.platas,
                 bronces: a.bronces, cuartos: a.cuartos, podios: a.podios };
      })
    : (medallero.data ?? []) as FilaMedallero[];

  const filas: Fila[] = esMedallero
    ? [...datosMedallero]
        .sort((a, b) => porMedallas(a, b) || desempate(a, b))
    : esF1
      ? [...datosF1].sort((a, b) =>
          b.puntos - a.puntos
          || b.victorias - a.victorias
          || b.podios - a.podios
          || desempate(a, b))
      // Empate a puntos en el acumulado: manda el medallero.
      : [...datosAcum].sort((a, b) =>
          b.total - a.total || porMedallas(a, b) || desempate(a, b));

  const valorDe = (f: Fila) =>
    esMedallero ? (f as FilaMedallero).oros
    : esF1 ? (f as FilaF1).puntos
    : (f as FilaAcumulado).total;

  const lider = filas.length ? valorDe(filas[0]) : 0;
  const disputadas = gps?.filter((g) => g.estado === 'finalizado').length ?? 0;
  const proximo = gps?.find((g) => g.estado === 'abierto') ?? gps?.find((g) => g.estado === 'proximo');
  const slugDe = new Map(gps?.map((g) => [g.id, g.slug]) ?? []);

  const titulo = esBoosts
    ? <>Los<br />comodines</>
    : esMedallero
      ? <>El<br />medallero</>
      : esF1 ? <>Campeonato<br />paralelo</> : <>La tabla<br />no miente</>;

  const subtitulo = esBoosts
    ? 'Lo que sumó cada comodín quemado.'
    : esMedallero
      ? 'Criterio olímpico: primero los oros, después platas y bronces.'
      : esF1
        ? 'Escala de la F1 según la posición de cada ronda: 25-18-15-12-10-8-6-4-2-1.'
        : 'Todo lo acertado, más las medallas de ronda y el boost.';

  // El filtro de IAs viaja con la pestaña, para no perderlo al cambiar.
  const con = (base: string, quitarIas = !sinIas) =>
    quitarIas ? base : `${base}${base.includes('?') ? '&' : '?'}ias=no`;
  const aqui = tabla
    ? `/?tabla=${tabla}${esBoosts && filtroTipo ? `&tipo=${filtroTipo}` : ''}`
    : '/';

  return (
    <>
      <p className="rotulo">
        Temporada 2026 · {disputadas} rondas disputadas{sinIas && ' · sin IAs'}
      </p>
      <h1 className="titulo">{titulo}</h1>
      <p className="subtitulo">{subtitulo}</p>

      <nav className="nav" style={{ marginBottom: 14 }}>
        <a href={con('/')} aria-current={!esF1 && !esMedallero && !esBoosts ? 'page' : undefined}>Acumulado</a>
        <a href={con('/?tabla=f1')} aria-current={esF1 ? 'page' : undefined}>Puntos F1</a>
        <a href={con('/?tabla=podios')} aria-current={esMedallero ? 'page' : undefined}>Podios</a>
        <a href={con('/?tabla=boosts')} aria-current={esBoosts ? 'page' : undefined}>Comodines</a>
        <a href="/gp">Por ronda</a>
      </nav>

      <div className="filtros" style={{ marginBottom: 22 }}>
        <a href={con(aqui, true)} aria-current={!sinIas ? 'page' : undefined}
           style={!sinIas ? { color: 'var(--texto)', borderColor: 'currentColor' } : undefined}>
          Todos
        </a>
        <a href={con(aqui, false)} aria-current={sinIas ? 'page' : undefined}
           style={sinIas ? { color: 'var(--texto)', borderColor: 'currentColor' } : undefined}>
          Sin IAs
        </a>
      </div>

      {esBoosts ? (
        <>
        <div className="filtros">
          {FILTROS.map((f) => {
            const activo = filtroTipo === f.valor;
            const n = f.valor ? todosLosBoosts.filter((b) => b.tipo === f.valor).length : todosLosBoosts.length;
            return (
              <a key={f.rotulo}
                 href={con(f.valor ? `/?tabla=boosts&tipo=${f.valor}` : '/?tabla=boosts')}
                 aria-current={activo ? 'page' : undefined}
                 style={activo ? { color: f.color, borderColor: 'currentColor' } : undefined}>
                {f.rotulo} <span className="cuenta">{n}</span>
              </a>
            );
          })}
        </div>

        {boosts.length === 0 ? (
          <div className="vacio">
            {filtroTipo ? 'Nadie ha quemado ese comodín todavía.' : 'Todavía no hay ningún comodín declarado.'}
          </div>
        ) : (
          <div className="torre">
            {boosts.map((b, i) => (
              <div key={`${b.participante}|${b.tipo}`} className={`fila ${i === 0 ? 'lider' : ''}`}>
                <div className="pos">{i + 1}</div>
                <div className="nombre">
                  {b.participante}
                  <span className="comodin" data-tipo={b.tipo}>
                    {b.tipo === 'boost_ciegas' ? 'A CIEGAS' : b.tipo === 'cambio' ? 'CAMBIO' : 'NORMAL'}
                  </span>
                </div>
                <div className="gap">
                  {b.gp ? (
                    <a href={`/gp/${b.gp.slug}`}>R{b.gp.ronda} · {b.gp.nombre}</a>
                  ) : 'ronda desconocida'}
                </div>
                <div className="total">
                  {b.puntos === null
                    ? <span style={{ fontSize: 13, color: 'var(--tenue)' }}>no suma</span>
                    : b.puntos === undefined
                      ? <span style={{ fontSize: 13, color: 'var(--tenue)' }}>sin correr</span>
                      : <>+{b.puntos}</>}
                </div>
              </div>
            ))}
          </div>
        )}
        </>
      ) : filas.length === 0 ? (
        <div className="vacio">Todavía no hay puntajes cargados.</div>
      ) : (
        <div className="torre">
          {esMedallero && <CabeceraMedallero />}
          {filas.map((f, i) => (
            <div key={f.participante}
                 className={`fila ${esMedallero ? 'medallero' : ''} ${i === 0 ? 'lider' : i < 3 ? 'podio' : ''}`}>
              <div className="pos">{i + 1}</div>
              <div className="nombre">
                {f.participante}
                {f.tipo !== 'humano' && <span className="etiqueta-ia">{f.tipo}</span>}
              </div>
              {esMedallero ? (
                <Medallas fila={f as FilaMedallero} />
              ) : (
                <>
                  <div className="gap">
                    {esF1
                      ? `${(f as FilaF1).victorias} vict · ${(f as FilaF1).podios} podios`
                      : i === 0 ? 'líder' : `+${lider - valorDe(f)}`}
                  </div>
                  <div className="total">{valorDe(f)}</div>
                </>
              )}
              <div className="tira" aria-hidden={false}>
                {gps?.map((g) => {
                  const m = medallaDe.get(`${f.participante}|${g.id}`);
                  return (
                    <a
                      key={g.id}
                      className="bloque"
                      href={`/gp/${slugDe.get(g.id)}`}
                      data-medalla={m ?? 0}
                      data-jugado={g.estado === 'finalizado' ? 'si' : 'no'}
                      title={`${g.nombre}${m ? ` · ${m === 3 ? '1º' : m === 2 ? '2º' : '3º'} de la ronda` : ''}`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {proximo && (
        <>
          <p className="rotulo">Próxima ronda</p>
          <a className="tarjeta" href={`/gp/${proximo.slug}`} style={{ display: 'block' }}>
            <strong style={{ fontFamily: 'var(--display)', fontSize: 24, textTransform: 'uppercase' }}>
              R{proximo.ronda} · {proximo.nombre}
            </strong>
          </a>
        </>
      )}
    </>
  );
}
