export interface InboundMail {
  deliveryKey: string;
  subject: string;
  replyCommentIds?: string[];
  textBody: string;
  fromAddress: string;
}

export type MailOutcome = 'created' | 'duplicate' | 'ignored';

export function confirmed(outcome: unknown): outcome is MailOutcome {
  return (
    outcome === 'created' || outcome === 'duplicate' || outcome === 'ignored'
  );
}
