import AboutExperience from '@/components/experience/AboutExperience'
import Arrow from '@/components/ui/Arrow'
import { PERSON_ID, site, WEBSITE_ID } from '@/content/site'
import { jsonLd } from '@/lib/schema'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

const ABOUT_DESCRIPTION = `Meet Ahmed Ali, a software architect and engineering lead with ${site.experience.words} of experience building products across FinTech, AI and SaaS.`

export const metadata: Metadata = {
  title: 'About',
  description: ABOUT_DESCRIPTION,
  alternates: { canonical: '/about' },
  openGraph: { type: 'profile', title: 'About Ahmed Ali', description: ABOUT_DESCRIPTION, url: '/about' },
  twitter: { card: 'summary_large_image', title: 'About Ahmed Ali', description: ABOUT_DESCRIPTION },
}

const profileJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'ProfilePage',
  '@id': `${site.url}/about`,
  name: `About ${site.name}`,
  description: ABOUT_DESCRIPTION,
  mainEntity: { '@id': PERSON_ID },
  isPartOf: { '@id': WEBSITE_ID },
}

const statement = 'I connect the dots between the experience people see and the systems that make it work.'
const disciplines = [
  { title: 'Product engineering', description: 'Thoughtful interfaces and working software, from the first prototype to the web and desktop products people use every day.', tools: 'React / Next.js / Web & desktop' },
  { title: 'Software architecture', description: 'Services, data and infrastructure designed around the problem. Clear boundaries, practical decisions and room to grow.', tools: 'Go / NestJS / Kafka / Kubernetes' },
  { title: 'AI & connected workflows', description: 'Useful AI that fits the product: agents, integrations and workflows with a clear job to do.', tools: 'Python / Agents / Platform integrations' },
]
const projects = [
  { slug: 'trackhrs', name: 'TrackHRS', role: 'Product engineering across web, desktop and backend.', image: '/images/work/trackhrs-mockup.webp', alt: 'TrackHRS product mockup with demo workspace data' },
  { slug: 'agentx', name: 'AgentX', role: 'Architecture and integrations for an AI app-building workspace.', image: '/images/work/agentx-mockup.webp', alt: 'AgentX workspace mockup with an AI conversation and application preview' },
  { slug: 'hysab-kytab', name: 'Hysab Kytab', role: 'Backend architecture and distributed financial data systems.', image: '/images/work/hysab-official.webp', alt: 'Official Hysab Kytab product artwork' },
]

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(profileJsonLd) }} />
      <AboutExperience>
        <section id="about-story" className="about-section about-story" aria-labelledby="about-story-heading">
          <p className="about-kicker">A little about the way I think</p>
          <h2 id="about-story-heading" className="about-statement" data-about-statement>
            {statement.split(' ').map((word, index) => (
              <span key={index} data-about-word>
                {word}{' '}
              </span>
            ))}
          </h2>
          <div className="about-story-bottom">
            <p className="about-story-note">
              Independent by choice.
              <br />
              Collaborative by nature.
              <br />
              Working remotely, worldwide.
            </p>
            <div className="about-story-copy" data-motion-card>
              <p>I’m Ahmed, a software architect and engineering lead. For {site.experience.words}, I’ve helped turn ambitious ideas into useful products across SaaS, FinTech and AI.</p>
              <p>I work from the first screen to the services behind it. The goal is software that feels clear to use, makes sense to maintain and solves the right problem.</p>
              <a href={site.socials.linkedin} target="_blank" rel="noreferrer" className="about-text-link">
                More about my background <Arrow diagonal />
              </a>
            </div>
          </div>
          <div className="about-facts">
            <div className="about-fact" data-motion-card>
              <strong>{site.experience.label}</strong>
              <span>Years building software</span>
            </div>
            <div className="about-fact" data-motion-card>
              <strong>End to end.</strong>
              <span>From idea through delivery</span>
            </div>
            <div className="about-fact" data-motion-card>
              <strong>Worldwide.</strong>
              <span>Independent, remote collaboration</span>
            </div>
          </div>
        </section>
        <section id="toolkit" className="about-section about-practice" aria-labelledby="about-practice-heading">
          <p className="about-kicker">Different disciplines. One connected product.</p>
          <div className="about-section-heading" data-motion-card>
            <h2 id="about-practice-heading">
              The whole
              <br />
              picture.
            </h2>
            <p>A good interface and a reliable system belong together. I work across the layers to help the product move forward as a whole.</p>
          </div>
          <div className="about-disciplines">
            {disciplines.map((discipline, index) => (
              <article key={discipline.title} className="about-discipline" data-motion-card>
                <span>0{index + 1}</span>
                <h3>{discipline.title}</h3>
                <div>
                  <p>{discipline.description}</p>
                  <small>{discipline.tools}</small>
                </div>
              </article>
            ))}
          </div>
          <Link href="/expertise" className="about-text-link">
            Explore my technical expertise <Arrow diagonal />
          </Link>
        </section>
        <section className="about-section about-proof" aria-labelledby="about-proof-heading">
          <p className="about-kicker">A few things I’ve helped build</p>
          <div className="about-section-heading" data-motion-card>
            <h2 id="about-proof-heading">
              Real work.
              <br />
              Real context.
            </h2>
            <p>Different products, different challenges. Each project is a closer look at the decisions, systems and contribution behind the work.</p>
          </div>
          <div className="about-proof-list">
            {projects.map((project, index) => (
              <Link key={project.slug} href={`/work/${project.slug}`} className="about-proof-link" data-motion-card>
                <span className="about-proof-index">0{index + 1}</span>
                <div className="about-proof-copy">
                  <h3>{project.name}</h3>
                  <p>{project.role}</p>
                </div>
                <div className="about-proof-image">
                  <Image src={project.image} alt={project.alt} width={480} height={300} sizes="(max-width: 767px) 1px, 22vw" />
                </div>
                <Arrow diagonal />
              </Link>
            ))}
          </div>
        </section>
        <section className="about-section about-next" aria-labelledby="about-next-heading">
          <p className="about-kicker">Good work starts with a conversation</p>
          <h2 id="about-next-heading" data-motion-heading>
            Let’s build
            <br />
            what’s next.
          </h2>
          <div className="about-next-bottom">
            <p data-motion-card>Tell me what you’re building, who it’s for and what needs to happen next. We’ll work out the right starting point together.</p>
            <div className="about-next-actions" data-motion-card>
              <Link href="/contact" className="about-next-primary">
                Start a project <Arrow diagonal />
              </Link>
              <a href={site.socials.calendly} target="_blank" rel="noreferrer" className="about-text-link">
                Book a 30-min call <Arrow diagonal />
              </a>
            </div>
          </div>
        </section>
      </AboutExperience>
    </>
  )
}
