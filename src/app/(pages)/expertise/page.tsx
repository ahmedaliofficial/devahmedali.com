import ContactCta from '@/components/ContactCta'
import ScrollSculptureHero from '@/components/experience/ScrollSculptureHero'
import StatsBand from '@/components/portfolio/StatsBand'
import RollUpButton from '@/components/ui/RollUpButton'
import { PERSON_ID, site, WEBSITE_ID } from '@/content/site'
import { headlineStats } from '@/content/skills'
import { expertisePath, getAllExpertise, type ExpertiseMeta } from '@/lib/expertise'
import { breadcrumbJsonLd, jsonLd } from '@/lib/schema'
import { Icon } from '@iconify/react'
import type { Metadata } from 'next'
import Link from 'next/link'

const EXPERTISE_DESCRIPTION = 'Software architect and engineer in Karachi, Pakistan, remote for US, UK and EU teams. One article per role: architecture, backend, full stack, AI and leadership.'

export const metadata: Metadata = {
  title: 'Expertise: Architect & Engineer in Pakistan',
  description: EXPERTISE_DESCRIPTION,
  alternates: { canonical: '/expertise' },
  keywords: [...site.seo.keywords, ...getAllExpertise().flatMap((entry) => entry.keywords)],
  openGraph: {
    type: 'website',
    title: 'Expertise, role by role',
    description: EXPERTISE_DESCRIPTION,
    url: '/expertise',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Expertise, role by role',
    description: EXPERTISE_DESCRIPTION,
  },
}

const overlap = [
  {
    icon: 'lucide:map-pin',
    title: `Based in ${site.location.label}`,
    description: `${site.location.utcOffset}. My working day runs late enough to meet the UK and US East Coast live, and the rest happens asynchronously.`,
  },
  {
    icon: 'lucide:clock',
    title: 'Overlap that actually works',
    description: 'The whole UK working day. The US East Coast morning. Most of the European day. Enough live time for decisions, and written work for the rest.',
  },
  {
    icon: 'lucide:file-text',
    title: 'Written by default',
    description: 'Design documents, decision records, recorded walkthroughs and asynchronous review. Distributed teams get better documentation out of me than co-located ones ever did.',
  },
]

const ExpertiseCard = ({ entry, index }: { entry: ExpertiseMeta; index: number }) => (
  <Link href={expertisePath(entry.slug)} data-motion-card={entry.slug} className="expertise-index-card">
    <div className="expertise-card-topline">
      <span>
        {String(index + 1).padStart(2, '0')} / {entry.eyebrow}
      </span>
      <Icon icon={entry.icon} />
    </div>
    <h3>{entry.role}</h3>
    <p>{entry.description}</p>
    <span className="expertise-card-read">
      <span>
        {entry.kind === 'technology' ? 'Explore the stack' : 'Explore the role'} <small>{entry.readingTime} min read</small>
      </span>
      <Icon icon="lucide:arrow-up-right" />
    </span>
  </Link>
)

const Page = () => {
  const entries = getAllExpertise()
  const roles = entries.filter((entry) => entry.kind === 'role')
  const technologies = entries.filter((entry) => entry.kind === 'technology')

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${site.url}/expertise`,
    name: 'Expertise, role by role',
    description: EXPERTISE_DESCRIPTION,
    url: `${site.url}/expertise`,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': PERSON_ID },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: entries.map((entry, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: entry.role,
        url: `${site.url}${expertisePath(entry.slug)}`,
      })),
    },
  }

  const crumbsJsonLd = breadcrumbJsonLd([
    { name: 'Home', path: '' },
    { name: 'Expertise', path: '/expertise' },
  ])

  return (
    <div className="studio-expertise-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(collectionJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(crumbsJsonLd) }} />

      <ScrollSculptureHero variant="expertise" nextId="expertise-roles" className="expertise-scroll-hero">
        <div className="editorial-sculpture-copy">
          <p className="studio-page-kicker">
            <span aria-hidden="true" /> Expertise
          </p>
          <h1 className="studio-page-title">
            What I do,
            <br />
            <em>role by role.</em>
          </h1>
          <p className="studio-expertise-description">
            One article for each role I work in, written about the work itself: the decisions, the systems and the numbers behind them. I&apos;m a software architect and engineer based in {site.location.label}, working remotely with teams in the{' '}
            {site.remoteMarkets.slice(0, -1).join(', ')} and {site.remoteMarkets[site.remoteMarkets.length - 1]}.
          </p>
          <div className="editorial-sculpture-actions">
            <RollUpButton href="/work" label="See the case studies" variant="dark" icon="lucide:arrow-right" />
            <RollUpButton href="/contact" label="Start a conversation" variant="outline" />
          </div>
        </div>
      </ScrollSculptureHero>

      <section id="expertise-roles" data-motion-section="expertise-roles" className="expertise-index-section">
        <div className="container">
          <div className="editorial-section-heading" data-motion-heading>
            <div>
              <p className="editorial-section-kicker">01 / The roles</p>
              <h2>
                Different perspectives.
                <br />
                <em>One engineer.</em>
              </h2>
            </div>
            <p>The same systems, described from the seat I was sitting in when I built them. Start with the one closest to what you need.</p>
          </div>
          <div className="expertise-role-grid">
            {roles.map((entry, index) => (
              <ExpertiseCard key={entry.slug} entry={entry} index={index} />
            ))}
          </div>
        </div>
      </section>

      {technologies.length > 0 && (
        <section data-motion-section="expertise-technologies" className="expertise-technology-section">
          <div className="container">
            <div className="editorial-section-heading" data-motion-heading>
              <div>
                <p className="editorial-section-kicker">02 / The tools</p>
                <h2>
                  The stacks
                  <br />
                  <em>behind the work.</em>
                </h2>
              </div>
              <p>Deeper notes on the technologies I am most often brought in for, and when each is the right choice.</p>
            </div>
            <div className="expertise-technology-grid">
              {technologies.map((entry, index) => (
                <ExpertiseCard key={entry.slug} entry={entry} index={index} />
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="remote" data-motion-section="expertise-remote" className="expertise-remote-section">
        <div className="container">
          <div className="editorial-section-heading" data-motion-heading>
            <div>
              <p className="editorial-section-kicker">03 / Working together</p>
              <h2>
                Good work.
                <br />
                <em>Across time zones.</em>
              </h2>
            </div>
            <p>Based in {site.location.label}, working with teams in the United States, the United Kingdom and Europe. Here is how the time difference actually plays out.</p>
          </div>
          <div className="expertise-remote-grid">
            {overlap.map((item) => (
              <div key={item.title} data-motion-card className="expertise-remote-note">
                <Icon icon={item.icon} />
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
          <p className="expertise-engagement-note">
            Engagements range from a single consultation call to an architecture audit, a scoped delivery, or joining a team long term as an architect or engineering lead. The{' '}
            <Link href="/services" className="text-default-900 font-medium underline decoration-2 underline-offset-4 transition-opacity hover:opacity-70">
              services page
            </Link>{' '}
            describes each model.
          </p>
        </div>
      </section>

      <section data-motion-section="expertise-stats" className="expertise-stats-section">
        <div className="container">
          <div className="border-default-200 border-t pt-10">
            <StatsBand stats={headlineStats} columns={4} />
          </div>
        </div>
      </section>

      <ContactCta heading="Not sure which role you need?" description="Describe the system and the problem. I'll tell you which hat I'd wear and what I'd do first." />
    </div>
  )
}

export default Page
