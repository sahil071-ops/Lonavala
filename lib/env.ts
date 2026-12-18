import "server-only";

function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  get supabaseUrl() { return need("SUPABASE_URL"); },
  get supabaseSecretKey() { return need("SUPABASE_SECRET_KEY"); },
  get codePepper() { return need("CODE_PEPPER"); },
  get cronSecret() { return need("CRON_SECRET"); },
  get appUrl() { return need("APP_URL").replace(/\/$/, ""); },
};
