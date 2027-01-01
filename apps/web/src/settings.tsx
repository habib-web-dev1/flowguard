import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { nameUpdate, type WorkspaceAccess } from '@flowguard/shared'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { Input } from './components/ui/input'

type NameProps = { label: string, initial: string, url: string, onSave?: (name: string) => void }

function NameForm({ label, initial, url, onSave }: NameProps) {
  const [saved, setSaved] = useState(false)
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting, isDirty } } =
    useForm({ defaultValues: { name: initial } })
  async function save(values: { name: string }) {
    setSaved(false)
    try {
      const response = await fetch(url, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nameUpdate.parse(values)),
      })
      if (response.status === 401) return location.replace('/account')
      if (!response.ok) {
        setError('root', { message: [403, 404].includes(response.status)
          ? 'Access changed. Refresh the page to check your permissions.'
          : 'Could not save changes. Check your name and try again.' })
        return
      }
      const { name } = await response.json()
      reset({ name })
      onSave?.(name)
      setSaved(true)
    } catch {
      setError('root', { message: 'Could not save changes. Check your connection and try again.' })
    }
  }
  return <form className="space-y-3" onSubmit={handleSubmit(save)} noValidate>
    <label className="block text-sm font-semibold" htmlFor={url}>{label}</label>
    <Input id={url} readOnly={isSubmitting} aria-invalid={!!errors.name} aria-describedby={url + '-help'}
      {...register('name', {
        onChange: () => setSaved(false),
        validate: name => {
          const result = nameUpdate.safeParse({ name })
          return result.success || result.error.issues[0].message
        },
      })} />
    <p id={url + '-help'} className="text-sm text-muted-foreground" aria-live="polite">
      {errors.name?.message ?? 'Up to 80 characters.'}
    </p>
    <div className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={isSubmitting || !isDirty}>{isSubmitting ? 'Saving…' : 'Save ' + label.toLowerCase()}</Button>
      <span role="status" className="text-sm text-primary">{saved && 'Changes saved.'}</span>
    </div>
    {errors.root && <p role="alert" className="text-sm">{errors.root.message}</p>}
  </form>
}

export function Settings({ workspace, rename }: { workspace?: WorkspaceAccess, rename: (name: string) => void }) {
  const [user, setUser] = useState<{ name: string, email: string }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    void fetch('/api/auth/get-session', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error()
      const session = await response.json()
      if (!session?.user) return location.replace('/account')
      setUser(session.user)
    }).catch(() => setFailed(true))
  }, [])

  return <div className="max-w-2xl space-y-5">
    <Card className="space-y-4">
      <h2>Profile</h2>
      {user ? <>
        <p className="wrap-anywhere text-sm text-muted-foreground">Signed in as {user.email}</p>
        <NameForm label="Display name" initial={user.name} url="/api/profile" />
      </> : <p role="status">{failed ? 'Could not load your profile. Refresh to try again.' : 'Loading profile…'}</p>}
    </Card>
    <Card className="space-y-4">
      <h2>Workspace</h2>
      {workspace?.role === 'owner'
        ? <NameForm key={workspace.id} label="Workspace name" initial={workspace.name}
            url={'/api/workspaces/' + encodeURIComponent(workspace.id)} onSave={rename} />
        : <p className="wrap-anywhere text-muted-foreground">{workspace
          ? 'Only the owner can rename ' + workspace.name + '.'
          : 'No workspace selected.'}</p>}
    </Card>
  </div>
}
