// Prova local da #901. A API usa Nodemailer, TLS e o cron IMAP reais.
// Executar da raiz com node scripts/email-roundtrip.cjs.
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const net = require('node:net');
const tls = require('node:tls');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createInterface } = require('node:readline');
const { startMailbox } = require('./imap-loopback.cjs');

function smtpCapture(directory, context) {
  return net.createServer((socket) => {
    socket.on('error', () => socket.destroy());
    socket.write('220 localhost ESMTP\r\n');
    function listen(stream, secured) {
      const lines = createInterface({ input: stream, crlfDelay: Infinity });
      const send = (line) => stream.write(line + '\r\n');
      let body = null;
      let recipient;
      lines.on('error', () => stream.destroy());
      lines.on('line', (line) => {
        if (body) {
          if (line !== '.') return body.push(line.replace(/^\.\./, '.'));
          const file = join(directory, randomUUID());
          fs.writeFileSync(
            file,
            JSON.stringify({ recipient, source: body.join('\r\n') }),
          );
          fs.renameSync(file, file + '.json');
          body = null;
          return send('250 captured');
        }
        const command = line.split(' ')[0];
        if (command === 'EHLO')
          return send(
            '250-localhost\r\n250 ' + (secured ? 'AUTH PLAIN' : 'STARTTLS'),
          );
        if (command === 'STARTTLS' && !secured) {
          lines.close();
          send('220 Ready');
          const encrypted = new tls.TLSSocket(socket, {
            isServer: true,
            secureContext: context,
          });
          encrypted.on('error', () => encrypted.destroy());
          return listen(encrypted, true);
        }
        if (command === 'QUIT') return stream.end('221 bye\r\n');
        if (!secured) return send('530 STARTTLS required');
        if (command === 'AUTH') return send('235 test only');
        if (command === 'MAIL') return send('250 OK');
        if (command === 'RCPT') {
          recipient = line.match(/<([^>]+)>/)?.[1];
          return send('250 OK');
        }
        if (command === 'DATA') {
          body = [];
          return send('354 continue');
        }
        send('502 unsupported');
      });
    }
    listen(socket, false);
  });
}

async function run() {
  const directory = fs.mkdtempSync(join(tmpdir(), 'aponta-email-'));
  const cert = join(directory, 'cert.pem'),
    key = join(directory, 'key.pem');
  const previous = {
    uid: 99,
    seen: false,
    source:
      'From: previous@example.invalid\r\nSubject: anterior\r\n\r\nAnterior',
  };
  const messages = [previous];
  let inbox, smtp, interval;
  try {
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=IP:127.0.0.1,DNS:localhost',
        '-keyout',
        key,
        '-out',
        cert,
      ],
      { stdio: 'ignore' },
    );
    const options = { cert: fs.readFileSync(cert), key: fs.readFileSync(key) };
    inbox = await startMailbox(messages, 5, options);
    smtp = smtpCapture(directory, tls.createSecureContext(options));
    smtp.listen(0, '127.0.0.1');
    await once(smtp, 'listening');
    const incoming = join(directory, 'inbox');
    interval = setInterval(() => {
      if (fs.existsSync(incoming)) {
        const replies = JSON.parse(fs.readFileSync(incoming, 'utf8'));
        fs.unlinkSync(incoming);
        messages.push(...replies);
      }
    }, 100);
    const address = 'suporte@example.invalid';
    const password = randomUUID();
    const child = spawn(
      'bash',
      ['scripts/e2e_isolated.sh', 'public-reply-email', '--retries=0'],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          NX_DAEMON: 'false',
          NODE_EXTRA_CA_CERTS: cert,
          E2E_MAIL_DIRECTORY: directory,
          SMTP_HOST: '127.0.0.1',
          SMTP_PORT: String(smtp.address().port),
          SMTP_USER: address,
          SMTP_PASS: password,
          SMTP_FROM: address,
          SMTP_REPLY_TO: '',
          IMAP_ENABLED: 'true',
          IMAP_USE_SMTP_CREDENTIALS: 'true',
          IMAP_UIDVALIDITY: '5',
          IMAP_START_UID: '101',
          IMAP_PORT: String(inbox.port),
          IMAP_SECURE: 'true',
          FEATURE_PUBLIC_REPLY_EMAIL: 'true',
          APONTA_HTTP_ONLY: 'false',
        },
      },
    );
    const [status] = await once(child, 'exit');
    if (previous.seen)
      throw new Error('A mensagem anterior à ativação foi marcada como lida.');
    process.exitCode = status ?? 1;
  } finally {
    clearInterval(interval);
    smtp?.close();
    await inbox?.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
}
run().catch((error) => {
  console.error(error.name, error.code);
  process.exitCode = 1;
});
