#!/usr/bin/env python3
"""Mede as regras de código do CLAUDE.md para o arquivo de controle (GH-598).

Uso: python scripts/medir_qualidade.py [raiz] [--json]

Conta o que o arquivo de controle acompanha: arquivos de produção acima do
limite de linhas, diretivas `eslint-disable`, declarações de nome genérico e
arquivos `utils`/`helper`. A contagem de linhas é a bruta (como `wc -l`); a
regra `max-lines` do ESLint ignora brancos e comentários, então o número do
lint pode ser menor. Os dois são registrados para a comparação não enganar.
"""
import json
import re
import sys
from pathlib import Path

LIMITE_LINHAS = 500
EXTENSOES = ('.ts', '.tsx')
# Spec, teste e story não são código de produção; o limite vale para eles de outra forma.
SUFIXOS_FORA = ('.spec.ts', '.spec.tsx', '.test.ts', '.test.tsx', '.stories.ts', '.stories.tsx')
PASTAS_FORA = {'node_modules', 'dist', 'coverage', 'out-tsc', '.nx'}

ESLINT_DISABLE_RE = re.compile(r'eslint-disable')
# Nome genérico só conta como declaração do próprio código; `metadata` e `closeTicketHandler` passam.
GENERICOS_RE = [
    re.compile(r'\b(?:const|let|var)\s+data\b'),
    re.compile(r'\bfunction\s+handler\b'),
    re.compile(r'\b(?:const|let|var)\s+handler\b'),
    re.compile(r'\bclass\s+\w*Manager\b'),
]
NOME_ARQUIVO_GENERICO_RE = re.compile(r'(^|\.)(utils|helper)(\.|$)', re.I)


def contar_linhas(texto: str) -> int:
    return len(texto.splitlines())


def _producao(root: Path) -> list[Path]:
    achados = []
    for caminho in (root / 'apps').rglob('*'):
        if not caminho.is_file() or not caminho.name.endswith(EXTENSOES):
            continue
        if caminho.name.endswith(SUFIXOS_FORA):
            continue
        if PASTAS_FORA & set(caminho.relative_to(root).parts):
            continue
        achados.append(caminho)
    return sorted(achados)


def _relativo(root: Path, caminho: Path) -> str:
    return caminho.relative_to(root).as_posix()


def arquivos_acima_do_limite(root: Path, limite: int = LIMITE_LINHAS) -> list[tuple[str, int]]:
    acima = []
    for caminho in _producao(root):
        total = contar_linhas(caminho.read_text(encoding='utf-8'))
        if total > limite:
            acima.append((_relativo(root, caminho), total))
    return sorted(acima, key=lambda item: (-item[1], item[0]))


def contar_eslint_disable(texto: str) -> int:
    return len(ESLINT_DISABLE_RE.findall(texto))


def nomes_genericos(texto: str) -> list[str]:
    return [m.group(0) for regra in GENERICOS_RE for m in regra.finditer(texto)]


def arquivos_com_nome_generico(root: Path) -> list[str]:
    return [_relativo(root, c) for c in _producao(root) if NOME_ARQUIVO_GENERICO_RE.search(c.name)]


def medir(root: Path) -> dict:
    producao = _producao(root)
    textos = [c.read_text(encoding='utf-8') for c in producao]
    acima = arquivos_acima_do_limite(root)
    return {
        'arquivos_producao': len(producao),
        'arquivos_acima_de_500': len(acima),
        'eslint_disable': sum(contar_eslint_disable(t) for t in textos),
        'declaracoes_genericas': sum(len(nomes_genericos(t)) for t in textos),
        'arquivos_nome_generico': len(arquivos_com_nome_generico(root)),
        'maiores_arquivos': acima,
    }


def main(argv: list[str]) -> int:
    args = [a for a in argv[1:] if a != '--json']
    root = Path(args[0]) if args else Path.cwd()
    resumo = medir(root)
    if '--json' in argv:
        print(json.dumps(resumo, ensure_ascii=False, indent=2))
        return 0
    for chave, valor in resumo.items():
        if chave != 'maiores_arquivos':
            print(f'{chave}: {valor}')
    for caminho, total in resumo['maiores_arquivos']:
        print(f'  {total:>5}  {caminho}')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
