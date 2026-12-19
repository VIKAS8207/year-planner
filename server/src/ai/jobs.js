import { randomUUID } from 'node:crypto';

const MAX_JOBS = 100;
const JOB_TTL_MS = 30 * 60_000;
const jobs = new Map();

export function pruneJobs(now = Date.now()) {
  for (const [id, job] of jobs) {
    if (job.status !== 'running' && now - job.updatedAt >= JOB_TTL_MS) jobs.delete(id);
  }
  while (jobs.size > MAX_JOBS) {
    const oldest = [...jobs.entries()].find(([, j]) => j.status !== 'running');
    if (!oldest) break;
    jobs.delete(oldest[0]);
  }
}

export function startJob(fn) {
  pruneJobs();
  const job = { id: randomUUID(), status: 'running', done: 0, total: 1, message: 'Starting…', updatedAt: Date.now() };
  jobs.set(job.id, job);
  fn((p) => Object.assign(job, p, { updatedAt: Date.now() }))
    .then((result) => Object.assign(job, { status: 'done', done: job.total, message: 'Done', result, updatedAt: Date.now() }))
    .catch((e) => Object.assign(job, { status: 'error', error: e.message, errorStatus: e.status || 500, updatedAt: Date.now() }));
  return job;
}
export const getJob = (id) => jobs.get(id);
