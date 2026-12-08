import Arrow from '@/components/ui/Arrow'
import Image from 'next/image'
import Link from 'next/link'
import ProjectJourneyMotion from './ProjectJourneyMotion'

const projects = [
  {
    slug: 'trackhrs',
    name: 'TrackHRS',
    category: 'SaaS / Web / Desktop',
    description: 'Product engineering across the web workspace, desktop tracker and backend services for projects, clients, time and people.',
    image: '/images/work/trackhrs-mockup.webp',
    alt: 'TrackHRS dashboard and project board presented in an illustrative product mockup with demo data',
    credit: 'Product mockup · Demo workspace',
    width: 1536,
    height: 1024,
  },
  {
    slug: 'agentx',
    name: 'AgentX',
    category: 'AI platform / Product engineering',
    description: 'Software architecture and integrations connecting AI generation with editable code, live previews and publishing.',
    image: '/images/work/agentx-mockup.webp',
    alt: 'Illustrative AgentX desktop mockup showing an AI app-building workspace and a generated website preview',
    credit: 'Product mockup · Based on product documentation',
    width: 1536,
    height: 1024,
  },
  {
    slug: 'hysab-kytab',
    name: 'Hysab Kytab',
    category: 'FinTech / Distributed systems',
    description: 'Backend architecture and distributed systems connecting financial data with budgeting, spending insights and savings tools.',
    image: '/images/work/hysab-official.webp',
    alt: 'Official Hysab Kytab artwork showing mobile budgeting, spending and transaction tools',
    credit: 'Official Hysab Kytab artwork · Backend contribution',
    width: 1200,
    height: 1504,
  },
] as const

/** Project content is server rendered; the wrapper adds an optional scroll sequence. */
export default function ProjectJourney() {
  return (
    <section id="selected-work" className="pj-section" aria-labelledby="work-heading">
      <svg className="pj-ink" aria-hidden="true" focusable="false" viewBox="0 0 1440 3000" preserveAspectRatio="none">
        <defs>
          <linearGradient id="project-ink-color" x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#3546ec" />
            <stop offset=".38" stopColor="#5161d6" />
            <stop offset=".6" stopColor="#9290ef" />
            <stop offset=".84" stopColor="#568fac" />
            <stop offset="1" stopColor="#306e79" />
          </linearGradient>
        </defs>
        <path className="pj-ink-track" pathLength="1" fill="none" stroke="url(#project-ink-color)" />
      </svg>
      <div className="pj-heading exp-section">
        <div className="pj-heading-row exp-reveal">
          <h2 id="work-heading">Selected work</h2>
          <Link href="/work" className="exp-text-link">
            All work <Arrow diagonal />
          </Link>
        </div>
      </div>

      <ProjectJourneyMotion>
        <div className="pj-track" data-project-track>
          <div className="pj-stage">
            <div className="pj-panels">
              {projects.map((project, index) => (
                <article key={project.slug} id={`project-${project.slug}`} className={`pj-panel pj-panel-${project.slug}`} data-project-panel aria-labelledby={`project-title-${project.slug}`}>
                  <div className="pj-panel-inner">
                    <div className="pj-copy">
                      <p className="pj-category">
                        <span>0{index + 1}</span>
                        {project.category}
                      </p>
                      <div className="pj-title-mask">
                        <h3 id={`project-title-${project.slug}`}>
                          {project.slug === 'hysab-kytab' ? (
                            <>
                              Hysab
                              <br /> Kytab.
                            </>
                          ) : (
                            project.name
                          )}
                        </h3>
                      </div>
                      <p className="pj-description">{project.description}</p>
                      <Link href={`/work/${project.slug}`} className="pj-case-link" aria-label={`Explore the ${project.name} case study`}>
                        Inside the project{' '}
                        <span>
                          <Arrow diagonal />
                        </span>
                      </Link>
                    </div>
                    <figure className="pj-art">
                      <div className="pj-image-link">
                        <Image src={project.image} alt={project.alt} width={project.width} height={project.height} sizes="(max-width: 720px) 110vw, 65vw" />
                      </div>
                      <figcaption>{project.credit}</figcaption>
                    </figure>
                  </div>
                </article>
              ))}
            </div>

            <nav className="pj-navigation" aria-label="Select a project">
              <div className="pj-chapter-links">
                {projects.map((project, index) => (
                  <a href={`#project-${project.slug}`} key={project.slug} data-project-jump={index} aria-controls={`project-${project.slug}`}>
                    <span>0{index + 1}</span>
                    {project.name}
                    <i aria-hidden="true" />
                  </a>
                ))}
              </div>
              <a className="pj-skip" href="#capabilities" aria-label="Skip project chapters">
                Skip projects <span aria-hidden="true">↓</span>
              </a>
            </nav>
          </div>
        </div>
      </ProjectJourneyMotion>
    </section>
  )
}
