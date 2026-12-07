import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://eeqmfvkpdhbewnmsiprt.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVlcW1mdmtwZGhiZXdubXNpcHJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NjE5MDAsImV4cCI6MjExMjIzNzkwMH0.1wRLZg0aGpFmLDVZ5OzPi5qWGFohAfOKNLs6d4sjlwk';

export const isSupabaseConfigured = true;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
