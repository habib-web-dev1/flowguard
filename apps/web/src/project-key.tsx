import { useEffect, useRef, useState } from 'react'
import type { KeyChange, KeyStatus, Project } from '@flowguard/shared'
import { Button } from './components/ui/button'

type Action = KeyChange['action']

export function ProjectKey({ project, base, close }: { project: Project, base: string, close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [status, setStatus] = useState<KeyStatus>()
  const [confirm, setConfirm] = useState<Action>()
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const url = base + '/' + project.id + '/key'

  useEffect(() => {
    const controller = new AbortController()
    const element = dialog.current!
    element.showModal()
    const hide = () => element.close()
    window.addEventListener('pagehide', hide)
    void fetch(url, { cache: 'no-store', signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error()
      setStatus(await response.json())
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => {
      controller.abort()
      window.removeEventListener('pagehide', hide)
    }
  }, [url])

  async function change(action: Action) {
    if (!status || busy) return
    setBusy(true)
    try {
      const response = await fetch(url, {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, version: status.version }),
      })
      if (!response.ok) throw new Error()
      const result = await response.json()
      setSecret(result.key ?? '')
      setStatus({ active: result.active, version: result.version })
      setConfirm(undefined)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="key-title" onClose={close}
    onCancel={e => { if (busy) e.preventDefault() }}
    className="m-auto w-[calc(100%-2rem)] max-w-md space-y-4 rounded-xl border bg-card p-6 text-foreground shadow-xl backdrop:bg-black/50">
    <h2 id="key-title" className="wrap-anywhere">Ingestion key · {project.name}</h2>
    <p className="text-sm text-muted-foreground">Keep this key in your server’s secret store. Never include it in browser code or logs.</p>
    {failed ? <p role="alert">Could not confirm key status. Reopen this dialog to check. Rotate the key if you lost the secret.</p>
      : secret ? <>
        <p role="status">Save this key now. You cannot view it again after closing.</p>
        <code tabIndex={0} className="block select-all rounded-md bg-muted p-3 text-sm break-all">{secret}</code>
      </> : !status ? <p role="status">Checking key status…</p>
        : confirm ? <>
          <p>{confirm === 'rotate' ? 'Rotate this key?' : 'Revoke this key?'} The current key will stop working immediately.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => change(confirm)}>{confirm === 'rotate' ? 'Confirm rotation' : 'Confirm revocation'}</Button>
            <Button disabled={busy} variant="outline" onClick={() => setConfirm(undefined)}>Cancel</Button>
          </div>
        </> : status.active ? <>
          <p role="status">Active key</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setConfirm('rotate')}>Rotate key</Button>
            <Button variant="outline" onClick={() => setConfirm('revoke')}>Revoke key</Button>
          </div>
        </> : <>
          <p role="status">{status.version ? 'Key revoked.' : 'No key issued yet.'}</p>
          <Button disabled={busy} onClick={() => change('issue')}>Generate key</Button>
        </>}
    <Button variant="outline" disabled={busy} onClick={() => dialog.current?.close()}>Close</Button>
  </dialog>
}
