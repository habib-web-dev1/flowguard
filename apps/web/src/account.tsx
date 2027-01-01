import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'

export function Account() {
  const [email, setEmail] = useState('')
  const [register, setRegister] = useState(false)
  const [busy, setBusy] = useState(true)
  const [google, setGoogle] = useState(false)
  const [googleInvites, setGoogleInvites] = useState(false)
  const [error, setError] = useState(() => {
    const query = new URLSearchParams(location.search)
    if (query.get('google') !== 'failed') return ''
    if (['signup_disabled', 'unable_to_create_user'].includes(query.get('error') ?? '')) {
      return 'Use your invited Google address or register with your demo tester code.'
    }
    return query.get('error') === 'access_denied'
      ? 'Google sign-in was cancelled.'
      : 'Google sign-in failed. Sign in with email and link the same Google address first.'
  })

  useEffect(() => {
    void fetch('/api/auth/providers')
      .then(response => response.json())
      .then(data => {
        setGoogle(data.google === true)
        setGoogleInvites(data.googleInvites === true)
      })
      .catch(() => setGoogle(false))
  }, [])

  async function startGoogle() {
    setBusy(true)
    setError('')
    try {
      const action = email ? 'link-social' : 'sign-in/social'
      const response = await fetch('/api/auth/' + action, { method: 'POST' })
      if (!response.ok) throw new Error()
      const { url } = await response.json()
      if (new URL(url).origin !== 'https://accounts.google.com') throw new Error()
      location.assign(url)
    } catch {
      setError('Could not start Google sign-in. Try signing in with email.')
      setBusy(false)
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const response = await fetch('/api/auth/get-session', { cache: 'no-store' })
        if (!response.ok) throw new Error()
        setEmail((await response.json())?.user?.email ?? '')
      } catch {
        setError('Account service unavailable. Please try again later.')
      } finally {
        setBusy(false)
      }
    }
    void load()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const address = String(data.get('email') ?? '').trim()
    const action = email ? 'sign-out' : register ? 'sign-up/email' : 'sign-in/email'
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/' + action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(register && !email ? { 'X-Demo-Code': String(data.get('code')).trim() } : {}),
        },
        body: JSON.stringify(email ? {} : {
          email: address, password: data.get('password'),
          ...(register ? { name: String(data.get('name')).trim() } : {}),
        }),
      })
      if (response.ok) {
        setEmail(email ? '' : address)
        setRegister(false)
      } else if (response.status === 429) {
        setError('Too many attempts. Wait a minute and try again.')
      } else if (response.status >= 500 || email) {
        setError('Account service unavailable. Please try again later.')
      } else if (!register) {
        setError('Check your email and password.')
      } else if (response.status === 403) {
        setError('Check your tester code.')
      } else {
        setError('Could not create an account. Check your details or sign in if already registered.')
      }
    } catch {
      setError('Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const title = email ? 'Your account' : register ? 'Create account' : 'Sign in'
  return (
    <main className="mx-auto max-w-md px-5 py-12 sm:py-20">
      <a href="/" className="inline-flex items-center gap-2 text-sm text-primary">
        <ArrowLeft size={16} /> Back to FlowGuard
      </a>
      <Card className="mt-6">
        <ShieldCheck size={36} className="text-primary" />
        <h1 className="my-5 text-3xl">{title}</h1>
        <form key={title} onSubmit={submit} className="space-y-4 text-sm [&_input]:mt-2 [&_label]:block">
          {email ? <>
            <p className="wrap-anywhere">Signed in as {email}</p>
            <a className="inline-block font-semibold text-primary underline" href="/dashboard">Open dashboard</a>
          </> : <>
            {register && <>
              <p className="text-muted-foreground">Registration is limited to invited demo testers.</p>
              <label>Name<Input name="name" autoComplete="name" required maxLength={80} /></label>
              <label>Tester code<Input name="code" type="password" autoComplete="off" required /></label>
            </>}
            <label>Email<Input name="email" type="email" autoComplete="email" required /></label>
            <label>Password{register && ' (12–128 characters)'}
              <Input name="password" type="password" required minLength={register ? 12 : undefined}
                maxLength={128} autoComplete={register ? 'new-password' : 'current-password'} />
            </label>
          </>}
          {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
          <Button disabled={busy} className="w-full" type="submit">
            {busy ? 'Please wait…' : email ? 'Sign out' : title}
          </Button>
          {!email && <Button className="w-full" variant="outline" disabled={busy}
            onClick={() => { setRegister(!register); setError('') }}>
            {register ? 'Sign in instead' : 'Register as a demo tester'}
          </Button>}
          {google && !register && <>
            <Button className="w-full" variant="outline" disabled={busy} onClick={startGoogle}>
              {email ? 'Link Google account' : 'Sign in with Google'}
            </Button>
            <p className="text-muted-foreground">
              {email ? 'Choose the Google account with this email address.'
                : googleInvites
                  ? 'Invited Google testers can sign in directly. Already registered by email? Sign in with your password first to link Google.'
                  : 'First time? Sign in with your email and password to link Google.'}
            </p>
          </>}
        </form>
      </Card>
    </main>
  )
}
