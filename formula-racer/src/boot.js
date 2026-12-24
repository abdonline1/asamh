async function startGame() {
  const client = window.asamhSupabase;
  if (!client) throw new Error("Supabase authentication could not be loaded.");

  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) {
    location.replace("../login.html?next=formula-racer%2F");
    return;
  }

  const { data: isPro, error: proError } = await client.rpc("has_pro_access");
  if (proError) throw proError;
  if (isPro !== true) {
    location.replace("../pro.html?locked=1");
    return;
  }

  await import("./main.js");
}

startGame().catch((error) => {
  console.error("Formula Racer access check failed:", error);
  const alert = document.querySelector("#boot-error");
  alert.querySelector("strong").textContent = "ZUGANG KONNTE NICHT GEPRÜFT WERDEN";
  alert.querySelector("span").textContent = "Verbinde dich mit dem Internet und melde dich erneut an.";
  alert.classList.remove("is-hidden");
});
