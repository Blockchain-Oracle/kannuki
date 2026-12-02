// The extension serves the same token logos and scanner wasm as the site. Copy them in before every build, so there
// is one copy in the repository (apps/web/public).
import { cpSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
for (const dir of ['tokens', 'wasm']) {
  const to = resolve(here, '../public', dir)
  rmSync(to, { recursive: true, force: true })
  cpSync(resolve(here, '../../web/public', dir), to, { recursive: true })
}
