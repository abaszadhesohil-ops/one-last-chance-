// Run once after `cap add android`: lock landscape and allow vibration.
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'android/app/src/main/AndroidManifest.xml';
let xml = readFileSync(file, 'utf8');
if (!xml.includes('screenOrientation')) xml = xml.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"');
if (!xml.includes('permission.VIBRATE')) xml = xml.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>');
if (!xml.includes('sensorLandscape')) throw new Error('Could not set landscape: manifest layout changed');
writeFileSync(file, xml);
console.log('Android manifest configured');
