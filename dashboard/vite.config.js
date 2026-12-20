import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { familyCreditsPwa } from './server/family-credits-pwa.js';
import { localPhotos } from './server/google-photos.js';
import { localChoreCredits } from './server/chore-credits.js';
import { localTodoist } from './server/todoist.js';
import { googleCalendar } from './server/google-calendar.js';
import { bomObservations } from './server/bom.js';
import { chatgptUsage } from './server/chatgpt-usage.js';
import { accessAssetCredentials } from './server/asset-credentials.js';

// Support both the Android WebView and the iPad mini 3's iOS 12 WebKit.
// CSS targets chrome61 on purpose: the tablet's WebView rejects 4/8-digit hex colours (#0000,
// #ffffffbf) even though Chrome 106 should support them, and a newer target lets the minifier
// rewrite transparent/rgba() into that form. Verified on-device with CSS.supports().
export default defineConfig({
  plugins: [localChoreCredits(), tailwindcss(), familyCreditsPwa(), localPhotos(), bomObservations(), googleCalendar(), chatgptUsage(), localTodoist(), accessAssetCredentials()],
  build: {
    rolldownOptions: { input: { dashboard: 'index.html', familyCredits: 'family-credits/index.html' } },
    target: ['chrome106', 'safari12'],
    cssTarget: ['chrome61', 'safari12'],
  },
  server: { host: '127.0.0.1', fs: { deny: ['**/.private/**', '**/.env*', '**/*.{crt,pem}', '**/.git/**'] } },
  preview: { host: '127.0.0.1' },
});
