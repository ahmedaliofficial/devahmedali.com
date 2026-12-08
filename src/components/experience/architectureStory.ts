/** How a production system absorbs growth, told as the systems I design and run. */
export const architectureChapters = [
  {
    id: 'traffic',
    label: 'Traffic',
    object: 'Web & mobile clients',
    title: 'Every action becomes a request.',
    detail: 'Web and mobile clients send requests and events. As usage grows, traffic arrives from more devices at once, and the system has to absorb the peak without slowing down.',
    technology: 'Web · Mobile · REST / gRPC',
  },
  {
    id: 'balance',
    label: 'Balance',
    object: 'Load balancer',
    title: 'Spread the load across instances.',
    detail: 'An Nginx gateway takes every request and distributes it across API instances. With only two instances behind it, each one runs hot, and that is the signal to scale.',
    technology: 'Nginx · API gateway · Health checks',
  },
  {
    id: 'scale',
    label: 'Scale out',
    object: 'Autoscaling API pods',
    title: 'More demand. More instances.',
    detail: 'When CPU climbs, Kubernetes adds identical pods horizontally. Because each instance is stateless, new pods take traffic straight away and average load falls back to a healthy level.',
    technology: 'Kubernetes HPA · Docker · NestJS / Go',
  },
  {
    id: 'stream',
    label: 'Stream',
    object: 'Kafka & consumer group',
    title: 'Decouple the work with an event stream.',
    detail: 'APIs publish events to a partitioned Kafka topic and respond right away. As workers join the consumer group, partitions rebalance across them and the backlog drains.',
    technology: 'Apache Kafka · Partitions · Consumer groups',
  },
  {
    id: 'state',
    label: 'State',
    object: 'Cache & database tier',
    title: 'Fast reads. Durable writes.',
    detail: 'Reads go to Redis first and fall back to Postgres read replicas. Workers write to the primary, which replicates outward. Cache-first reads cut read latency by over 60% on a FinTech platform.',
    technology: 'Redis · PostgreSQL · Read replicas',
  },
  {
    id: 'live',
    label: 'Live',
    object: 'Realtime delivery',
    title: 'Close the loop in real time.',
    detail: 'Processed results stream back over WebSockets to every connected client and dashboard. The same pattern handles 100K+ events a day in production.',
    technology: 'Socket.io · Live dashboards · 100K+ events/day',
  },
] as const

export function architectureStep(progress: number) {
  return Math.min(architectureChapters.length - 1, Math.floor(Math.max(0, Math.min(1, progress)) * architectureChapters.length))
}
