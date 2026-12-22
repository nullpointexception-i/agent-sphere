import { defineConfig } from '@umijs/max';
import proxy from './proxy';
import routes from './routes';

const isDesktopBuild = process.env.UMI_ENV === 'desktop';

export default defineConfig({
  hash: true,
  esbuildMinifyIIFE: true,
  routes,
  proxy: isDesktopBuild ? {} : proxy.dev,
  title: 'AgentSphere',
  favicons: ['/favicon.ico', '/logo.svg'],
  mock: {},
  history: {
    type: 'browser',
  },
  locale: {
    default: 'zh-CN',
    antd: true,
    baseNavigator: false,
  },
  antd: {
    configProvider: {
      variant: 'outlined',
      theme: {
        token: {
          colorPrimary: '#5566f5',
          colorInfo: '#5566f5',
          colorSuccess: '#12a36d',
          colorWarning: '#c07a12',
          colorError: '#dd4a54',
          colorText: '#182033',
          colorTextSecondary: '#6b778c',
          colorBorder: '#e3e8f2',
          colorBorderSecondary: '#edf0f6',
          colorBgContainer: '#ffffff',
          colorBgElevated: '#ffffff',
          controlHeight: 36,
          borderRadius: 8,
          borderRadiusLG: 12,
          fontSize: 12,
          fontFamily:
            '-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif',
          boxShadowSecondary: '0 18px 48px rgba(28, 45, 92, 0.14)',
          boxShadowTertiary: '0 4px 18px rgba(28, 45, 92, 0.04)',
        },
        components: {
          Button: {
            controlHeight: 34,
            controlHeightSM: 29,
            borderRadius: 9,
            borderRadiusSM: 8,
            fontWeight: 600,
            paddingInline: 12,
            paddingInlineSM: 9,
            defaultBorderColor: '#e3e8f2',
            defaultColor: '#344054',
            defaultHoverBorderColor: '#cdd7ea',
            defaultHoverColor: '#1b2238',
            primaryShadow: '0 6px 16px rgba(91, 106, 245, 0.22)',
            dangerShadow: 'none',
            contentFontSizeSM: 11,
          },
          Input: {
            controlHeight: 36,
            controlHeightSM: 30,
            borderRadius: 9,
            borderRadiusSM: 8,
            paddingInline: 11,
            activeBorderColor: '#aebcf7',
            hoverBorderColor: '#cdd7ea',
            activeShadow: '0 0 0 3px rgba(85, 102, 245, 0.08)',
          },
          Select: {
            controlHeight: 36,
            controlHeightSM: 28,
            borderRadius: 9,
            borderRadiusSM: 8,
            optionSelectedBg: '#f2f5ff',
            optionActiveBg: '#f6f8fc',
            selectorBg: '#ffffff',
          },
          Table: {
            headerBg: 'transparent',
            headerColor: '#98a2b3',
            headerSplitColor: 'transparent',
            borderColor: '#f4f6fa',
            rowHoverBg: '#fafbfe',
            cellPaddingBlock: 10,
            cellPaddingInline: 10,
            headerBorderRadius: 0,
            fontSize: 12,
          },
          Modal: {
            borderRadiusLG: 18,
            titleFontSize: 16,
            contentBg: '#ffffff',
            headerBg: 'transparent',
            paddingContentHorizontalLG: 20,
          },
          Dropdown: {
            borderRadiusLG: 14,
            controlItemBgHover: '#f4f6fb',
            controlItemBgActive: '#f1f4ff',
            controlItemBgActiveHover: '#eef1ff',
            paddingBlock: 7,
          },
          Pagination: {
            itemActiveBg: '#ffffff',
            borderRadius: 99,
          },
        },
      },
    },
  },
});
