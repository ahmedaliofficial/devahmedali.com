import ArchitectureExperience from '@/components/experience/ArchitectureExperience'
import ExperienceHero from '@/components/experience/ExperienceHero'
import ExperienceMotion from '@/components/experience/ExperienceMotion'
import ProjectJourney from '@/components/experience/ProjectJourney'
import StudioReel from '@/components/experience/StudioReel'
import Arrow from '@/components/ui/Arrow'
import { DEFAULT_PAGE_TITLE } from '@/config/constants'
import { site } from '@/content/site'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: { absolute: DEFAULT_PAGE_TITLE },
  description: site.seo.description,
  alternates: { canonical: '/' },
}

const services = [
  { label: 'Websites & digital experiences', slug: 'websites' },
  { label: 'Web, mobile & desktop products', slug: 'saas-mvp' },
  { label: 'AI agents & integrations', slug: 'ai-agents' },
  { label: 'Architecture & engineering', slug: 'product-rescue' },
]

export default function Page() {
  return (
    <ExperienceMotion>
      <ExperienceHero />
      <StudioReel />
      <ProjectJourney />
      <section className="film-practice" id="capabilities" aria-labelledby="practice-heading">
        <svg className="practice-trace" aria-hidden="true" viewBox="0 0 1000 640" preserveAspectRatio="none">
          <defs>
            <linearGradient id="practice-ink-color" x2="0" y2="1">
              <stop stopColor="#306e79" stopOpacity="0" />
              <stop offset=".12" stopColor="#306e79" />
              <stop offset=".74" stopColor="#484e9a" />
              <stop offset="1" stopColor="#161823" />
            </linearGradient>
          </defs>
          <path pathLength="1" stroke="url(#practice-ink-color)" d="M460 0 C460 31 776 24 900 48 C989 65 974 150 974 310 C974 410 976 496 968 536 C958 602 530 571 500 640" />
        </svg>
        <div className="exp-reveal">
          <h2 id="practice-heading">Build with me.</h2>
          <p>Bring a brief or a problem you want to solve. We’ll map the essentials, test a working prototype, and refine it together through launch.</p>
          <Link href="/about" className="exp-text-link">
            How I work <Arrow diagonal />
          </Link>
        </div>
        <ul aria-label="Services">
          {services.map((service) => (
            <li key={service.slug} className="exp-reveal">
              <Link href={'/services?service=' + service.slug + '#service-detail'}>
                {service.label}
                <Arrow diagonal />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <ArchitectureExperience />
    </ExperienceMotion>
  )
}
