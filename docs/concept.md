# waggle - agentic observability with honeycomb mcp

how do we visualize and understand the work that agents are doing across a team, or an organization? ai gives us a lot of pretty interesting new ways to explore this space. waggle is one such exploration - a webapp-based visualizer that visualizes agents as actors in a 2d plane, with live-scrolling feeds of issues, deploys, agents, pull requests, etc. each agent is represented by an actor (a techno-bee) in the space, and its routines are visualized in a honeycomb-themed space (a techno-hive?). 

something to think about is this blog - https://factory.strongdm.ai/

## constraints/scoping

- we can assume that all of the agents will be claude code instances (https://code.claude.com/docs/en/monitoring-usage.md for telemetry emitted by cc)
- we'll limit ourself to agent telemetry, github issues + prs as data sources
- concept-art.png has a rough mockup of what it could look like?
- we should restrict ourselves to just nodejs/typescript for all services
- we should make agents pass messages in just one way; through markdown files on shared storage (some sort of blob store)
- we should use sprites (https://docs.sprites.dev/working-with-sprites.md) as our remote agent environment

## complications/questions?

- for this to be interesting the agents all kinda need to be working on a big project.
- we'll need some sort of blob storage and deployment environment, as well as CI/CD thru github actions. (or if there's something else that'd work, that's fine?)

### orchestration

sprites are on-demand linux vms with persistent storage. there's a cli available to create them, so rather than complex code, we can just use some simple scripts + skills to spin up new sprites.

sprites can be created and run using sprite exec -s <name> <command> so we should be able to have the orchestration instance have a skill that tells it how to delegate tasks and create new agents in their own sprites.

question for us to investigate as we prototype - we'll need to kinda double-manage coordination. if we use claude in one-shot mode, it should block the sprite exec command until its complete. thats probably fine as a sentinel to the orchestrator; it uses the task tool to exec a prompt about what the thing should do. what i dont really know what we should handle is how to handle agents picking up stuff on their own, like PRs? maybe we shouldn't worry about that and just have one orchestrator, or maybe orchestrators should spawn sub-orchestrators?

### agent loop

each agent should have a single task and a pretty straightforward loop; take the input, work until you've met acceptance criteria, etc. we can have a skill doc for workers that require them to use stuff like https://simonwillison.net/2026/Feb/10/showboat-and-rodney/ to show their work.

each agent invocation should basically be an instruction based on the agent type; eg

<preamble>
  you are a <agent type> agent. your job is to accomplish <task>. find a full description at <file_reference_path>.
</preamble>
<environment_info>
    github repo url, etc
</environment_info>

something like that? 

### agent coordination and messaging

the orchestrator knows an agent is running because `sprite exec` blocks until completion.

oh, one thing we should try doing - check to see how you set up agent teams, maybe there's a way to re-use the same logic/skills but with sprite exec.

anyway - what if we FUSE mount a blob store onto each sprite then we can just use local paths into that?

### agent monitoring environment

this needs to be a separate sprite that has its own long-running agent. this agent will need honeycomb tools, etc. i think this agent can probably be another long-running claude code instance that the orchestrator spawns.

the monitoring environment can run on the same instance as its agent, i guess

the monitoring environment needs like three things - static context (eg, source of truth about what's happening based on the presence of verifiable things like agent existence, prs/issues, whatever) -- charts/graphs that are created by the agent (or populated by the agent running a honeycomb query then passing the query id into a visualization that hydrates from the honeycomb query data api), and some joy (the whimsical cyber bees, etc.)

this can be a typescript app
