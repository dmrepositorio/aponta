import type { ParsedMail } from 'mailparser';

export function replyMessageId(commentId: string, origin: string) {
  return '<aponta.reply.' + commentId + '@' + new URL(origin).hostname + '>';
}

// O cliente pode devolver só References ou repetir o pai nos dois cabeçalhos.
// Estes identificadores localizam a conversa. A autorização continua no chamado.
export function replyCommentIds(
  mail: Pick<ParsedMail, 'inReplyTo' | 'references'>,
  origin: string,
) {
  const ids = new Set<string>();
  for (const header of [mail.inReplyTo, mail.references].flat()) {
    if (!header) continue;
    for (const token of header.split(/\s+/)) {
      const id =
        /^<aponta\.reply\.([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})@/i.exec(
          token,
        )?.[1];
      if (
        id &&
        token.toLowerCase() === replyMessageId(id.toLowerCase(), origin)
      ) {
        ids.add(id.toLowerCase());
        if (ids.size > 50) return { replyCommentIds: [] };
      }
    }
  }
  return ids.size ? { replyCommentIds: [...ids] } : {};
}
