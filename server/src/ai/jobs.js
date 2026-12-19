import { randomUUID } from 'node:crypto';

const jobs = new Map();
export function startJob(fn) {
  const job = { id: randomUUID(), status: 'running', done: 0, total: 1, message: 'Starting…' };
  jobs.set(job.id, job);
  fn((p) => Object.assign(job, p))
    .then((result) => Object.assign(job, { status: 'done', done: job.total, message: 'Done', result }))
    .catch((e) => Object.assign(job, { status: 'error', error: e.message, errorStatus: e.status || 500 }));
  return job;
}
export const getJob = (id) => jobs.get(id);
