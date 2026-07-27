export const SPINNER_MESSAGES = [
  "consulting the council of wise engineers...",
  "seeking the path of least technical debt...",
  "allowing reason to prevail...",
  "reviewing the scrolls...",
  "gathering arguments worthy of presentation...",
  "asking the elders what they'd probably Google...",
  "balancing confidence with evidence...",
  "preparing a respectable explanation...",
  "summoning centuries of collective procrastination...",
  "debating the committee of inner critics...",
  "waiting for wisdom to finish compiling...",
  "choosing diplomacy over honesty...",
  "drafting something history won't laugh at...",
  "translating confusion into confidence...",
  "bringing order to enthusiastic chaos...",
];

export function getRandomMessage(): string {
    const i = Math.floor(Math.random() * SPINNER_MESSAGES.length);
    return SPINNER_MESSAGES[i];
}