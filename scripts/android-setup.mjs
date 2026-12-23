// Run once after `cap add android`: landscape, permissions, LAN plugin, version, icon and splash.
import { readFileSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
const main = 'android/app/src/main';
const file = `${main}/AndroidManifest.xml`;
let xml = readFileSync(file, 'utf8');
if (!xml.includes('screenOrientation')) xml = xml.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"');
// Only what the game really uses: vibration, and Wi-Fi access for the LAN arena.
for (const p of ['INTERNET', 'ACCESS_WIFI_STATE', 'CHANGE_WIFI_MULTICAST_STATE', 'VIBRATE']) {
  if (!xml.includes(`permission.${p}"`)) xml = xml.replace('</manifest>', `    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
}
if (!xml.includes('sensorLandscape')) throw new Error('Could not set landscape: manifest layout changed');
writeFileSync(file, xml);

for (const f of ['MainActivity.java', 'LanPlugin.java', 'LanCore.java']) copyFileSync(`native/android/${f}`, `${main}/java/com/onelastchance/game/${f}`);

// versionCode must rise with every update uploaded to the store.
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const [a, b, c] = version.split('.').map(Number);
const gradle = 'android/app/build.gradle';
const g = readFileSync(gradle, 'utf8').replace(/versionCode \d+/, `versionCode ${a * 10000 + b * 100 + c}`).replace(/versionName "[^"]*"/, `versionName "${version}"`);
writeFileSync(gradle, g);

// Replace the default Capacitor icon and splash. Android scales the single large image as needed.
for (const dir of readdirSync(`${main}/res`)) {
  for (const f of readdirSync(`${main}/res/${dir}`)) {
    const art = f === 'splash.png' ? 'splash' : f === 'ic_launcher_foreground.png' ? 'foreground' : /^ic_launcher(_round)?\.png$/.test(f) ? 'icon' : null;
    if (art) copyFileSync(`native/android/art/${art}.png`, `${main}/res/${dir}/${f}`);
  }
}
const bg = `${main}/res/values/ic_launcher_background.xml`;
writeFileSync(bg, readFileSync(bg, 'utf8').replace(/#[0-9A-Fa-f]{6}/, '#1A1445'));
console.log('Android project configured');
