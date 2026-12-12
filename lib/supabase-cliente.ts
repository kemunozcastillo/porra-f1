'use client';

import { createBrowserClient } from '@supabase/ssr';
import { ESQUEMA } from './esquema';

/** Cliente de Supabase para componentes que corren en el navegador. */
export function clienteNavegador() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { db: { schema: ESQUEMA } }
  );
}
