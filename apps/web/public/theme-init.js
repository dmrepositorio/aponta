/* #721 AC-05: roda antes do primeiro desenho para o tema escuro não piscar em branco ao recarregar.
   Arquivo próprio e não script inline, porque a CSP (script-src 'self') bloqueia inline.
   Mantém a mesma regra de src/lib/theme.ts (chave aponta_theme; padrão claro). */
(function () {
  var theme = 'light';
  try {
    var stored = window.localStorage.getItem('aponta_theme');
    if (stored === 'dark' || stored === 'light') theme = stored;
    else if (stored === 'system')
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
  } catch (e) {}
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
})();
