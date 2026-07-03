// Mapeo palanca → modelo de Claude Code. Compartido entre main (validación IPC)
// y renderer (etiquetas de la palanca, vía preload).
const GEARS = {
  '1': { label: 'Haiku 4.5', modelId: 'claude-haiku-4-5', command: '/model claude-haiku-4-5' },
  '2': { label: 'Sonnet 4.6', modelId: 'claude-sonnet-4-6', command: '/model claude-sonnet-4-6' },
  '3': { label: 'Sonnet 5', modelId: 'claude-sonnet-5', command: '/model claude-sonnet-5' },
  '4': { label: 'Opus 4.8', modelId: 'claude-opus-4-8', command: '/model claude-opus-4-8' },
  '5': { label: 'Fable 5', modelId: 'claude-fable-5', command: '/model claude-fable-5' },
  'R': { label: 'Default', modelId: 'default', command: '/model default' },
};

module.exports = { GEARS };
