import { app } from 'electron';
import { AppController } from './app';
import { paths } from './config/paths';
import { initializeLogger, logger } from './logging/logger';
import { installAppProtocol, registerAppScheme } from './protocol/appProtocol';
import { registerLocalFileScheme } from './protocol/localFileProtocol';

registerAppScheme();
registerLocalFileScheme();
// Hide-to-tray / minimized browser tabs must keep running agent scripts and timers.
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

const gotLock = app.requestSingleInstanceLock();
let controller: AppController | undefined;

if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => controller?.show());

  app.whenReady()
    .then(async () => {
      app.setAppUserModelId('top.buukle.agentsphere');
      initializeLogger();
      installAppProtocol(paths.rendererDir());
      controller = new AppController();
      await controller.start();
    })
    .catch((error: unknown) => {
      logger.error(`startup failed: ${String(error)}`);
      app.quit();
    });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => controller?.show());

  app.on('before-quit', () => {
    controller?.prepareQuit();
    controller?.dispose();
  });
}
