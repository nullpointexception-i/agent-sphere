import {
  arrangeMentionRows,
  buildMentionCandidates,
  detectMentionQuery,
  filterMentionCandidates,
  insertMention,
  mentionsFromText,
} from '../mention/mentionModel';

const CANDIDATES = buildMentionCandidates(
  [
    {
      participantType: 'USER',
      participantId: 1,
      displayName: 'Alice',
    },
    {
      participantType: 'USER',
      participantId: 2,
      displayName: 'Bob Lee',
    },
    {
      participantType: 'AGENT',
      participantId: 10,
      displayName: 'Research Bot',
      ownerUserId: 1,
    },
    {
      participantType: 'AGENT',
      participantId: 11,
      displayName: 'Bo',
      ownerUserId: 2,
    },
  ],
  1,
);

describe('mention model', () => {
  it('opens at the start of the text', () => {
    expect(detectMentionQuery('@', 1)).toEqual({ start: 0, end: 1, query: '' });
  });

  it('opens after whitespace and uses the caret', () => {
    expect(detectMentionQuery('hello @ali world', 10)).toEqual({
      start: 6,
      end: 10,
      query: 'ali',
    });
  });

  it('ignores an e-mail-like token', () => {
    expect(detectMentionQuery('mail@example.com', 6)).toBeNull();
  });

  it('closes once the query contains whitespace', () => {
    expect(detectMentionQuery('hi @al ice', 10)).toBeNull();
  });

  it('builds candidates, nests avatars under their owners and marks self', () => {
    expect(CANDIDATES.map((item) => item.key)).toEqual([
      'AGENT:11',
      'AGENT:10',
      'USER:1',
      'USER:2',
    ]);
    expect(CANDIDATES.find((item) => item.key === 'USER:1')?.isSelf).toBe(true);
    const rows = arrangeMentionRows(CANDIDATES, '');
    expect(rows.map((row) => `${row.depth}:${row.key}`)).toEqual([
      '0:USER:1',
      '1:AGENT:10',
      '0:USER:2',
      '1:AGENT:11',
    ]);
  });

  it('filters case-insensitively and keeps the owner row for a matching avatar', () => {
    expect(
      filterMentionCandidates(CANDIDATES, 'BOB').map((item) => item.key),
    ).toEqual(['USER:2']);
    const rows = arrangeMentionRows(CANDIDATES, 'research');
    expect(rows.map((row) => row.key)).toEqual(['USER:1', 'AGENT:10']);
    expect(rows[0].hasChildren).toBe(true);
  });

  it('inserts a mention and preserves the caret', () => {
    const range = detectMentionQuery('hi @bo', 6);
    if (!range) {
      throw new Error('mention query was not detected');
    }
    const inserted = insertMention('hi @bo', range, CANDIDATES[0]);
    expect(inserted).toEqual({ text: 'hi @Bo ', caret: 7 });
  });

  it('rebuilds de-duplicated mentions with names containing spaces or @', () => {
    const candidates = [
      ...CANDIDATES,
      {
        key: 'USER:9',
        type: 'USER' as const,
        id: 9,
        name: 'provider@subject',
      },
    ];
    expect(
      mentionsFromText('ask @Bob Lee and @provider@subject', candidates),
    ).toEqual([
      { type: 'USER', id: 2, name: 'Bob Lee' },
      { type: 'USER', id: 9, name: 'provider@subject' },
    ]);
    expect(mentionsFromText('@Research Bot @Research Bot', candidates)).toEqual(
      [{ type: 'AGENT', id: 10, name: 'Research Bot' }],
    );
    expect(mentionsFromText('mail@Research Bot', candidates)).toEqual([]);
  });
});
