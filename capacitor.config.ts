import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.driftsyndicate.game',
  appName: 'Drift Syndicate: Solar Riviera',
  webDir: 'dist',
  backgroundColor: '#89cce0',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
    backgroundColor: '#89cce0',
  },
  android: {
    backgroundColor: '#89cce0',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#2463a8',
    },
  },
};

export default config;
