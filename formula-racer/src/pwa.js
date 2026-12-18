const installButton = document.querySelector("#install-app");
let installPrompt;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  try {
    const prompt = installPrompt;
    installPrompt = undefined;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    installButton.hidden = true;
    if (choice.outcome === "accepted") {
      installButton.setAttribute("aria-label", "ASAMH Formula Racer installed");
    }
  } catch (error) {
    installButton.hidden = true;
    console.error("Could not start the Formula Racer install prompt:", error);
  }
});

window.addEventListener("appinstalled", () => {
  installPrompt = undefined;
  installButton.hidden = true;
});

if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register(new URL("../service-worker.js", import.meta.url), {
    scope: new URL("../", import.meta.url).pathname
  }).catch((error) => {
    console.error("Could not register the Formula Racer offline cache:", error);
  });
}
