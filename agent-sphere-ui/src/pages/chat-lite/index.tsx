import { SessionChat } from '@/pages/chat/SessionChat';

/** Standalone minimal chat surface: only the new-session landing and the active conversation. */
export default function ChatLitePage() {
  return <SessionChat surface="minimal" />;
}
