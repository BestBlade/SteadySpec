// Host workflow adapter for the shared exploration skill.
// args: { mode?: "status" | "topical", topic?: string, projectRoot?: string }
export const meta = {
  name: 'steadyspec-explore',
  description: 'Explore a software topic or report current work from relevant source',
  phases: [
    { title: 'Context', detail: 'Use the current request and relevant project material' },
    { title: 'Result', detail: 'Report findings and the next useful action' },
  ],
}

const topic = typeof args.topic === 'string' ? args.topic.trim() : ''
const mode = topic ? 'topical' : (args.mode || 'status')
if (!['topical', 'status'].includes(mode)) return { error: 'invalid-mode' }
if (mode === 'topical' && !topic) return { error: 'topic-required' }
const projectRoot = args.projectRoot || '.'

phase('Context')
const result = await agent(
  `Use the installed steadyspec-explore-flow skill for this request.
Project root: ${JSON.stringify(projectRoot)}
Mode: ${mode}
Topic: ${JSON.stringify(topic)}
Use the current conversation and relevant source. For status, inspect active work
in the configured substrate or project service. For a topic, investigate that
topic and explain useful alternatives. Resolve factual questions from source.
Return a concise result and a next action when useful.`,
  {
    label: 'explore',
    phase: 'Context',
    schema: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        findings: { type: 'array', items: { type: 'string' } },
        recommendedNext: { type: 'string' },
      },
      required: ['summary'],
    },
  },
)
if (!result) return { error: 'exploration-unavailable' }
phase('Result')
return { mode, ...result }
