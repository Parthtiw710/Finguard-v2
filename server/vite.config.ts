import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { nitro } from 'nitro/vite'

const config = defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      tslib: 'tslib/tslib.es6.js'
    }
  },
  server: {
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app']
  },
  envPrefix: ['VITE_', 'CREDENTIALS_GUIDE_URL', 'DEMO_URL', 'APP_LINK'],
  plugins: [
    devtools(),
    nitro({
      preset: 'bun',
      noExternals: true,
      rollupConfig: { external: [/^@sentry\//] }
    }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
