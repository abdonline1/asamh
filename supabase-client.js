(() => {
    const sdk = window.supabase;
    if (!sdk?.createClient) {
        console.error("Supabase could not be loaded.");
        return;
    }

    const url = "https://dotdxvqfziryznnwmars.supabase.co";
    const publishableKey = "sb_publishable_7HJc2M6NxqO-MoIfFdwO5g__GuKS_dw";
    window.asamhSupabase = sdk.createClient(url, publishableKey, {
        auth: {
            autoRefreshToken: true,
            detectSessionInUrl: true,
            persistSession: true
        }
    });
})();
