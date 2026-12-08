import { createClient } from 'npm:@supabase/supabase-js@2.119.2'

const site = 'https://ancfcc-agent-pro.onrender.com'
const headers = {
  'Access-Control-Allow-Origin': site,
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: object, status = 200) => Response.json(body, { status, headers })

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers })
  if (request.method !== 'POST') return reply({ error: 'Méthode indisponible.' }, 405)
  const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return reply({ error: 'Connexion requise.' }, 401)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: auth, error: authError } = await admin.auth.getUser(token)
  if (authError || !auth.user) return reply({ error: 'Session invalide.' }, 401)
  const { data: profile, error: profileError } = await admin.from('profiles').select('role').eq('id', auth.user.id).maybeSingle()
  if (profileError) return reply({ error: 'Vérification du rôle indisponible.' }, 503)
  if (profile?.role !== 'admin') return reply({ error: 'Action réservée aux administrateurs.' }, 403)

  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return reply({ error: 'Adresse e-mail invalide.' }, 400)
  }

  const password = typeof body?.password === 'string' ? body.password : ''
  if (password.length < 12 || password.length > 72) {
    return reply({ error: 'Le mot de passe doit contenir entre 12 et 72 caractères.' }, 400)
  }

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { ancfcc_created_role: 'operator' },
  })
  if (error || !data.user) {
    if (error?.code === 'email_exists' || error?.code === 'user_already_exists') {
      return reply({ error: 'Un compte existe déjà pour cette adresse.' }, 409)
    }
    if (error?.code === 'weak_password') return reply({ error: 'Choisissez un mot de passe plus fort.' }, 400)
    return reply({ error: 'La création du compte a échoué.' }, 502)
  }
  return reply({ created: true }, 201)
})
