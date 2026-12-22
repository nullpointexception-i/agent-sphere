import {
  agentActionForStatus,
  agentPositionLabel,
  avatarToneOf,
  buildAttachmentContent,
  buildAutoGroupTitle,
  canChatWithAgent,
  contactDisplayName,
  conversationPreview,
  conversationTitle,
  filterConversationsByKeyword,
  findGroupRouterSession,
  flattenMessagePages,
  formatActivityTime,
  formatFileSize,
  formatListTime,
  formatMessageTime,
  type ImConversationPage,
  type ImMessage,
  type InfiniteMessagesData,
  initialsOf,
  isOwnMessage,
  maxSeqOfMessagePages,
  mergeConversationPages,
  mergeIncomingIntoNewestPage,
  mergeMessages,
  messageAttachment,
  messageText,
  normalizeConversationId,
  recallMessageInData,
  workItemStatusLabelKey,
  workItemStatusTone,
} from '@/features/collab/model';

describe('collab model', () => {
  it('generates group titles from up to ten selected member names', () => {
    const contacts = Array.from({ length: 12 }, (_, index) => ({
      displayName: `Member${index + 1}`,
    }));
    expect(buildAutoGroupTitle(contacts.slice(0, 3))).toBe(
      'Member1、Member2、Member3',
    );
    expect(buildAutoGroupTitle(contacts)).toBe(
      'Member1、Member2、Member3、Member4、Member5、Member6、Member7、Member8、Member9、Member10…',
    );
    expect(buildAutoGroupTitle([])).toBe('');
  });

  it('prefers displayName, then englishName, then username for group titles', () => {
    expect(
      buildAutoGroupTitle([
        { displayName: 'Ming Zhang', englishName: 'Ming', username: 'ming' },
        { englishName: 'Alice', username: 'alice' },
        { username: 'bob' },
      ]),
    ).toBe('Ming Zhang、Alice、bob');
  });

  it('normalizes conversation ids from route params', () => {
    expect(normalizeConversationId('42')).toBe(42);
    expect(normalizeConversationId(7)).toBe(7);
    expect(normalizeConversationId('abc')).toBeUndefined();
    expect(normalizeConversationId('0')).toBeUndefined();
    expect(normalizeConversationId(undefined)).toBeUndefined();
  });

  it('resolves conversation titles with fallback priority', () => {
    expect(
      conversationTitle({
        id: 1,
        remark: 'Alias',
        displayName: 'Display',
        title: 'Title',
      }),
    ).toBe('Alias');
    expect(
      conversationTitle({ id: 1, displayName: 'Display', title: 'Title' }),
    ).toBe('Display');
    expect(conversationTitle({ id: 1, title: 'Title' })).toBe('Title');
    expect(conversationTitle({ id: 1 })).toBe('');
  });

  it('merges cursor pages while keeping pinned rows first and deduplicating', () => {
    const pages: ImConversationPage[] = [
      {
        pinned: [{ id: 10, title: 'Pinned', unread: 1 }],
        rows: [{ id: 2, title: 'Second' }],
        hasMore: true,
        nextCursor: 'next',
      },
      {
        pinned: [{ id: 10, title: 'Pinned', unread: 0 }],
        rows: [{ id: 3, title: 'Third' }],
      },
    ];
    const merged = mergeConversationPages(pages);
    expect(merged.map((item) => item.id)).toEqual([10, 2, 3]);
    expect(merged[0].unread).toBe(0);
  });

  it('extracts text and attachments from message content', () => {
    expect(messageText({ content: 'plain' })).toBe('plain');
    expect(messageText({ content: { text: 'hello' } })).toBe('hello');
    expect(messageText({ content: { fileName: 'report.pdf' } })).toBe(
      'report.pdf',
    );
    expect(messageText({ content: {} })).toBe('');
    expect(
      messageAttachment({
        content: {
          fileName: 'report.pdf',
          fileKey: 'key-1',
          url: '/api/v1/im/conversations/1/attachments/key-1',
          contentType: 'application/pdf',
          sizeBytes: 12,
        },
      }),
    ).toEqual({
      fileName: 'report.pdf',
      fileKey: 'key-1',
      url: '/api/v1/im/conversations/1/attachments/key-1',
      contentType: 'application/pdf',
      sizeBytes: 12,
    });
    expect(messageAttachment({ content: { text: 'hello' } })).toBeNull();
  });

  it('determines ownership for user messages', () => {
    expect(isOwnMessage({ senderType: 'USER', senderId: 5 }, 5)).toBe(true);
    expect(isOwnMessage({ senderType: 'USER', senderId: 6 }, 5)).toBe(false);
    expect(isOwnMessage({ senderType: 'AGENT', ownAgent: true }, 5)).toBe(
      false,
    );
    expect(isOwnMessage({ senderType: 'AGENT', ownAgent: false }, 5)).toBe(
      false,
    );
    expect(isOwnMessage({ senderType: 'SYSTEM' }, 5)).toBe(false);
  });

  it('flattens message pages in ascending seq order and deduplicates', () => {
    const pages = [
      {
        rows: [
          { id: 3, seq: 30 },
          { id: 4, seq: 40 },
        ],
        hasMore: true,
        nextBeforeSeq: 30,
      },
      {
        rows: [
          { id: 1, seq: 10 },
          { id: 2, seq: 20 },
        ],
        hasMore: false,
      },
    ];
    expect(flattenMessagePages(pages).map((item) => item.seq)).toEqual([
      10, 20, 30, 40,
    ]);

    const duplicate = mergeMessages(
      [{ id: 1, seq: 10, content: { text: 'old' } }],
      [
        { id: 1, seq: 10, content: { text: 'new' } },
        { id: 2, seq: 20 },
      ],
    );
    expect(duplicate).toHaveLength(2);
    expect(duplicate[0].content).toEqual({ text: 'new' });
  });

  it('appends catch-up messages to the newest page without losing history', () => {
    const data: InfiniteMessagesData = {
      pages: [
        { rows: [{ id: 2, seq: 20 }], hasMore: true, nextBeforeSeq: 20 },
        { rows: [{ id: 1, seq: 10 }], hasMore: false },
      ],
      pageParams: [undefined, 20],
    };
    expect(maxSeqOfMessagePages(data.pages)).toBe(20);
    const next = mergeIncomingIntoNewestPage(data, [
      { id: 3, seq: 30 },
      { id: 2, seq: 20 },
    ]);
    expect(next.pages[0].rows?.map((item) => item.seq)).toEqual([20, 30]);
    expect(next.pages[1].rows?.map((item) => item.seq)).toEqual([10]);
    expect(next.pages[0].nextBeforeSeq).toBe(20);
  });

  it('marks recalled messages locally', () => {
    const data: InfiniteMessagesData = {
      pages: [
        { rows: [{ id: 1, seq: 10, status: 'SENT', content: { text: 'hi' } }] },
      ],
      pageParams: [undefined],
    };
    const next = recallMessageInData(data, 1);
    const message = next.pages[0].rows?.[0] as ImMessage;
    expect(message.status).toBe('RECALLED');
    expect(message.content).toEqual({ text: '' });
    expect(recallMessageInData(next, 99)).toBe(next);
  });

  it('builds conversation previews', () => {
    expect(
      conversationPreview(
        {
          id: 1,
          purpose: 'Purpose',
          lastMessage: { id: 1, status: 'RECALLED', content: {} },
        },
        'Recalled',
      ),
    ).toBe('Recalled');
    expect(
      conversationPreview({
        id: 1,
        purpose: 'Purpose',
        lastMessage: { content: { text: 'Hi' } },
      }),
    ).toBe('Hi');
    expect(conversationPreview({ id: 1, purpose: 'Purpose' })).toBe('Purpose');
  });

  it('maps agent status to actions and chat availability', () => {
    expect(agentActionForStatus('ACTIVE')).toBe('pause');
    expect(agentActionForStatus('PAUSED')).toBe('resume');
    expect(agentActionForStatus('ARCHIVED')).toBeUndefined();
    expect(canChatWithAgent('ACTIVE')).toBe(true);
    expect(canChatWithAgent('PAUSED')).toBe(false);
  });

  it('builds attachment message content', () => {
    const content = buildAttachmentContent({
      fileName: 'note.txt',
      fileKey: 'key-1',
      contentType: 'text/plain',
      sizeBytes: 5,
      url: '/api/v1/im/conversations/1/attachments/key-1',
    });
    expect(content).toEqual({
      fileName: 'note.txt',
      fileKey: 'key-1',
      contentType: 'text/plain',
      sizeBytes: 5,
      url: '/api/v1/im/conversations/1/attachments/key-1',
    });
  });

  it('derives avatar initials and stable tones', () => {
    expect(initialsOf('alice')).toBe('A');
    expect(initialsOf('  ')).toBe('?');
    expect(initialsOf(undefined)).toBe('?');
    const tone = avatarToneOf('alice');
    expect(tone).toBeGreaterThanOrEqual(0);
    expect(tone).toBeLessThan(6);
    expect(avatarToneOf('alice')).toBe(tone);
  });

  it('resolves agent position and contact display names', () => {
    const agent = {
      id: 1,
      positionCode: 'PM',
      positionNameCn: 'Role CN',
      positionNameEn: 'Product Manager',
    };
    expect(agentPositionLabel(agent, false)).toBe('Role CN');
    expect(agentPositionLabel(agent, true)).toBe('Product Manager');
    expect(agentPositionLabel({ id: 2, positionCode: 'DEV' }, true)).toBe(
      'DEV',
    );
    expect(agentPositionLabel(null)).toBe('');

    expect(
      contactDisplayName({
        id: 1,
        displayName: 'Display',
        englishName: 'English',
        username: 'user',
      }),
    ).toBe('Display');
    expect(contactDisplayName({ id: 1, englishName: 'English' })).toBe(
      'English',
    );
    expect(contactDisplayName({ id: 1, username: 'user' })).toBe('user');
  });

  it('filters loaded conversations by keyword', () => {
    const conversations = [
      {
        id: 1,
        title: 'Design sync',
        lastMessage: { content: { text: 'Hello team' } },
      },
      {
        id: 2,
        title: 'Release',
        purpose: 'Planning',
      },
    ];
    expect(
      filterConversationsByKeyword(conversations, 'hello').map(
        (item) => item.id,
      ),
    ).toEqual([1]);
    expect(
      filterConversationsByKeyword(conversations, 'PLANNING').map(
        (item) => item.id,
      ),
    ).toEqual([2]);
    expect(filterConversationsByKeyword(conversations, '  ')).toHaveLength(2);
  });

  it('formats list, message and file metadata values', () => {
    const now = new Date('2026-12-20T12:00:00');
    expect(formatListTime('2026-12-20T10:30:00', 'Y', now)).toBe('10:30');
    expect(formatListTime('2026-12-19T09:00:00', 'Y', now)).toBe('Y');
    expect(formatListTime('2026-11-05T08:00:00', 'Y', now)).toBe('11/5');
    expect(formatListTime('2025-01-02T08:00:00', 'Y', now)).toBe('2025/1/2');
    expect(formatListTime('not-a-date', 'Y', now)).toBe('');
    expect(formatListTime(undefined, 'Y', now)).toBe('');
    expect(formatMessageTime('2026-12-20T10:30:00')).toBe('10:30');
    expect(formatMessageTime('not-a-date')).toBe('');
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1024)).toBe('1 KB');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(1048576)).toBe('1 MB');
    expect(formatFileSize(undefined)).toBe('');
  });

  it('finds the group router session and maps work item metadata', () => {
    expect(
      findGroupRouterSession([
        { id: 1, sessionType: 'CONSOLE' },
        { id: 2, sessionType: 'GROUP_ROUTER' },
      ]),
    ).toEqual({ id: 2, sessionType: 'GROUP_ROUTER' });
    expect(findGroupRouterSession(null)).toBeUndefined();
    expect(
      findGroupRouterSession([{ id: 1, sessionType: 'ROUTER' }]),
    ).toBeUndefined();

    expect(workItemStatusLabelKey('failed')).toBe(
      'collab.activity.status.FAILED',
    );
    expect(workItemStatusLabelKey('other')).toBe(
      'collab.activity.status.unknown',
    );
    expect(workItemStatusTone('RUNNING')).toBe('teal');
    expect(workItemStatusTone('FAILED')).toBe('red');
    expect(workItemStatusTone(undefined)).toBe('default');
    expect(formatActivityTime('not-a-date')).toBe('not-a-date');
    expect(formatActivityTime(null)).toBe('-');
  });
});
