import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { database } from './local-db.mjs'
import { seed } from './target.mjs'
const [, , command, mode, file] = process.argv
if (!['local', 'staging', 'production'].includes(mode))
  throw Error('Specify local, staging or production')
let dispose
try {
  const db =
    mode === 'local'
      ? await database(
          (fn) => {
            dispose = fn
          },
          null,
          process.env.LOCAL_D1_DIR || '.cloudflare/flumap-local',
        )
      : null
  if (command === 'seed') {
    console.log(await seed(mode, JSON.parse(readFileSync(file, 'utf8')), db))
  } else if (command === 'migrate') {
    if (db) console.log('Local migrations applied')
    else {
      const id = process.env[mode.toUpperCase() + '_D1_ID']
      const profile = process.env.PERSONAL_CF_PROFILE
      if (
        !id ||
        !profile ||
        !/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id)
      )
        throw Error('Set personal profile and the selected mode D1 UUID')
      if (process.env.STAGING_D1_ID === process.env.PRODUCTION_D1_ID)
        throw Error('Use separate D1 databases')
      const res = spawnSync(
        process.execPath,
        [
          'node_modules/cf/bin/cf',
          'd1',
          'migrations',
          'apply',
          id,
          '--profile',
          profile,
          '--mode',
          mode,
          '--dir',
          'core/migrations',
        ],
        { stdio: 'inherit' },
      )
      if (res.status !== 0) throw Error('Migration failed')
    }
  } else throw Error('Unsupported command')
} finally {
  await dispose?.()
}
