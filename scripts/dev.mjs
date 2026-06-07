import { existsSync } from "node:fs";
import net from "node:net";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(process.cwd());
const electronPath = resolve(root, "node_modules/electron/cli.js");
const vitePort = 5173;
const env = {
  ...process.env,
  VITE_DEV_SERVER_URL: `http://127.0.0.1:${vitePort}`
};

const children = [];

function run(command, args, extraEnv = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: "inherit",
    env: {
      ...env,
      ...extraEnv
    }
  });

  children.push(child);
  return child;
}

function cleanup() {
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
}

function waitForFile(filePath, timeoutMs = 20000) {
  return new Promise((resolvePromise, rejectPromise) => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (existsSync(filePath)) {
        clearInterval(timer);
        resolvePromise();
        return;
      }

      if (Date.now() - startedAt > timeoutMs) {
        clearInterval(timer);
        rejectPromise(new Error(`Timed out waiting for ${filePath}`));
      }
    }, 250);
  });
}

function waitForPort(port, timeoutMs = 20000) {
  return new Promise((resolvePromise, rejectPromise) => {
    const startedAt = Date.now();

    const probe = () => {
      const socket = net.createConnection({ port, host: "127.0.0.1" });
      socket.once("connect", () => {
        socket.end();
        resolvePromise();
      });
      socket.once("error", () => {
        if (Date.now() - startedAt > timeoutMs) {
          rejectPromise(new Error(`Timed out waiting for port ${port}`));
          return;
        }
        setTimeout(probe, 250);
      });
    };

    probe();
  });
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
process.on("exit", cleanup);

run("npx", ["tsc", "-p", "tsconfig.json", "--watch", "--preserveWatchOutput"]);
run("npx", ["vite", "--host", "127.0.0.1", "--port", String(vitePort)]);

await waitForFile(resolve(root, "dist/main/main.js"));
await waitForPort(vitePort);

const electron = run("node", [electronPath, "."]);
electron.on("exit", (code) => {
  cleanup();
  process.exit(code ?? 0);
});
