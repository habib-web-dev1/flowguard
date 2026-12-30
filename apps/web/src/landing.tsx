import { Integration } from './integration'
import {
  Activity, ArrowDown, BellRing, Check, CircleAlert, Clock3, CreditCard,
  Menu, Moon, PackageCheck, ShieldCheck, Sun,
} from 'lucide-react'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'

const events = [
  { time: '10:00', icon: CreditCard, title: 'Payment received',
    detail: 'The store sent payment.success for order demo-101.' },
  { time: '10:05', icon: Clock3, title: 'Confirmation overdue',
    detail: 'The five-minute window closed without an order.confirmed event.' },
  { time: '10:07', icon: BellRing, title: 'Incident opened',
    detail: 'The next scheduled check detected the delay and alerted the store owner.' },
  { time: '10:09', icon: PackageCheck, title: 'Late confirmation received',
    detail: 'The store sent order.confirmed for the same order.' },
  { time: '10:11', icon: Check, title: 'Incident resolved',
    detail: 'The owner verified the order and marked the incident resolved.' },
]

function Workflow() {
  return (
    <div aria-hidden="true" className="workflow relative mx-auto w-full max-w-lg">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 500 360" fill="none">
        <path d="M0 76H372Q402 76 402 106V180" stroke="currentColor" strokeWidth="2" />
        <path d="M500 180H128Q98 180 98 210V284H500" stroke="currentColor"
          strokeWidth="2" strokeDasharray="5 6" />
        <circle cx="402" cy="125" r="5" fill="currentColor" />
        <circle cx="98" cy="236" r="5" fill="currentColor" />
      </svg>
      <div className="flow-node left-[9%] top-[21%]">
        <CreditCard /> payment.success <Check className="ml-auto text-primary" />
      </div>
      <div className="flow-node right-[6%] top-1/2 border-dashed border-input">
        <Clock3 /> order.confirmed <span className="ml-auto text-muted-foreground">5m</span>
      </div>
      <div className="flow-node left-[9%] top-[79%] border-orange-300 dark:border-orange-800">
        <CircleAlert className="text-orange-700 dark:text-orange-300" />
        Incident opened <BellRing className="ml-auto text-orange-700 dark:text-orange-300" />
      </div>
    </div>
  )
}

function Timeline() {
  return (
    <section id="timeline" tabIndex={-1} aria-labelledby="timeline-title" className="scroll-mt-6 pb-20">
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-6 sm:px-9">
          <h2 id="timeline-title" className="text-2xl">Sample incident timeline</h2>
          <span className="font-mono text-sm text-muted-foreground">Order #demo-101</span>
        </div>
        <ol className="px-5 py-8 sm:px-9">
          {events.map(({ time, icon: Icon, title, detail }) => (
            <li key={time} className="group flex gap-3 sm:gap-6">
              <time className="pt-2 font-mono text-sm text-muted-foreground">{time}</time>
              <div className="flex flex-col items-center">
                <span className={Icon === BellRing
                  ? 'rounded-full bg-orange-100 p-2.5 text-orange-800'
                  : 'rounded-full bg-primary/10 p-2.5 text-primary'}>
                  <Icon size={18} />
                </span>
                <div className="w-px grow bg-border group-last:hidden" />
              </div>
              <div className="pt-1.5 pb-8 group-last:pb-0">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-6 wrap-anywhere text-muted-foreground">{detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  )
}

function NavigationLinks() {
  return (
    <>
      <a href="#overview" className="hover:text-primary">Overview</a>
      <a href="#timeline" className="hover:text-primary">Timeline</a>
      <a href="#integration" className="hover:text-primary">Integration</a>
      <a href="/account" className="font-semibold text-primary">Sign in</a>
    </>
  )
}

export function Landing({ dark, toggle }: { dark: boolean, toggle: () => void }) {
  return (
    <div id="overview" tabIndex={-1} className="mx-auto max-w-6xl px-5 sm:px-10">
      <header className="flex items-center gap-4 border-b py-4 sm:gap-8">
        <a href="#overview" className="mr-auto flex items-center gap-2 text-xl font-bold tracking-tight">
          <ShieldCheck className="text-primary" size={30} />FlowGuard
        </a>
        <nav aria-label="Main" className="hidden gap-7 text-sm font-medium md:flex">
          <NavigationLinks />
        </nav>
        <Button size="icon" variant="outline" aria-label="Dark mode" aria-pressed={dark}
          onClick={toggle} className="border-border bg-transparent">
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </Button>
        <Button size="icon" variant="outline" aria-label="Navigation menu"
          popoverTarget="mobile-nav" className="border-border bg-transparent md:hidden">
          <Menu size={20} />
        </Button>
        <nav id="mobile-nav" aria-label="Mobile" popover="auto"
          className="fixed inset-auto top-17 right-5 m-0 w-56 rounded-xl border bg-card p-2 text-foreground shadow-lg md:hidden"
          onClick={(event) => {
            if (event.target instanceof HTMLAnchorElement) event.currentTarget.hidePopover()
          }}>
          <div className="flex flex-col text-sm font-medium [&_a]:rounded-md [&_a]:px-4 [&_a]:py-3.5 [&_a:hover]:bg-muted">
            <NavigationLinks />
          </div>
        </nav>
      </header>
      <main>
        <section className="grid items-center gap-8 py-14 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold tracking-[0.15em] text-primary uppercase">
              <Activity size={18} /> Workflow monitoring
            </p>
            <h1 className="mt-5 text-[clamp(2.35rem,5vw,4rem)] leading-[1.06] tracking-[-0.055em]">
              Catch missing<br /><span className="text-primary">workflow steps.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg leading-8 text-muted-foreground">
              FlowGuard is designed to alert you when an expected step is overdue.
              See what happens when a payment succeeds but the order confirmation is late.
            </p>
            <Button asChild className="mt-8 h-12 gap-3 px-6">
              <a href="#timeline">View sample timeline <ArrowDown size={18} /></a>
            </Button>
          </div>
          <Workflow />
        </section>
        <Timeline />
        <Integration />
      </main>
      <footer className="flex flex-wrap justify-between gap-5 border-t py-8 text-sm">
        <span className="font-semibold">FlowGuard</span>
        <nav aria-label="Footer" className="flex flex-wrap gap-5 text-muted-foreground">
          <a className="hover:text-primary" href="#overview">Overview</a>
          <a className="hover:text-primary" href="#timeline">Sample timeline</a>
          <a className="hover:text-primary" href="#integration">Integration</a>
        </nav>
      </footer>
    </div>
  )
}
