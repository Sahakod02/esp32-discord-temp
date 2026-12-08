import { createClient } from '@supabase/supabase-js';
import { getConfig } from './config';

let cachedClient = null;
let cachedKey = '';

export function getSupabaseAdmin() {
  const config = getConfig();
  if (!config.isSupabaseConfigured) {
    return null;
  }

  const cacheSignature = `${config.supabaseUrl}::${config.supabaseKey}`;
  if (!cachedClient || cachedKey !== cacheSignature) {
    cachedClient = createClient(config.supabaseUrl, config.supabaseKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedKey = cacheSignature;
  }

  return cachedClient;
}
