import tempfile
import unittest
from pathlib import Path

from medir_qualidade import (
    arquivos_acima_do_limite,
    arquivos_com_nome_generico,
    contar_eslint_disable,
    contar_linhas,
    medir,
    nomes_genericos,
)


def escrever(root: Path, nome: str, texto: str) -> None:
    caminho = root / nome
    caminho.parent.mkdir(parents=True, exist_ok=True)
    caminho.write_text(texto, encoding='utf-8')


def linhas(quantidade: int) -> str:
    return 'const x = 1;\n' * quantidade


class ContagemDeLinhasTest(unittest.TestCase):
    def test_conta_linhas_com_e_sem_quebra_final(self):
        self.assertEqual(3, contar_linhas('a\nb\nc\n'))
        self.assertEqual(3, contar_linhas('a\nb\nc'))
        self.assertEqual(0, contar_linhas(''))


class ArquivosAcimaDoLimiteTest(unittest.TestCase):
    def test_lista_so_producao_acima_do_limite_ordenado_por_tamanho(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            escrever(root, 'apps/web/src/Grande.tsx', linhas(501))
            escrever(root, 'apps/api/src/Maior.ts', linhas(600))
            escrever(root, 'apps/web/src/NoLimite.tsx', linhas(500))
            escrever(root, 'apps/web/src/Grande.test.tsx', linhas(900))
            escrever(root, 'apps/api/src/maior.spec.ts', linhas(900))
            escrever(root, 'apps/web/src/Botao.stories.tsx', linhas(900))
            escrever(root, 'docs/fora.ts', linhas(900))
            self.assertEqual(
                [('apps/api/src/Maior.ts', 600), ('apps/web/src/Grande.tsx', 501)],
                arquivos_acima_do_limite(root),
            )

    def test_ignora_pastas_geradas_dentro_de_apps(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            escrever(root, 'apps/web/node_modules/pacote/index.ts', linhas(900))
            escrever(root, 'apps/api/dist/main.ts', linhas(900))
            escrever(root, 'apps/web/coverage/lcov.ts', linhas(900))
            escrever(root, 'apps/web/src/Real.tsx', linhas(10))
            self.assertEqual([], arquivos_acima_do_limite(root))
            self.assertEqual(1, medir(root)['arquivos_producao'])


class EslintDisableTest(unittest.TestCase):
    def test_conta_diretivas_de_desligamento(self):
        texto = '// eslint-disable-next-line x\n/* eslint-disable y */\nconst a = 1;\n'
        self.assertEqual(2, contar_eslint_disable(texto))
        self.assertEqual(0, contar_eslint_disable('const a = 1;'))


class NomesGenericosTest(unittest.TestCase):
    def test_detecta_declaracoes_genericas(self):
        self.assertEqual(1, len(nomes_genericos('const data = await load();')))
        self.assertEqual(1, len(nomes_genericos('let data;')))
        self.assertEqual(1, len(nomes_genericos('function handler(req) {}')))
        self.assertEqual(1, len(nomes_genericos('const handler = () => 1;')))
        self.assertEqual(1, len(nomes_genericos('export class TicketManager {}')))

    def test_nomes_qualificados_passam(self):
        texto = 'const ticketData = 1;\nconst closeTicketHandler = f;\nclass Manage {}\nconst metadata = 2;'
        self.assertEqual([], nomes_genericos(texto))


class NomeDeArquivoGenericoTest(unittest.TestCase):
    def test_detecta_utils_e_helper_no_nome(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            escrever(root, 'apps/api/src/core/tenant.helper.ts', '')
            escrever(root, 'apps/web/src/ds/utils.ts', '')
            escrever(root, 'apps/web/src/ds/EzButton.tsx', '')
            self.assertEqual(
                ['apps/api/src/core/tenant.helper.ts', 'apps/web/src/ds/utils.ts'],
                arquivos_com_nome_generico(root),
            )


class MedirTest(unittest.TestCase):
    def test_resumo_traz_todas_as_metricas(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            escrever(root, 'apps/web/src/Grande.tsx', linhas(501) + 'const data = 1;\n// eslint-disable-next-line x\n')
            resumo = medir(root)
            self.assertEqual(1, resumo['arquivos_producao'])
            self.assertEqual(1, resumo['arquivos_acima_de_500'])
            self.assertEqual(1, resumo['eslint_disable'])
            self.assertEqual(1, resumo['declaracoes_genericas'])
            self.assertEqual(0, resumo['arquivos_nome_generico'])


if __name__ == '__main__':
    unittest.main()
