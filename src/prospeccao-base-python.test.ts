import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

// Lento por natureza: 85 testes Python que, somados, sobem dezenas de
// subprocessos Python. Medido em 2026-12-08 no Windows: 18,8 s sozinho; na
// suíte completa, de 27 a 85 s com 11 workers e 40 s com 6. O limite antigo de
// 60 s estourava com a máquina carregada, e o processo morto deixava pasta
// temporária em scripts/prospeccao-campanha/.
const LIMITE_PYTHON_MS = 120_000

test('campanha preserva lock portátil e compatibilidade com o Google V2 em fixtures offline', () => {
  const result = spawnSync(
    process.platform === 'win32' ? 'python' : 'python3',
    ['-B', '-m', 'unittest', 'discover', '-s', 'scripts/prospeccao-campanha', '-p', 'test_*.py'],
    {
      encoding: 'utf8',
      timeout: LIMITE_PYTHON_MS,
      env: {
        ...process.env,
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHONUTF8: '1',
        PYTHONIOENCODING: 'utf-8',
        GOOGLE_PLANILHA_N8N_URL: '',
        GOOGLE_PLANILHA_N8N_TOKEN: '',
        GOOGLE_VERIFICACOES_URL: '',
        GOOGLE_VERIFICACOES_TOKEN: '',
      },
    },
  )
  expect(result.status, result.stdout + result.stderr + (result.error?.message ?? '')).toBe(0)
}, LIMITE_PYTHON_MS + 5_000)
