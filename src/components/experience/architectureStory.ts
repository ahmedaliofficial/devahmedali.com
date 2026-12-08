/** An illustrated event-driven architecture, informed by the TrackHRS case study. */
export const architectureChapters = [
  {
    id: 'capture',
    label: 'Capture',
    object: 'Event producer',
    title: 'Every action becomes an event.',
    detail: 'A client records an action and sends it to the API. Local buffering keeps the event safe when the connection drops.',
    technology: 'Client · API · Local buffer',
  },
  {
    id: 'route',
    label: 'Stream',
    object: 'Event broker',
    title: 'Let services work independently.',
    detail: 'An event stream connects producers and consumers. Services receive the events they need without waiting on each other.',
    technology: 'Kafka · Event-driven services',
  },
  {
    id: 'store',
    label: 'State',
    object: 'Shared data layer',
    title: 'Share state across the system.',
    detail: 'A shared data layer stores accepted events. Cache and duplicate checks coordinate work across service instances.',
    technology: 'Redis · Durable storage',
  },
  {
    id: 'process',
    label: 'Scale',
    object: 'Worker replicas',
    title: 'More demand. More workers.',
    detail: 'Add worker instances horizontally. A shared queue distributes jobs across them, while each worker processes its own task.',
    technology: 'Horizontal scaling · Distributed workers',
  },
  {
    id: 'deliver',
    label: 'Live',
    object: 'Live product view',
    title: 'Bring the result back to the user.',
    detail: 'Processed events trigger fresh reporting data. The interface reflects new activity as the system continues working.',
    technology: 'Event updates · Reporting API',
  },
] as const

export function architectureStep(progress: number) {
  return Math.min(architectureChapters.length - 1, Math.floor(Math.max(0, Math.min(1, progress)) * architectureChapters.length))
}
