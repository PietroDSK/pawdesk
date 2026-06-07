import { bootstrapApp } from "./app";

void bootstrapApp(document.getElementById("app")).catch((error: unknown) => {
  const root = document.getElementById("app");
  console.error("Failed to bootstrap renderer", error);

  if (root) {
    const message = error instanceof Error ? error.message : String(error);
    root.innerHTML = `
      <div class="fatal-error">
        <h1>Pawdesk failed to start</h1>
        <p>${message}</p>
      </div>
    `;
  }
});
