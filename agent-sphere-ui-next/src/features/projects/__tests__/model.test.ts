import dayjs from 'dayjs';
import { PERMISSIONS } from '@/constants/permissions';
import { REQUIREMENT_STATUS } from '@/constants/project';
import {
  canViewProjectBaseline,
  collectCommentMentions,
  fileKeyToDownloadName,
  formatProjectPeriod,
  isRequirementOverdue,
  sanitizeRichText,
} from '@/features/projects/model';
import type {
  ProjectAssistantAvatarVO,
  ProjectMemberVO,
} from '@/services/agentSphere/project';

describe('project model helpers', () => {
  it('detects overdue open requirements by due date', () => {
    const yesterday = dayjs().subtract(1, 'day').format('YYYY-MM-DD');
    const today = dayjs().format('YYYY-MM-DD');
    const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');

    expect(
      isRequirementOverdue({
        dueDate: yesterday,
        status: REQUIREMENT_STATUS.IN_PROGRESS,
      }),
    ).toBe(true);
    expect(
      isRequirementOverdue({
        dueDate: yesterday,
        status: REQUIREMENT_STATUS.REVIEWING,
      }),
    ).toBe(true);
    expect(
      isRequirementOverdue({
        dueDate: yesterday,
        status: REQUIREMENT_STATUS.DONE,
      }),
    ).toBe(false);
    expect(
      isRequirementOverdue({
        dueDate: today,
        status: REQUIREMENT_STATUS.IN_PROGRESS,
      }),
    ).toBe(false);
    expect(
      isRequirementOverdue({
        dueDate: tomorrow,
        status: REQUIREMENT_STATUS.IN_PROGRESS,
      }),
    ).toBe(false);
    expect(
      isRequirementOverdue({
        status: REQUIREMENT_STATUS.IN_PROGRESS,
      }),
    ).toBe(false);
  });

  it('allows project baseline access for owners, managers, and admins', () => {
    expect(canViewProjectBaseline({ userId: 1, ownerUserId: 1 })).toBe(true);
    expect(canViewProjectBaseline({ userId: 2, memberRole: 'MANAGER' })).toBe(
      true,
    );
    expect(canViewProjectBaseline({ userId: 2, memberRole: 'MEMBER' })).toBe(
      false,
    );
    expect(
      canViewProjectBaseline({
        userId: 2,
        superAdmin: true,
      }),
    ).toBe(true);
    expect(
      canViewProjectBaseline({
        userId: 2,
        permissions: [PERMISSIONS.INSTANCE_TENANT],
      }),
    ).toBe(true);
  });

  it('formats project periods with a fallback', () => {
    expect(
      formatProjectPeriod(
        { startDate: '2026-01-01', endDate: '2026-02-01' },
        'No period',
      ),
    ).toBe('2026-01-01 ~ 2026-02-01');
    expect(formatProjectPeriod({ startDate: '2026-01-01' }, 'No period')).toBe(
      '2026-01-01',
    );
    expect(formatProjectPeriod({ endDate: '2026-02-01' }, 'No period')).toBe(
      '2026-02-01',
    );
    expect(formatProjectPeriod({}, 'No period')).toBe('No period');
    expect(
      formatProjectPeriod({ startDate: '', endDate: '' }, 'No period'),
    ).toBe('No period');
  });

  it('sanitizes rich text while keeping allowed markup', () => {
    expect(sanitizeRichText(undefined)).toBe('');
    expect(sanitizeRichText(null)).toBe('');
    expect(sanitizeRichText('')).toBe('');
    expect(sanitizeRichText('<p><strong>ok</strong></p>')).toBe(
      '<p><strong>ok</strong></p>',
    );
    expect(sanitizeRichText('<p onclick="bad()">text</p>')).toBe('<p>text</p>');
    expect(sanitizeRichText('<section><strong>keep</strong></section>')).toBe(
      '<strong>keep</strong>',
    );

    const strippedImage = sanitizeRichText(
      '<img src="x" onerror="alert(1)" alt="pic">',
    );
    expect(strippedImage).toContain('<img');
    expect(strippedImage).toContain('alt="pic"');
    expect(strippedImage).not.toContain('onerror');
    expect(strippedImage).not.toContain('src="x"');

    const strippedScript = sanitizeRichText(
      '<p>hi</p><script>alert(1)</script>',
    );
    expect(strippedScript).toContain('<p>hi</p>');
    expect(strippedScript).not.toContain('<script');
    expect(strippedScript).not.toMatch(/onerror/i);

    expect(
      sanitizeRichText('<img src="data:image/png;base64,AAAA" alt="inline">'),
    ).toBe('<img src="data:image/png;base64,AAAA" alt="inline">');
    expect(sanitizeRichText('<img src="/api/v1/files/abc" alt="file">')).toBe(
      '<img src="/api/v1/files/abc" alt="file">',
    );
  });

  it('collects and deduplicates comment mentions', () => {
    const members: ProjectMemberVO[] = [
      {
        id: 1,
        projectId: 10,
        userId: 7,
        displayName: 'Alice',
        memberRole: 'OWNER',
      },
      {
        id: 2,
        projectId: 10,
        userId: 8,
        displayName: 'Bob',
        memberRole: 'MEMBER',
      },
      {
        id: 3,
        projectId: 10,
        userId: 9,
        memberRole: 'MEMBER',
      },
    ];
    const avatars: ProjectAssistantAvatarVO[] = [
      { agentId: 21, name: 'Reviewer' },
      { agentId: 22, name: 'Planner' },
    ];

    expect(
      collectCommentMentions(
        'Hello @Alice and @Reviewer, also @Alice',
        members,
        avatars,
      ),
    ).toEqual([
      { mentionType: 'USER', targetUserId: 7 },
      { mentionType: 'AVATAR', targetAgentId: 21 },
    ]);
    expect(
      collectCommentMentions('Ping @#9 and @Planner', members, avatars),
    ).toEqual([
      { mentionType: 'USER', targetUserId: 9 },
      { mentionType: 'AVATAR', targetAgentId: 22 },
    ]);
    expect(
      collectCommentMentions(
        '@Alice',
        [...members, { ...members[0], id: 4 }],
        [],
      ),
    ).toEqual([{ mentionType: 'USER', targetUserId: 7 }]);
    expect(
      collectCommentMentions(
        'No mentions or Alice without at',
        members,
        avatars,
      ),
    ).toEqual([]);
    expect(
      collectCommentMentions(
        '@#9',
        [{ id: 5, projectId: 10, userId: 0, memberRole: 'MEMBER' }],
        [],
      ),
    ).toEqual([]);
  });

  it('derives download names from file keys', () => {
    expect(fileKeyToDownloadName('projects/10/files/report.pdf')).toBe(
      'report.pdf',
    );
    expect(fileKeyToDownloadName('simple.txt')).toBe('simple.txt');
    expect(fileKeyToDownloadName('')).toBe('download');
  });
});
