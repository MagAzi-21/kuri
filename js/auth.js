(() => {
  function getClient() {
    const client = window.KuriSupabase?.client;
    if (!client) throw new Error('Supabase is not configured.');
    return client;
  }

  function mapAdminUser(user, profile) {
    return {
      authenticated: true,
      role: profile.role,
      id: profile.id,
      tgId: profile.telegram_id,
      email: profile.email || user.email,
      name: profile.full_name || user.email,
      orgName: profile.org_name || 'Kuri Platform HQ',
      status: profile.status,
      method: 'supabase_auth',
    };
  }

  async function getProfile(userId) {
    const { data, error } = await getClient()
      .from('profiles')
      .select('id,email,full_name,org_name,telegram_id,role,status')
      .eq('id', userId)
      .maybeSingle();
    if (error) throw new Error(error.message || 'Could not load the staff profile.');
    return data;
  }

  async function checkAdminAuth() {
    const client = getClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw new Error(error.message || 'Could not check the sign-in session.');
    const user = data.session?.user;
    if (!user) return { authenticated: false, role: null, error: null };

    const profile = await getProfile(user.id);
    if (!profile || profile.status !== 'APPROVED') {
      await client.auth.signOut();
      return { authenticated: false, role: null, error: null };
    }

    return mapAdminUser(user, profile);
  }

  async function signInOrganizer(email, password) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Enter your email and password.' };
    }

    const client = getClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error) return { ok: false, error: error.message };

    const profile = await getProfile(data.user.id);
    if (!profile) {
      await client.auth.signOut();
      return { ok: false, error: 'Staff profile not found. Contact the Super Admin.' };
    }
    if (profile.status !== 'APPROVED') {
      await client.auth.signOut();
      return { ok: false, error: 'Your organizer account is pending approval or suspended.' };
    }

    return { ok: true, user: mapAdminUser(data.user, profile) };
  }

  async function applyAsOrganizer({ name, orgName, tgId, email, password }) {
    const cleanName = String(name || '').trim();
    const cleanOrg = String(orgName || '').trim();
    const cleanTgId = String(tgId || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || !cleanOrg || !cleanTgId || !cleanEmail || !password) {
      return { ok: false, error: 'All fields are required.' };
    }
    if (!/^\d+$/.test(cleanTgId)) {
      return { ok: false, error: 'Telegram User ID must be numeric.' };
    }
    if (String(password).length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters.' };
    }

    const { data, error } = await getClient().auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/admin.html`,
        data: {
          full_name: cleanName,
          org_name: cleanOrg,
          telegram_id: cleanTgId,
        },
      },
    });
    if (error) {
      const errorMessage = String(error.message || '');
      if (
        error.code === 'over_email_send_rate_limit' ||
        /email rate limit exceeded/i.test(errorMessage)
      ) {
        return {
          ok: false,
          error: 'Too many confirmation emails were requested recently. Check your inbox for the latest email. If you already applied, switch to Sign In; otherwise wait before trying again.',
        };
      }
      return { ok: false, error: errorMessage || 'Could not submit the organizer application.' };
    }
    if (!data.user) return { ok: false, error: 'Supabase did not create an account.' };

    if (data.session) {
      const { error: signOutError } = await getClient().auth.signOut();
      if (signOutError) throw new Error(signOutError.message || 'Could not end the pending signup session.');
    }

    return {
      ok: true,
      organizer: { name: cleanName, orgName: cleanOrg, email: cleanEmail, status: 'PENDING' },
      confirmationRequired: !data.session,
    };
  }

  async function signOutOrganizer() {
    const { error } = await getClient().auth.signOut();
    if (error) throw new Error(error.message || 'Could not sign out.');
  }

  window.KuriAdminAuth = {
    checkAdminAuth,
    signInOrganizer,
    applyAsOrganizer,
    signOutOrganizer,
  };
})();
