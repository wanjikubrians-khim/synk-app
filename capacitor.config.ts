import type { CapacitorConfig } from '@capacitor/cli';

const appUrl = process.env.CAPACITOR_SERVER_URL || 'https://dodiva.vercel.app';

const config: CapacitorConfig = {
  appId: 'app.synk.tracker',
  appName: 'Synk',
  webDir: 'mobile-web',
  server: {
    url: appUrl,
    cleartext: appUrl.startsWith('http://'),
    allowNavigation: ['dodiva.vercel.app', '*.supabase.co'],
  },
  android: {
    backgroundColor: '#F4F6F8',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
