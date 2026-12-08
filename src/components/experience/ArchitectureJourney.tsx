export const serviceChapters = [
  { start: 0, scene: 'journal', name: 'Local journal', title: 'It starts on a laptop.', tech: 'Tauri · Rust · SQLite', detail: 'The desktop tracker saves an activity record in SQLite. When the connection returns, the record travels to the ingestion API.' },
  { start: 0.2, scene: 'partitions', name: 'Event stream', title: 'One record, one partition.', tech: 'Apache Kafka', detail: 'The API publishes the record to Kafka. A consumer reads its partition in order while other consumers work in parallel.' },
  { start: 0.39, scene: 'ingestion', name: 'Ingestion', title: 'Count the activity once.', tech: 'NestJS · Redis · MongoDB', detail: 'A retry delivers a second copy. The consumer checks Redis and writes the accepted record to MongoDB with its batch.' },
  { start: 0.61, scene: 'workers', name: 'Worker pool', title: 'A worker takes the job.', tech: 'BullMQ · Redis · FastAPI', detail: 'BullMQ hands the job to a worker. The classifier returns an activity category while the other workers process their own jobs.' },
  { start: 0.81, scene: 'reporting', name: 'Reporting', title: 'Time becomes a report.', tech: 'Reporting API · Next.js', detail: 'The reporting cache refreshes. The team can now see where the day went, grouped by team and project.' },
] as const

export default function ArchitectureJourney({ active }: { active: number }) {
  return (
    <div id="architecture" className="interior-story" aria-label="Inside the TrackHRS platform" data-active={active} aria-hidden={active < 0}>
      {serviceChapters.map((chapter, i) => (
        <article key={chapter.scene} className="interior-note" data-architecture-step={chapter.scene} hidden={active !== i}>
          <p className="interior-context">
            TrackHRS <span aria-hidden="true">/</span> {chapter.name}
          </p>
          <h3>{chapter.title}</h3>
          <p className="interior-detail">{chapter.detail}</p>
          <p className="interior-tech">{chapter.tech}</p>
        </article>
      ))}
    </div>
  )
}
