import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const port = process.env.PORT ?? "3000";

function getLanIp() {
  const fromEnv = process.env.ALLOWED_DEV_ORIGIN?.split(",")[0]?.trim();
  if (fromEnv) return fromEnv;

  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.family === "IPv4" && !net.internal) return net.address;
    }
  }
  return null;
}

const lanIp = getLanIp();
const httpsLocal = `https://localhost:${port}`;
const httpsLan = lanIp ? `https://${lanIp}:${port}` : null;

console.log("");
console.log("============================================================");
console.log("  Mobile / LAN dev server (HTTPS only)");
console.log("============================================================");
console.log(`  Computer:  ${httpsLocal}`);
if (httpsLan) console.log(`  Phone:     ${httpsLan}`);
console.log("");
console.log("  IMPORTANT: use https://  (NOT http://)");
console.log("  http:// will show ERR_EMPTY_RESPONSE");
console.log("============================================================");
console.log("");

const certDir = path.resolve("certificates");
const keyFile = path.join(certDir, "localhost-key.pem");
const certFile = path.join(certDir, "localhost.pem");

const nextArgs = ["next", "dev", "-H", "0.0.0.0", "--experimental-https"];

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
  nextArgs.push("--experimental-https-key", keyFile, "--experimental-https-cert", certFile);
}

const child = spawn("npx", nextArgs, {
  stdio: "inherit",
  shell: true,
  env: process.env,
});

child.on("exit", (code) => process.exit(code ?? 0));
