const config = {
  appId: 'id.web.natero.companion',
  appName: 'Natero Companion',
  webDir: '../../desktop/remote-web',
  server: {
    androidScheme: 'https',
    allowNavigation: ['*.ts.net'],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
