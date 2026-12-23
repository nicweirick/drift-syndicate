import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.driftsyndicate.game',
  appName: 'Drift Syndicate',
  webDir: 'dist',
  backgroundColor: '#141824',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    allowsLinkPreview: false,
    backgroundColor: '#141824',
  },
  android: {
    backgroundColor: '#141824',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#141824',
    },
  },
};

export default config;
