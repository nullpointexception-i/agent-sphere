import { createStyles } from 'antd-style';

export const useStyles = createStyles(({ css, token }) => ({
  layout: css`
    display: flex;
    flex: 1;
    min-height: 0;
    min-width: 0;
    overflow: hidden;
    border-radius: ${token.borderRadius}px;
    background: ${token.colorBgContainer};
    box-shadow: ${token.boxShadowTertiary};
  `,

  /** Training host provides its own chrome: drop the console card look and fill the column. */
  trainingLayout: css`
    height: 100%;
    border-radius: 0;
    box-shadow: none;
  `,

  trainingRoot: css`
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: ${token.colorBgContainer};
  `,

  embeddedRoot: css`
    height: 100%;
    flex: 1 1 0;
    min-height: 0;
  `,

  /** Standalone minimal chat surface (layout: false route). */
  minimalRoot: css`
    width: 100%;
    height: 100vh;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: ${token.colorBgContainer};
  `,

  minimalLayout: css`
    height: 100%;
    flex-direction: column;
    border-radius: 0;
    box-shadow: none;
  `,

  minimalTopbar: css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 16px;
    flex-shrink: 0;
    background: ${token.colorBgContainer};
  `,

  minimalBrand: css`
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    font-weight: 600;
    color: ${token.colorText};
  `,

  landingArea: css`
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  `,

  landingSwitch: css`
    position: absolute;
    top: ${token.paddingSM}px;
    right: ${token.paddingSM}px;
    z-index: 2;
  `,

  sidebarWrapper: css`
    display: flex;
    position: relative;
  `,

  sidebar: css`
    width: 300px;
    background: ${token.colorBgContainer};
    border-right: 1px solid ${token.colorBorderSecondary};
    display: flex;
    flex-direction: column;
    overflow: hidden;
    transition: width 0.2s ease;
    flex-shrink: 0;
  `,

  sidebarCollapsed: css`
    width: 0;
    border-right: none;
  `,

  sidebarToggle: css`
    position: absolute;
    right: -14px;
    top: 50%;
    transform: translateY(-50%);
    z-index: 10;
    width: 14px;
    height: 48px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: ${token.colorTextTertiary};
    background: ${token.colorBgElevated};
    border: 1px solid ${token.colorBorderSecondary};
    border-left: none;
    border-radius: 0 ${token.borderRadius}px ${token.borderRadius}px 0;
    transition: color 0.2s;

    &:hover {
      color: ${token.colorPrimary};
    }
  `,

  sidebarScroll: css`
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;

    &::-webkit-scrollbar {
      width: 4px;
    }
    &::-webkit-scrollbar-track {
      background: transparent;
    }
    &::-webkit-scrollbar-thumb {
      background: ${token.colorBorderSecondary};
      border-radius: 2px;
    }
    &::-webkit-scrollbar-thumb:hover {
      background: ${token.colorTextTertiary};
    }
  `,

  main: css`
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
    min-height: 0;
    background: ${token.colorBgContainer};
  `,

  chatStage: css`
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  `,

  messages: css`
    flex: 1;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    /* Disable browser scroll anchoring: inserting long messages/images auto-adjusts scrollTop
       and would misjudge the user as leaving the bottom */
    overflow-anchor: none;
    padding: ${token.paddingMD}px;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 0;

    > * {
      width: 100%;
      min-width: 0;
      flex-shrink: 0;
    }
  `,

  usageBarScroll: css`
    scrollbar-width: none;
    -ms-overflow-style: none;

    &::-webkit-scrollbar {
      display: none;
    }
  `,

  backgroundDock: css`
    position: absolute;
    left: 16px;
    z-index: 20;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    max-width: min(460px, calc(100% - 32px));
  `,
  backgroundDockPill: css`
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    padding: 7px 10px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: #2b2b2d;
    color: #f5f5f5;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
    cursor: pointer;
    font-size: 13px;
    line-height: 1.35;
    font-family: inherit;
    &:hover {
      background: #343437;
      border-color: rgba(255, 255, 255, 0.18);
    }
  `,
  backgroundDockSummary: css`
    min-width: 0;
    max-width: 300px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  backgroundDockPanel: css`
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    min-width: 0;
    max-height: 240px;
    overflow-y: auto;
  `,
  backgroundDockRow: css`
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid rgba(255, 255, 255, 0.08);
    background: #2b2b2d;
    color: #f5f5f5;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
    font-size: 13px;
    line-height: 1.35;
    .as-job-dock-icon {
      flex: 0 0 auto;
      color: inherit;
      font-size: 14px;
    }
  `,
  backgroundDockRowSummary: css`
    flex: 1;
    min-width: 0;
    max-width: 340px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,
  backgroundDockStop: css`
    flex: 0 0 auto;
    height: 24px;
    padding: 0 8px;
    border: none;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.12);
    color: #f5f5f5;
    font-size: 12px;
    font-family: inherit;
    white-space: nowrap;
    cursor: pointer;
    &:hover {
      background: rgba(255, 255, 255, 0.2);
    }
    &:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `,
  footer: css`
    padding: ${token.paddingMD}px;
    border-top: 1px solid ${token.colorBorderSecondary};
    display: flex;
    justify-content: center;
  `,

  footerCenter: css`
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: ${token.paddingLG}px;
    gap: 32px;
    margin-top: -10%;
  `,

  welcomeTitle: css`
    font-size: 32px;
    font-weight: 600;
    color: ${token.colorText};
    text-align: center;
  `,

  header: css`
    padding: ${token.paddingSM}px ${token.paddingMD}px;
    border-bottom: 1px solid ${token.colorBorderSecondary};
    display: flex;
    align-items: center;
    gap: ${token.paddingXS}px;
  `,

  statusDot: css`
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${token.colorSuccess};
    display: inline-block;
  `,

  // Assistant row RUNNING state: a bouncing dot (not rendered, simply gone, once done)
  runningDot: css`
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: ${token.colorPrimary};
    display: inline-block;
    flex-shrink: 0;
    animation: asDotWobble 0.7s ease-in-out infinite;

    @keyframes asDotWobble {
      0%,
      100% {
        transform: translateX(-3px);
      }
      50% {
        transform: translateX(3px);
      }
    }
  `,

  // Show the copy button on message card hover: hidden by default, revealed on hover
  copyHover: css`
    .copy-btn {
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease;
    }

    &:hover .copy-btn {
      opacity: 1;
      pointer-events: auto;
    }
  `,

  sidebarAction: css`
    padding: ${token.paddingSM}px;
    border-bottom: 1px solid ${token.colorBorderSecondary};
  `,

  sidebarNewChat: css`
    padding: ${token.paddingSM}px ${token.paddingSM}px;
    border-bottom: 1px solid ${token.colorBorderSecondary};
    font-size: ${token.fontSize}px;
  `,

  sidebarNewChatItem: css`
    color: ${token.colorTextSecondary};
    cursor: pointer;
    transition: color 0.2s;

    &:hover {
      color: ${token.colorPrimary};
    }
  `,

  memorySection: css`
    margin-bottom: ${token.marginMD}px;
  `,

  memoryTextarea: css`
    margin-top: ${token.marginXS}px;
  `,

  memoryButton: css`
    margin-top: ${token.marginSM}px;
  `,

  runItem: css`
    padding: ${token.paddingXS}px 0;
    border-bottom: 1px solid ${token.colorBorderSecondary};
    font-size: ${token.fontSizeSM}px;
  `,

  runTitle: css`
    color: ${token.colorTextSecondary};
    margin-left: ${token.marginSM}px;
  `,

  runPreview: css`
    color: ${token.colorTextTertiary};
    margin-top: ${token.marginXXS}px;
  `,

  runReply: css`
    color: ${token.colorTextSecondary};
    margin-top: ${token.marginXXS}px;
    padding-left: ${token.marginSM}px;
    border-left: 2px solid ${token.colorBorder};
  `,

  emptyText: css`
    color: ${token.colorTextQuaternary};
  `,

  scrollContainer: css`
    max-height: 300px;
    overflow-y: auto;
  `,

  loadMore: css`
    text-align: center;
    margin-bottom: ${token.marginSM}px;
    width: 100%;
    max-width: 940px;
  `,

  sidebarLoadMore: css`
    text-align: center;
    padding: ${token.paddingXS}px ${token.paddingSM}px ${token.paddingSM}px;
  `,

  emptyState: css`
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 24px;
    color: ${token.colorTextQuaternary};
  `,

  emptyIcon: css`
    font-size: 64px;
    color: ${token.colorTextTertiary};
  `,

  markdown: css`
    hr {
      border: none;
      border-top: 1px solid ${token.colorBorderSecondary};
      margin: ${token.marginSM}px 0;
    }
    table {
      border-collapse: collapse;
      width: 100%;
      margin: ${token.marginSM}px 0;
    }
    th, td {
      border: 1px solid ${token.colorBorderSecondary};
      padding: ${token.paddingXS}px ${token.paddingSM}px;
      text-align: left;
    }
    th {
      background: ${token.colorBgLayout};
      font-weight: ${token.fontWeightStrong};
    }
    pre {
      margin: ${token.marginSM}px 0;
      white-space: pre !important;
      overflow-x: auto !important;
      overflow-y: hidden !important;
      overflow-wrap: normal !important;
      word-break: normal !important;
    }
    p > code, li > code {
      background: ${token.colorBgLayout};
      padding: 2px 6px;
      border-radius: ${token.borderRadius}px;
      font-size: 0.9em;
    }
  `,

  landing: css`
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 64px 24px;
    gap: 32px;
  `,

  landingTitle: css`
    font-size: 28px;
    font-weight: 600;
    color: ${token.colorText};
    text-align: center;
    line-height: 1.4;
  `,
  landingRow: css`
    display: flex;
    gap: 12px;
    align-items: center;
    width: 100%;
    max-width: 720px;
  `,

  instanceCardsRow: css`
    display: flex;
    gap: 12px;
    justify-content: center;
    align-items: stretch;
    width: 100%;
    max-width: 720px;
    flex-wrap: wrap;
  `,

  instanceCard: css`
    flex: 1;
    min-width: 180px;
    max-width: 220px;
    border: 1px solid ${token.colorBorderSecondary};
    border-radius: ${token.borderRadiusLG}px;
    padding: ${token.paddingMD}px;
    cursor: pointer;
    transition: all 0.2s;
    display: flex;
    flex-direction: column;
    gap: 6px;
    background: ${token.colorBgElevated};

    &:hover {
      border-color: ${token.colorPrimary};
      box-shadow: ${token.boxShadowSecondary};
    }

    &-active, &:active {
      border-color: ${token.colorPrimary};
      background: ${token.colorPrimaryBg};
    }
  `,

  instanceCardName: css`
    font-size: 15px;
    font-weight: 600;
    color: ${token.colorText};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  `,

  instanceCardDesc: css`
    font-size: 13px;
    color: ${token.colorTextTertiary};
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    line-height: 1.5;
  `,

  moreLink: css`
    color: ${token.colorPrimary};
    cursor: pointer;
    font-size: 14px;
    display: inline-flex;
    align-items: center;
    white-space: nowrap;
    align-self: center;

    &:hover {
      color: ${token.colorPrimaryHover};
    }
  `,

  emptyInstanceState: css`
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
    padding: 48px 24px;
  `,

  emptyInstanceIcon: css`
    font-size: 48px;
    color: ${token.colorTextTertiary};
  `,

  emptyInstanceTitle: css`
    font-size: 18px;
    font-weight: 500;
    color: ${token.colorTextSecondary};
    text-align: center;
  `,

  emptyInstanceDesc: css`
    font-size: 14px;
    color: ${token.colorTextTertiary};
    text-align: center;
    line-height: 1.6;
  `,

  emptyTitle: css`
    font-size: ${token.fontSizeLG}px;
    font-weight: 500;
    color: ${token.colorTextSecondary};
    text-align: center;
  `,

  emptyDesc: css`
    font-size: ${token.fontSize}px;
    color: ${token.colorTextTertiary};
    text-align: center;
    max-width: 320px;
    line-height: 1.6;
  `,

  convItem: css`
    display: flex;
    align-items: center;
    width: 100%;
    min-width: 0;
    gap: 8px;

    .conv-label {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 2px;
      overflow: hidden;
    }

    .conv-title {
      width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      line-height: 20px;
    }

    .conv-meta {
      display: flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      overflow: hidden;
      white-space: nowrap;
    }

    .conv-meta-tag {
      margin: 0;
      padding: 0 4px;
      font-size: 10px;
      line-height: 16px;
      border-radius: 4px;
      flex-shrink: 0;
    }

    .conv-actions {
      display: none;
      flex-shrink: 0;
      margin-left: auto;
      gap: 2px;
    }

    .conv-actions .delete-icon {
      color: ${token.colorError};
    }

    &:hover .conv-actions {
      display: inline-flex;
    }
  `,
}));
