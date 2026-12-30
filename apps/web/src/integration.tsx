import { useState } from 'react'
import { Check, CodeXml, Copy } from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'

const sample = `await flowguard.track({
  eventId: 'pay-demo-101',
  name: 'payment.success',
  referenceId: 'demo-101',
  timestamp: '2026-12-30T10:00:00Z',
})`

export function Integration() {
  const [result, setResult] = useState<'idle' | 'copied' | 'manual'>('idle')

  async function copySample() {
    try {
      await navigator.clipboard.writeText(sample)
      setResult('copied')
    } catch {
      setResult('manual')
    }
  }

  return (
    <section id="integration" aria-labelledby="integration-title" tabIndex={-1}
      className="grid scroll-mt-6 items-center gap-8 pb-20 lg:grid-cols-2 lg:gap-16">
      <div>
        <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-primary uppercase">
          <CodeXml size={18} /> Planned integration
        </p>
        <h2 id="integration-title" className="mt-4 text-3xl">Track a checkout</h2>
        <p className="mt-4 leading-7 text-muted-foreground">
          After payment succeeds, your server would send the order reference with the event.
          The Node.js SDK and live monitoring are planned. This example uses sample data.
        </p>
        <h3 className="mt-6 font-semibold">What if confirmation never arrives?</h3>
        <p className="mt-2 leading-7 text-muted-foreground">
          If the store sends no <code>order.confirmed</code> for <code>demo-101</code> within
          five minutes, the first scheduled check after the deadline would open one incident
          and alert the owner. Later checks would keep that same incident open.
        </p>
      </div>
      <Card className="min-w-0 overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <span className="font-mono text-sm">checkout.ts</span>
          <Button variant="outline" onClick={copySample}>
            {result === 'copied' ? <Check size={16} /> : <Copy size={16} />}
            <span aria-live="polite">{result === 'copied' ? 'Copied' : 'Copy code'}</span>
          </Button>
        </div>
        <pre className="bg-slate-950 p-5 text-sm leading-7 whitespace-pre-wrap wrap-anywhere text-teal-100">
          <code>{sample}</code>
        </pre>
        {result === 'manual' && (
          <p role="status" className="p-4 text-sm">Select the code above and copy it manually.</p>
        )}
      </Card>
    </section>
  )
}
