import { createRemoteJWKSet, jwtVerify } from 'jose'
export type AccessConfig = { TEAM_DOMAIN: string; ACCESS_AUD: string; OWNER_SUB: string }
const cache = new Map<string, ReturnType<typeof createRemoteJWKSet>>()
export async function access(req: Request, env: AccessConfig, verify = verifyToken) {
  const token = req.headers.get('Cf-Access-Jwt-Assertion')
  if (!token || !env.TEAM_DOMAIN || !env.ACCESS_AUD || !env.OWNER_SUB) return null
  try {
    const subject = await verify(token, env)
    return subject === env.OWNER_SUB ? subject : null
  } catch {
    return null
  }
}
async function verifyToken(token: string, env: AccessConfig) {
  const issuer = 'https://' + env.TEAM_DOMAIN
  if (!/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.TEAM_DOMAIN))
    throw Error('Invalid Access team')
  let keys = cache.get(issuer)
  if (!keys) {
    keys = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer))
    cache.set(issuer, keys)
  }
  const { payload } = await jwtVerify(token, keys, {
    algorithms: ['RS256'],
    issuer,
    audience: env.ACCESS_AUD,
    requiredClaims: ['exp', 'sub'],
  })
  return payload.sub
}
