import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { createClient } from '@supabase/supabase-js';

const VETS = [
  { username: 'satyajeet', full_name: 'Satyajeet', envKey: 'SATYAJEET_PASSWORD' },
  { username: 'dhananjay', full_name: 'Dhananjay', envKey: 'DHANANJAY_PASSWORD' },
  { username: 'sagar', full_name: 'Sagar', envKey: 'SAGAR_PASSWORD' },
];

const EMAIL_DOMAIN = 'vetledger.app';

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

async function listAllAuthUsers(supabase) {
  const all = [];
  let page = 1;
  const perPage = 100;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list Supabase auth users: ${error.message}`);
    }
    const users = data?.users ?? [];
    all.push(...users);
    if (users.length < perPage) {
      break;
    }
    page += 1;
  }

  return all;
}

async function resolvePassword(rl, vet) {
  const fromEnv = process.env[vet.envKey] ?? process.env.DEFAULT_VET_PASSWORD;
  if (fromEnv && fromEnv.trim().length >= 6) {
    return fromEnv.trim();
  }

  while (true) {
    const answer = (
      await rl.question(`Enter password for ${vet.full_name} (${vet.username}@${EMAIL_DOMAIN}) [min 6 chars]: `)
    ).trim();
    if (answer.length >= 6) {
      return answer;
    }
    console.log('Password must be at least 6 characters.');
  }
}

async function main() {
  const root = process.cwd();
  loadEnvFile(path.join(root, '.env.admin'));
  loadEnvFile(path.join(root, '.env.local'));
  loadEnvFile(path.join(root, '.env'));

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl) {
    console.error('Missing EXPO_PUBLIC_SUPABASE_URL in environment or .env');
    process.exit(1);
  }
  if (!secretKey) {
    console.error(
      'Missing SUPABASE_SECRET_KEY. Set $env:SUPABASE_SECRET_KEY in PowerShell or add it to .env.admin (never EXPO_PUBLIC_).'
    );
    process.exit(1);
  }
  if (secretKey.startsWith('sb_publishable_')) {
    console.error(
      'SUPABASE_SECRET_KEY is set to a publishable key (sb_publishable_...). Use your sb_secret_... key from Supabase Project Settings -> API Keys.'
    );
    process.exit(1);
  }

  const resetPasswords = process.argv.includes('--reset-passwords');
  const userArg = process.argv.find((arg) => arg.startsWith('--user='));
  const targetUsername = userArg ? userArg.slice('--user='.length).trim().toLowerCase() : null;
  const targetVets = targetUsername
    ? VETS.filter((vet) => vet.username === targetUsername)
    : VETS;

  if (targetUsername && targetVets.length === 0) {
    console.error(`Unknown vet username "${targetUsername}". Valid values: ${VETS.map((v) => v.username).join(', ')}`);
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Verify admin auth access first, then verify public.vets table access.
  const existingUsers = await listAllAuthUsers(supabase);

  const { error: schemaCheckError } = await supabase.from('vets').select('id').limit(1);
  if (schemaCheckError) {
    console.error(`Could not access public.vets: ${schemaCheckError.message}`);
    console.error(
      'Re-run the latest supabase/schema.sql (including the GRANT statements) in Supabase Dashboard -> SQL Editor, then re-run this script.'
    );
    process.exit(1);
  }
  const byEmail = new Map(
    existingUsers
      .filter((u) => typeof u.email === 'string')
      .map((u) => [u.email.toLowerCase(), u])
  );

  const rl = readline.createInterface({ input, output });
  try {
    for (const vet of targetVets) {
      const email = `${vet.username}@${EMAIL_DOMAIN}`;
      let authUser = byEmail.get(email);

      if (!authUser) {
        const password = await resolvePassword(rl, vet);
        const { data, error } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            username: vet.username,
            full_name: vet.full_name,
          },
        });
        if (error || !data.user) {
          throw new Error(`Failed to create user ${email}: ${error?.message ?? 'unknown error'}`);
        }
        authUser = data.user;
        console.log(`Created Auth user: ${email} (${authUser.id})`);
      } else if (resetPasswords) {
        const password = await resolvePassword(rl, vet);
        const { error } = await supabase.auth.admin.updateUserById(authUser.id, { password });
        if (error) {
          throw new Error(`Failed to update password for ${email}: ${error.message}`);
        }
        console.log(`Updated password for: ${email} (${authUser.id})`);
      } else {
        console.log(`Auth user already exists: ${email} (${authUser.id})`);
      }

      const { error: upsertError } = await supabase.from('vets').upsert(
        {
          id: authUser.id,
          username: vet.username,
          full_name: vet.full_name,
        },
        { onConflict: 'id' }
      );
      if (upsertError) {
        throw new Error(`Failed to upsert public.vets for ${vet.username}: ${upsertError.message}`);
      }
    }
  } finally {
    rl.close();
  }

  const { data: vetsRows, error: listVetsError } = await supabase
    .from('vets')
    .select('id, username, full_name, created_at')
    .order('username', { ascending: true });

  if (listVetsError) {
    throw new Error(`Failed to read public.vets: ${listVetsError.message}`);
  }

  console.log('\nProvisioned vets in public.vets:');
  console.table(vetsRows ?? []);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
