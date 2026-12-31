const net = require('node:net');
const { once } = require('node:events');
const { createInterface } = require('node:readline');

// Somente o subconjunto IMAP usado pelo leitor da INBOX nos testes locais.
// PREAUTH evita a transmissão de credenciais. O histórico guarda só os comandos.
async function startMailbox(messages, uidValidity = 5, tlsOptions) {
  const sockets = new Set();
  const commands = [];
  const serve = (socket) => {
    sockets.add(socket);
    socket.on('error', () => socket.destroy());
    socket.on('close', () => sockets.delete(socket));
    const lines = createInterface({ input: socket, crlfDelay: Infinity });
    lines.on('error', () => socket.destroy());
    const send = (line) => socket.write(line + '\r\n');
    send('* PREAUTH [CAPABILITY IMAP4rev1] ready');
    lines.on('line', (line) => {
      const [tag, ...parts] = line.split(' ');
      const useUid = parts[0] === 'UID';
      const [command, range] = parts.slice(useUid ? 1 : 0);
      const label = useUid ? 'UID ' + command : command;
      commands.push(label);
      const ok = () => send(tag + ' OK ' + label + ' done');
      const id = (message, index) => (useUid ? message.uid : index + 1);
      const selected = (message, index) =>
        range.split(',').some((part) => {
          const [start, end = start] = part.split(':');
          const value = id(message, index);
          return (
            value >= Number(start) && (end === '*' || value <= Number(end))
          );
        });

      switch (command) {
        case 'CAPABILITY':
          send('* CAPABILITY IMAP4rev1');
          return ok();
        case 'NOOP':
        case 'LSUB':
          return ok();
        case 'LIST':
          send('* LIST (\\HasNoChildren) "/" "INBOX"');
          return ok();
        case 'SELECT': {
          const lastUid = messages.reduce(
            (max, item) => Math.max(max, item.uid),
            0,
          );
          send('* FLAGS (\\Seen)');
          send('* ' + messages.length + ' EXISTS');
          send('* OK [PERMANENTFLAGS (\\Seen)] ok');
          send('* OK [UIDVALIDITY ' + uidValidity + '] ok');
          send('* OK [UIDNEXT ' + (lastUid + 1) + '] ok');
          return send(tag + ' OK [READ-WRITE] selected');
        }
        case 'SEARCH': {
          if (range !== 'UNSEEN') return send(tag + ' BAD expected UNSEEN');
          const unread = messages.flatMap((item, index) =>
            item.seen ? [] : [id(item, index)],
          );
          send(['* SEARCH', ...unread].join(' '));
          return ok();
        }
        case 'FETCH':
          messages.forEach((item, index) => {
            if (!selected(item, index)) return;
            const bytes = Buffer.byteLength(item.source);
            send(
              '* ' +
                (index + 1) +
                ' FETCH (UID ' +
                item.uid +
                ' BODY[] {' +
                bytes +
                '}\r\n' +
                item.source +
                ')',
            );
          });
          return ok();
        case 'STORE':
          if (!line.includes('\\Seen')) return send(tag + ' BAD expected Seen');
          if (
            messages.some(
              (item, index) => item.failStore && selected(item, index),
            )
          ) {
            return send(tag + ' NO simulated STORE failure');
          }
          messages.forEach((item, index) => {
            if (!selected(item, index)) return;
            item.seen = true;
            send(
              '* ' +
                (index + 1) +
                ' FETCH (UID ' +
                item.uid +
                ' FLAGS (\\Seen))',
            );
          });
          return ok();
        case 'LOGOUT':
          send('* BYE done');
          ok();
          return socket.end();
        default:
          return send(tag + ' BAD unsupported');
      }
    });
  };
  const server = tlsOptions
    ? require('node:tls').createServer(tlsOptions, serve)
    : net.createServer(serve);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    port: server.address().port,
    uidValidity,
    commands,
    async close() {
      const closed = once(server, 'close');
      server.close();
      for (const socket of sockets) socket.destroy();
      await closed;
    },
  };
}

module.exports = { startMailbox };
