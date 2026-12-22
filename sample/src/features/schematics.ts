/** Run in a consuming Nest application. */
export const commands = [
  'nest add @usex/nestjs-hatchet',
  ...[
    'workflow payment',
    'task send-email',
    'worker notifications',
    'cron report',
  ].map((s) => 'nest g ' + s + ' -c @usex/nestjs-hatchet'),
];
