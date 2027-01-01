import { Ticket, TicketStatus } from '@prisma/client';
import { Parser } from 'htmlparser2';
import sanitizeHtml from 'sanitize-html';
import { buildSanitizeOptions } from '../common/sanitize/sanitize-html-base';
import { hasHtmlMarkup } from '../tickets/sanitize-ticket-description';
import { apontaLogo } from './aponta-logo';

const statusLabel: Record<TicketStatus, string> = {
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em andamento',
  PENDING_CUSTOMER: 'Aguardando sua confirmação',
  ON_HOLD: 'Aguardando terceiros',
  PENDING_SANKHYA: 'Aguardando Sankhya',
  PENDING_APPROVAL: 'Aguardando aprovação',
  ESCALATED: 'Escalonado',
  RESOLVED: 'Resolvido',
  CLOSED: 'Fechado',
};

// O editor permite mais recursos que o e-mail. Arquivos e mídias ficam
// no portal, onde a autorização é verificada novamente a cada acesso.
const emailOptions = buildSanitizeOptions({
  allowedTags: [
    'p',
    'div',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'code',
    'blockquote',
    'ol',
    'ul',
    'li',
    'sub',
    'sup',
  ],
  allowedAttributes: {},
  styledTags: [],
});

function escapeText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function redactUploads(value: string) {
  return value.replace(/\S+/g, (word) =>
    /(?:\/|%2f|&#(?:47|x2f);|&sol;)uploads(?:\/|%2f|&#(?:47|x2f);|&sol;)/i.test(
      word,
    )
      ? '[anexo no Aponta]'
      : word,
  );
}

function plainContent(value: string) {
  const text = redactUploads(value);
  return { text, html: escapeText(text).replace(/\r?\n/g, '<br>') };
}

function formatContent(content: string) {
  if (!hasHtmlMarkup(content)) return plainContent(content);
  const html = sanitizeHtml(content, emailOptions);
  const chunks: string[] = [];
  const parser = new Parser({
    ontext: (value) => {
      chunks.push(value);
    },
    onopentag: (name) => {
      if (name === 'li') chunks.push('• ');
    },
    onclosetag: (name) => {
      if (['p', 'div', 'li', 'br', 'blockquote'].includes(name))
        chunks.push('\n');
    },
  });
  parser.end(html);
  // O editor pode dividir a URL entre tags. Nesse caso usamos o texto
  // já reunido para evitar que parte do endereço sobreviva no HTML.
  const text = chunks.join('').trim();
  return redactUploads(text) === text ? { html, text } : plainContent(text);
}

export function publicReplyEmail(
  origin: string,
  ticket: Pick<Ticket, 'title' | 'id' | 'protocol' | 'status'>,
  content: string,
  replyTo?: string,
) {
  const base = new URL(origin);
  if (!['http:', 'https:'].includes(base.protocol))
    throw new Error('Origem inválida para a notificação');
  const url =
    base.origin +
    '/tickets/' +
    encodeURIComponent(ticket.id) +
    '?tab=comunicacao';
  const title = redactUploads(ticket.title);
  const status = statusLabel[ticket.status];
  const body = formatContent(content);
  const guidance = replyTo
    ? 'Clique em Responder e mantenha o número do chamado no assunto. Sua mensagem ficará registrada no Aponta.'
    : 'Acompanhe a conversa e consulte os anexos pelo Aponta.';
  const text = [
    'Aponta · Nova resposta · ' + ticket.protocol,
    title,
    status,
    body.text,
    'Equipe de suporte da DM',
    'Ver chamado\n' + url,
    guidance,
    'DM Tecnologia · Atendimento pelo Aponta',
  ].join('\n\n');
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>@media(max-width:520px){.wrap{padding:26px 23px!important}.brand{padding-bottom:32px!important}h1{font-size:26px!important;line-height:32px!important}}</style>
</head>
<body style="background:#fff;margin:0;color:#1b2421;font:16px/25px Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td align="center" class="wrap" style="padding:40px 24px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;table-layout:fixed;text-align:left;font:16px/25px Arial,sans-serif;color:#202a26;overflow-wrap:anywhere;word-break:break-word">
<tr><td class="brand" align="center" style="padding-bottom:40px">
<table role="presentation" align="center" cellspacing="0" cellpadding="0"><tr>
<td valign="middle"><img width="44" height="44" alt="" style="display:block;border:0" src="cid:${apontaLogo.cid}"></td>
<td valign="middle" style="padding-left:10px;font:bold 28px/34px Arial,sans-serif;letter-spacing:-1px;color:#0b0c0e;white-space:nowrap">Aponta</td>
</tr></table>
</td></tr>
<tr><td>
<p style="margin:0 0 7px;color:#00684c;font:bold 14px/21px Arial,sans-serif">Nova resposta &nbsp;·&nbsp; ${escapeText(ticket.protocol)}</p>
<h1 style="margin:0;color:#131c18;font:bold 30px/36px Arial,sans-serif;letter-spacing:-0.8px">${escapeText(title)}</h1>
<p style="margin:7px 0 26px;color:#606a66;font:14px/21px Arial,sans-serif">${status}</p>
<div style="margin:0 0 20px">${body.html}</div>
<p style="margin:0 0 26px;font-weight:bold">Equipe de suporte da DM</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#008561" style="border-radius:999px">
<a href="${escapeText(url)}" style="color:#fff;display:inline-block;border-radius:999px;text-decoration:none;font:bold 15px/22px Arial,sans-serif;padding:12px 25px">Ver chamado</a>
</td></tr></table>
<p style="margin:20px 0 0;color:#47554f;font-size:14px;line-height:22px">${guidance.replace('Responder', '<strong>Responder</strong>')}</p>
</td></tr>
<tr><td style="padding-top:34px"><div style="border-top:1px solid #dce4e0;padding-top:16px;color:#606a66;font:13px/20px Arial,sans-serif">DM Tecnologia &nbsp;·&nbsp; Atendimento pelo Aponta</div></td></tr>
</table></td></tr></table></body></html>`;
  return { text, html, replyTo, includeApontaLogo: true };
}
