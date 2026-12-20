import {
  activityInteractionTone,
  formatActivityDuration,
  isLlmActivity,
  isToolActivity,
  prettyActivityBody,
  runStatusLabelKey,
  runStatusTone,
  toolStatusTone,
} from '@/features/chat/runModel';

describe('run model helpers', () => {
  it('maps run statuses to tones and label keys', () => {
    expect(runStatusTone('COMPLETED')).toBe('green');
    expect(runStatusTone('FAILED')).toBe('red');
    expect(runStatusTone('RUNNING')).toBe('blue');
    expect(runStatusTone('CANCELLED')).toBe('amber');
    expect(runStatusLabelKey('COMPLETED')).toBe('chat.timelineState.completed');
    expect(runStatusLabelKey('UNKNOWN')).toBeUndefined();
  });

  it('distinguishes llm and tool activities', () => {
    expect(isLlmActivity({ activityType: 'llm_interaction' })).toBe(true);
    expect(isLlmActivity({ activityType: 'tool_call' })).toBe(false);
    expect(isToolActivity({ activityType: 'tool_call' })).toBe(true);
    expect(activityInteractionTone('CHAT_REPLY')).toBe('blue');
    expect(activityInteractionTone('COMPACTION')).toBe('amber');
    expect(activityInteractionTone('UNKNOWN')).toBe('default');
    expect(toolStatusTone('SUCCEEDED')).toBe('green');
    expect(toolStatusTone('FAILED')).toBe('red');
  });

  it('formats durations and pretty-prints activity bodies', () => {
    expect(formatActivityDuration(794)).toBe('794ms');
    expect(formatActivityDuration(null)).toBe('-');
    expect(formatActivityDuration('1200')).toBe('1200ms');

    expect(prettyActivityBody('{"a":1}')).toBe('{\n  "a": 1\n}');
    expect(prettyActivityBody('plain text')).toBe('plain text');
    expect(prettyActivityBody(null)).toBe('-');
  });
});
