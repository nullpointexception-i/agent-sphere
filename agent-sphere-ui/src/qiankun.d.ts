declare module 'qiankun' {
  export interface MicroApp {
    mountPromise: Promise<void>;
    unmount(): Promise<void>;
    getStatus(): string;
  }

  export interface MicroAppConfig {
    name: string;
    entry: string;
    container: HTMLElement | string;
    props?: Record<string, unknown>;
  }

  export function loadMicroApp(
    app: MicroAppConfig,
    configuration?: Record<string, unknown>,
    lifeCycles?: Record<string, unknown>,
  ): MicroApp;
}
