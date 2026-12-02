// Supabase connection settings.
// Find both values in your Supabase dashboard: Project Settings -> API.
// The anon key is designed to be public (it is safe in browser code) because
// Row Level Security in supabase.sql controls what each user can read/write.
// NEVER put the "service_role" key here.
//
// Leave these empty to run in local-only guest mode (no accounts, no chat).
window.POKEDEX_CONFIG = {
  SUPABASE_URL: '',       // e.g. 'https://abcdxyz.supabase.co'
  SUPABASE_ANON_KEY: '',  // e.g. 'eyJhbGciOi...'
  // Usernames are stored as <username>@EMAIL_DOMAIN. No mail is ever sent.
  EMAIL_DOMAIN: 'users.pokedex.world'
};
