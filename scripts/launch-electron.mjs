import { spawn } from "node:child_process";

import electronPath from "electron";

const electronArguments = ["."];
if (/^\d+$/u.test(process.env.KCSL_REMOTE_DEBUGGING_PORT ?? "")) {
  electronArguments.push(
    `--remote-debugging-port=${process.env.KCSL_REMOTE_DEBUGGING_PORT}`,
  );
}

const child = spawn(electronPath, electronArguments, {
  env: {
    ...process.env,
    KCSL_DEV_SERVER: "1",
    NODE_ENV: "development",
  },
  stdio: "inherit",
});

function forwardSignal(signal) {
  if (!child.killed) {
    child.kill(signal);
  }
}

process.once("SIGINT", () => forwardSignal("SIGINT"));
process.once("SIGTERM", () => forwardSignal("SIGTERM"));
child.once("exit", (code) => {
  process.exitCode = code ?? 0;
});
