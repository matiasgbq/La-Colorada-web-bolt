import { createHandler } from './handler.ts';

Deno.serve(createHandler({
  url: Deno.env.get('SUPABASE_URL') ?? '',
  service: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  anon: Deno.env.get('SUPABASE_ANON_KEY') ?? '',
}));
