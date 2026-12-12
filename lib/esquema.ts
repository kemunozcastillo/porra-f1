/**
 * Esquema de Postgres donde vive la Porra.
 *
 * El proyecto de Supabase aloja varias apps, una por esquema (ver
 * db/10_esquema_porra.sql). Todos los clientes le piden a la API este
 * esquema; si no estuviera en «Exposed schemas» del panel, la API lo
 * rechazaría.
 *
 * Archivo aparte para que lo puedan importar tanto el cliente del
 * navegador como los del servidor sin arrastrar `next/headers`.
 */
export const ESQUEMA = 'porra';
