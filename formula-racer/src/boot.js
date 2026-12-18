import("./main.js").catch((error) => {
  console.error("Formula Racer could not start:", error);
  document.querySelector("#boot-error")?.classList.remove("is-hidden");
});
