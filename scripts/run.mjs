import { probe } from './probe.mjs'
try {
  console.log(await probe(process.env.THREADS_TOKEN, process.argv[2]))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
