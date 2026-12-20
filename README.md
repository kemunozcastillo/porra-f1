# 🏁 Porra F1

Web de pronósticos de Fórmula 1 para un grupo de amigos que juega desde 2023.
La porra nació en una planilla de Google Sheets y la migré a una aplicación propia:
cada participante carga su pronóstico antes de cada Gran Premio, el sistema calcula
los puntajes cuando se publica el resultado oficial y la clasificación se actualiza sola.

**Stack:** Next.js 15 · React · TypeScript · Supabase (Postgres + Auth) · Vercel

**Demo:** [porra-f1.vercel.app](https://porra-f1.vercel.app/)

<!-- Agregar una captura de la clasificación:
![Clasificación](docs/captura-clasificacion.png)
-->

---

## Funcionalidades

- **Clasificación pública** con dos tablas: el acumulado de puntos y un campeonato paralelo
  con la escala de la F1 (25-18-15-…) según la posición en cada ronda.
- **Pronósticos por Gran Premio** con cierre automático por fecha: equipos en clasificación
  y carrera, podios, piloto del día, vuelta rápida, interrupciones, abandonos y estrategia
  de neumáticos.
- **Fines de semana con sprint**: el mismo pronóstico se puntúa dos veces, con una escala
  reducida para el sprint.
- **Comodines** por temporada (boost y boost a ciegas), cada uno con su propio plazo.
- **Participantes IA**: ChatGPT, Grok y Gemini compiten como un jugador más. El panel genera
  las instrucciones y la plantilla JSON para cada modelo, valida la respuesta y la guarda.
  Además hay un bot de referencia, *Réplica*, que repite el resultado de la ronda anterior.
  La clasificación se puede filtrar para ver solo a los humanos.
- **Panel de administración** para publicar resultados oficiales y recalcular la ronda.
- **Login con Discord o Google** vía Supabase Auth.

## Decisiones técnicas

- **Motor de puntaje como función pura** (`lib/puntaje.ts`): no depende de la base de datos,
  así que se puede leer, probar y usar para recalcular una temporada completa.
- **Las reglas las impone la base, no el navegador.** Políticas RLS de Postgres comparan
  `now()` contra la hora de cierre en cada inserción, de modo que un pronóstico fuera de
  plazo se rechaza aunque alguien manipule el formulario. Los pronósticos ajenos no son
  visibles hasta que cierra la sesión.
- **Un solo reloj.** La hora de envío la estampa Postgres en UTC; en la planilla la ponía
  el computador de cada participante, y eso causaba diferencias por zona horaria.
- **Migración validada.** Un script en Python convierte el Excel histórico a SQL y recalcula
  los puntajes ya registrados: 185 de 199 coinciden exactamente, y las 14 diferencias se
  deben a fórmulas corridas en la planilla original, no al motor.
- **Costo cero.** Todo corre dentro de los planes gratuitos de Vercel y Supabase.

## Estructura

```
app/
  page.tsx              clasificación general
  pronostico/           carga del pronóstico
  gp/[slug]/            detalle de una ronda con desglose por participante
  admin/                carga de resultados y pronósticos de las IA
  reglas/               reglamento
  acciones.ts           server actions
components/             formularios y componentes de la interfaz
lib/
  puntaje.ts            motor de puntuación
  recalcular.ts         aplica el motor y escribe en la base
db/                     esquema SQL, políticas RLS y migraciones
scripts/migrar_excel.py conversión del Excel a SQL con informe de validación
```

## Correr en local

```bash
npm install
cp .env.example .env.local   # completar con las claves de Supabase
npm run dev
```

La puesta en marcha completa (base de datos, login, despliegue en Vercel), las reglas de
puntuación y el detalle de la migración desde la planilla están en
[docs/NOTAS-TECNICAS.md](docs/NOTAS-TECNICAS.md).

## Autor

Kevin Muñoz Castillo — [LinkedIn](https://cl.linkedin.com/in/kevin-munoz-castillo)
