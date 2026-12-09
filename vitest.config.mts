import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    projects: [
      {
        test: {
          name: 'unitario',
          environment: 'node',
          setupFiles: ['tests/setup-browser.ts'],
          // app/**/*.test.tsx entrou com o bug do estado inicial de
          // /empresas/importar: um componente cliente decidiu sozinho qual
          // ramo renderizar e errou, que era exatamente a condição do gatilho
          // do jsdom em docs/db/divida-tecnica.md. Render por
          // renderToStaticMarkup, sem jsdom e sem dependência nova.
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'app/**/*.test.tsx'],
          // Metade dos núcleos, não núcleos - 1 (o padrão). Vários arquivos sobem
          // processo filho (tsx, Python, PowerShell), que disputa CPU com os
          // próprios workers. Com 11 workers num Windows de 12 núcleos, testes
          // de 230 ms passaram de 5 s, e o conjunto que estourava mudava a cada
          // rodada. Medido em 2026-12-08: com 11 workers, 6 a 11 testes acima
          // de 4 s por rodada; com 6, um. A parede não muda (~240 s), porque
          // quem a define é src/google-fluxo.test.ts, que roda sozinho do
          // começo ao fim; os outros arquivos somam ~340 s e cabem em 6 workers.
          maxWorkers: '50%',
        },
      },
      {
        test: {
          name: 'integracao',
          environment: 'node',
          include: ['tests/integracao/**/*.test.ts'],
          setupFiles: ['tests/setup-env.ts'],
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
})
