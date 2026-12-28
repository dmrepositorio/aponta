// Aplica o tema antes da primeira pintura, para o modo escuro não abrir com um clarão branco (#721).
// Fica num arquivo porque a CSP (nginx.conf) bloqueia script inline. A regra é a mesma de
// src/lib/theme.ts, que assume depois que a aplicação carrega.
(function () {
  try {
    var choice = localStorage.getItem('aponta_theme');
    var dark =
      choice === 'dark' ||
      (choice === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  } catch {
    // Sem acesso ao armazenamento, fica o tema claro.
  }
})();
