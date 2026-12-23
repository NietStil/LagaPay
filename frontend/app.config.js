// Adds this computer's current Wi-Fi address to the config from app.json while `expo start` runs. In tunnel mode a
// phone can't tell where the backend is (the tunnel only carries Metro), so src/lib/api/client.ts uses this address.
// It is looked up again whenever the app is loaded, because a router can hand out another address at any time.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');

const ROUTE_EXE = '/mnt/c/Windows/System32/route.exe';

function lanIp() {
  // WSL only knows its own internal address; ask Windows which one its default route uses (lowest metric wins).
  if (fs.existsSync(ROUTE_EXE)) {
    try {
      const uitvoer = execFileSync(ROUTE_EXE, ['print', '-4', '0.0.0.0'], { encoding: 'utf8', timeout: 5000 });
      const routes = [...uitvoer.matchAll(/^\s*0\.0\.0\.0\s+0\.0\.0\.0\s+\S+\s+(\d+(?:\.\d+){3})\s+(\d+)/gm)];
      routes.sort((a, b) => Number(a[2]) - Number(b[2]));
      if (routes.length > 0) return routes[0][1];
    } catch {
      // Windows can't be asked: fall through.
    }
    return undefined;
  }
  return Object.values(os.networkInterfaces())
    .flat()
    .find((n) => n.family === 'IPv4' && !n.internal && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(n.address))?.address;
}

module.exports = ({ config }) => {
  // Not in builds: those talk to the real server.
  if (!process.argv.includes('start')) return config;
  return { ...config, extra: { ...config.extra, lanIp: lanIp() } };
};
