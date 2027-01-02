import type { ConfigService } from '@nestjs/config';

function uid(value: string | undefined) {
  if (!value || !/^[1-9]\d{0,9}$/.test(value)) return;
  const number = Number(value);
  return number <= 4294967295 ? number : undefined;
}

export function imapMailbox(config: ConfigService) {
  if (config.get<string>('IMAP_ENABLED') !== 'true') return;

  const shared = config.get<string>('IMAP_USE_SMTP_CREDENTIALS') === 'true';
  // No modo compartilhado, a senha de envio nunca segue para um IMAP_HOST diferente.
  const prefix = shared ? 'SMTP' : 'IMAP';
  const host = config.get<string>(prefix + '_HOST')?.trim();
  const user = config.get<string>(prefix + '_USER')?.trim();
  const pass = config.get<string>(prefix + '_PASS');
  if (!host || !user || !pass?.trim()) return;

  const firstUid = shared
    ? uid(config.get<string>('IMAP_START_UID'))
    : undefined;
  const validity = shared
    ? uid(config.get<string>('IMAP_UIDVALIDITY'))
    : undefined;
  if (shared && (!firstUid || !validity)) return;

  return {
    host,
    user,
    pass,
    firstUid,
    validity,
    secure: shared || (config.get<boolean>('IMAP_SECURE') ?? true),
    replyTo: shared ? user : config.get<string>('SMTP_REPLY_TO') || user,
  };
}
