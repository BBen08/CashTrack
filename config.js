// CashTrack settings. This file is public (it is on GitHub), which is fine:
// the publishable key only lets people TRY to log in. Your data is protected
// by the login + the database rules in supabase/schema.sql.
window.CASHTRACK_CONFIG = {
  APP_NAME: 'CashTrack',

  // Paste these from Supabase -> Project Settings -> API (or "Connect").
  // Leave them empty to use the app on this device only (no login, no sync).
  SUPABASE_URL: 'https://bydpthbqsavkwaawdjyi.supabase.co',
  SUPABASE_KEY: 'sb_publishable_K7PAFPqrMDQ_IUsjNq17YA_alIEvBr7', // the "publishable" (or "anon public") key, NEVER the secret/service_role key
};
