(() => {
  const projectUrl = 'https://dkoyjkxjpblburnjjopz.supabase.co';
  const publishableKey = 'sb_publishable_XlZl999ThvXZxmVEzjgnpQ_jyl2eV4i';

  if (!window.supabase?.createClient) {
    throw new Error('Supabase client library did not load.');
  }

  window.KuriSupabase = {
    client: window.supabase.createClient(projectUrl, publishableKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    }),
    projectUrl,
    publishableKey,
  };
})();
