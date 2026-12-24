const client = window.asamhSupabase;
const authButton = document.querySelector("#navAuthBtn");
const proLink = document.querySelector("#navProBtn");
const formulaLink = document.querySelector("[data-pro-game]");

async function signOutSitewide(event, button = event.currentTarget) {
    event.preventDefault();
    button.setAttribute("aria-busy", "true");
    try {
        await window.asamhSignOut();
        const loginUrl = new URL(button.dataset.loginUrl || "login.html", location.href);
        loginUrl.searchParams.set("signed-out", "1");
        location.href = loginUrl.href;
    } catch (error) {
        console.error("Logout failed:", error);
        alert("Abmelden ist gerade nicht möglich. Bitte versuche es erneut.");
    } finally {
        button.removeAttribute("aria-busy");
    }
}

document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest("[data-site-logout]");
    if (button) signOutSitewide(event, button);
});

async function getAccountAccess() {
    if (!client) throw new Error("Supabase konnte nicht geladen werden.");
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData.session;
    if (!session) return { session: null, isPro: false, isAdmin: false };

    const [proResult, adminResult] = await Promise.all([
        client.rpc("has_pro_access"),
        client.rpc("is_asamh_admin")
    ]);
    if (proResult.error) throw proResult.error;
    if (adminResult.error) throw adminResult.error;
    return {
        session,
        isPro: proResult.data === true,
        isAdmin: adminResult.data === true
    };
}

async function refreshHeader() {
    if (!authButton) return;
    try {
        const access = await getAccountAccess();
        if (!access.session) {
            authButton.textContent = "Login";
            authButton.href = "login.html";
            authButton.removeAttribute("data-site-logout");
            if (proLink) {
                proLink.textContent = "Pro";
                proLink.removeAttribute("aria-label");
            }
            proLink?.classList.toggle("pro-link-locked", true);
            return;
        }

        const email = access.session.user.email ?? "Account";
        authButton.textContent = `👤 ${email.split("@")[0]} (Logout)`;
        authButton.href = "#";
        authButton.setAttribute("data-site-logout", "");
        authButton.dataset.loginUrl = "login.html";
        proLink?.classList.toggle("pro-link-locked", !access.isPro);
        proLink?.classList.toggle("pro-link-active", access.isPro);
        if (proLink) proLink.textContent = access.isPro ? "Pro ✓" : "Pro";
        if (access.isAdmin && proLink) proLink.setAttribute("aria-label", "Pro-Mitglieder verwalten");
    } catch (error) {
        console.error("Could not load ASAMH account access:", error);
        if (proLink) proLink.textContent = "Pro";
    }
}

formulaLink?.addEventListener("click", async (event) => {
    event.preventDefault();
    formulaLink.setAttribute("aria-busy", "true");
    try {
        const access = await getAccountAccess();
        if (!access.session) {
            location.href = "login.html?next=formula-racer%2F";
            return;
        }
        location.href = access.isPro ? "formula-racer/" : "pro.html?locked=1";
    } catch (error) {
        console.error("Could not verify Formula Racer access:", error);
        alert("Dein Pro-Status konnte nicht geprüft werden. Prüfe deine Internetverbindung und versuche es erneut.");
    } finally {
        formulaLink.removeAttribute("aria-busy");
    }
});

proLink?.addEventListener("click", async (event) => {
    event.preventDefault();
    try {
        const access = await getAccountAccess();
        if (!access.session) {
            location.href = "login.html?next=pro.html";
            return;
        }
        location.href = access.isAdmin ? "pro-admin.html" : "pro.html";
    } catch (error) {
        console.error("Could not open Pro access:", error);
        alert("Dein Pro-Status konnte nicht geprüft werden. Prüfe deine Internetverbindung.");
    }
});

client?.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT" && document.body.dataset.authRequired === "true") {
        const loginUrl = new URL(document.body.dataset.loginUrl || "login.html", location.href);
        loginUrl.searchParams.set("signed-out", "1");
        location.replace(loginUrl.href);
    }
    window.setTimeout(refreshHeader, 0);
});
refreshHeader();
