export interface ProjectMetric {
    label: string;
    value: string;
}

export interface RelatedLink {
    label: string;
    href: string;
    external?: boolean;
}

export interface FlagshipProject {
    slug: string;
    title: string;
    status: "active" | "running" | "in progress";
    updated: string;
    summary: string;
    indexStatusNote: string;
    lead: string;
    repoUrl: string;
    featuredOnHome: boolean;
    priority: "primary" | "lower";
    what: string[];
    why: string[];
    whereAt: string[];
    metrics?: ProjectMetric[];
    relatedLinks?: RelatedLink[];
}

export interface SmallProject {
    title: string;
    summary: string;
    repoUrl: string;
}

export const flagshipProjects: FlagshipProject[] = [
    {
        slug: "litmus",
        title: "Litmus",
        status: "active",
        updated: "Dec 2026",
        summary:
            "A PR review tool that backs comments with execution proof instead of guessing from a diff.",
        indexStatusNote:
            "Core verification engines, adversarial skeptic, and offline eval suite working for TypeScript; actively tuning real-repo replays.",
        lead: "A pull-request review harness that runs deterministic checks first and makes an adversarial skeptic cross-examine everything else.",
        repoUrl: "https://github.com/VatsalP117/litmus",
        featuredOnHome: true,
        priority: "primary",
        what: [
            "Litmus pairs five deterministic checks with an adversarial LLM skeptic so review comments have actual evidence behind them instead of guesswork from reading a diff.",
            "On a pull request, it mines sibling AST patterns to flag missing conventions, speculatively merges against other open PRs inside temporary git worktrees to catch clean-merge type breakages, runs diff-scoped mutation testing to expose weak tests, fuzzes changed exported functions across base and head for crashes or NaN regressions, and flags weakened assertions or hallucinated API options.",
            "Every finding gets a hard-enforced evidence grade (PROVEN, OBSERVED, or INFERRED), and output is capped at five comments per review. Only deterministic execution can stamp PROVEN. The bounded LLM review pass is forced to INFERRED and only gets posted if the skeptic fails to refute it.",
        ],
        why: [
            "Most AI code reviewers read a diff once and leave confident-sounding guesses that waste time. I wanted to see what happens when you treat automated review as a verification problem first, and only ask a model to weigh in where deterministic checks cannot.",
            "With coding agents writing more of our diffs now, the real bottleneck is making sure a change actually holds up, and that tests weren't quietly weakened just to get CI green.",
        ],
        whereAt: [
            "All five deterministic analyzers, the bounded LLM pass, the adversarial skeptic, @litmus fix (which only suggests a patch after typechecking, running related tests, and confirming the finding disappears), flight-recorder traces, and an offline eval runner are working end-to-end.",
            "Right now it only supports TypeScript repos via a standalone adapter. On the offline benchmark without an LLM key, it gets 12/12 on synthetic traps and stays quiet on clean real-world PRs, though it still misses subtle value-change regressions in historical toss/es-toolkit replays where behavior changes without crashing. I’m currently adding more real-repo replays and tuning the skeptic.",
        ],
        metrics: [
            { label: "Evidence tiers", value: "PROVEN > OBSERVED > INFERRED" },
            { label: "Comment cap", value: "Max 5 per review" },
            { label: "Current adapter", value: "TypeScript (stdio plugin)" },
        ],
    },
    {
        slug: "mantis",
        title: "Mantis",
        status: "active",
        updated: "Dec 2026",
        summary:
            "A 100% local visual pointer model and macOS computer-use runner built for a 16GB M4 Air.",
        indexStatusNote:
            "v2 trained on ~103k pairs, quantized to 6-bit MLX, running in the local Skydive harness (~243 ms fresh, ~13 ms cached).",
        lead: "A fast, fully local visual pointer model and everyday macOS runner, named after the praying mantis (the fastest visually guided strike in nature).",
        repoUrl: "https://github.com/VatsalP117/mantis",
        featuredOnHome: true,
        priority: "primary",
        what: [
            "Mantis takes a small vision-language backbone (~0.8B parameters), drops the language-model output head completely, and attaches a lightweight cross-attention pointer head that predicts a 2D click heatmap in one forward pass. No slow token-by-token coordinate decoding.",
            "Around the model sits a local macOS runner built for a 16GB M4 MacBook Air: in-memory Quartz screen capture, a fast macOS/Chrome Accessibility layer that handles structured UI elements before falling back to vision, a fuzzy frame cache paired with prefix KV-state reuse, post-click verification, and an Esc abort killswitch with a confirmation reticle for destructive actions.",
        ],
        why: [
            "I wanted everyday computer-use on my laptop without sending private screens to cloud APIs or waiting three seconds per click. Just as much, I wanted to learn how model training actually works (data hygiene, leakage firewalls, spatial losses, quantization, and Apple MLX inference) instead of only ever calling models through HTTP APIs.",
            "Setting hard laptop budgets upfront (under 300 ms a click, under 1.5 GB resident memory, zero cloud calls) forced real tradeoffs at every step.",
        ],
        whereAt: [
            "Mantis v2 is trained on ~103k leakage-firewalled grounding pairs (including native 384×384 zoom crops), exported to 6-bit MLX, and running inside the Phase 7 local harness. On held-out everyday macOS tasks it clears the 85% bar comfortably, and repeat clicks on mostly static screens drop to ~13 ms via fuzzy frame matching and prefix state caching.",
            "Where it still struggles: ultra-dense 4K pro-IDE toolbars (like ScreenSpot-Pro), where tiny 4 px icons disappear on the coarse first pass. That was outside v1 scope anyway. Next up is tightening live multi-step desktop reliability and plugging it into RetinaSpot’s benchmark.",
        ],
        metrics: [
            { label: "M4 Air click (fresh / cached)", value: "243 ms / 13 ms" },
            { label: "Peak MLX memory", value: "1.31 GB" },
            { label: "Everyday macOS 100 / SS-v2", value: "92.0% / 80.5%" },
        ],
        relatedLinks: [
            {
                label: "Read the write-up on how the early phases came together →",
                href: "/writing/building-mantis-first-phases/",
            },
            {
                label: "Companion benchmark: RetinaSpot →",
                href: "/projects/retinaspot/",
            },
        ],
    },
    {
        slug: "iris",
        title: "Iris",
        status: "running",
        updated: "Aug 2026",
        summary:
            "Small, cookie-free self-hosted web analytics built around an append-only event log and rebuildable projections.",
        indexStatusNote:
            "Deployed and running in production, including on this site right now.",
        lead: "A single-binary, privacy-first web analytics platform that tracks pages, sessions, custom events, and Core Web Vitals without cookies or permanent visitor profiles.",
        repoUrl: "https://github.com/VatsalP117/iris",
        featuredOnHome: true,
        priority: "primary",
        what: [
            "Iris is a self-hosted analytics server, lightweight browser SDK, and dashboard meant to run as one small process with an embedded SQLite database, so there is no external Postgres or Redis to babysit.",
            "Incoming events land in an append-only events table with client-generated UUID idempotency keys so retries never double-count. A checkpointed background projector drains batches into derived session and daily metric tables inside atomic transactions, and the entire read model can be wiped and rebuilt from the raw event log.",
            "Visitor IDs rotate daily in the site’s configured timezone, query strings and fragments are stripped before storage, and it collects LCP, INP, and CLS alongside normal pageviews.",
        ],
        why: [
            "I wanted simple analytics for my own sites without dropping third-party tracking scripts or paying for a hosted dashboard. It was also a good excuse to build a proper SQLite WAL setup: splitting a single serialized writer from a concurrent read pool, keeping raw facts separate from projections, and handling schema migrations cleanly.",
        ],
        whereAt: [
            "Live and running in production. This site uses it right now, which keeps me honest about any regressions. Multi-platform container images and the npm client package are published, along with an internal reliability lab and an architecture handbook.",
            "It’s scoped for personal or small-team self-hosting: site creation is token-protected, while read endpoints and ingestion expect you to put it behind your own reverse proxy or network boundary.",
        ],
        metrics: [
            { label: "Storage model", value: "Append-only log + projections" },
            { label: "Concurrency", value: "WAL (1 writer / 4 readers)" },
            { label: "Tracking", value: "Cookie-free + Web Vitals" },
        ],
    },
    {
        slug: "retinaspot",
        title: "RetinaSpot",
        status: "active",
        updated: "Dec 2026",
        summary:
            "A reproducible macOS Retina GUI grounding benchmark and interactive Failure-Mode Atlas.",
        indexStatusNote:
            "Deterministic 2× fixture engine, cost-capped eval runner, and 4-view Atlas working on dev data; native macOS harvester next.",
        lead: "An open GUI grounding benchmark and visual forensics tool measuring accuracy, latency, cost, and local RAM across cloud and Apple Silicon vision models.",
        repoUrl: "https://github.com/VatsalP117/retinaspot",
        featuredOnHome: true,
        priority: "primary",
        what: [
            "RetinaSpot is a benchmark harness and web-based Failure-Mode Atlas built to show not just whether a vision model clicked inside a button, but where and why it missed on macOS Retina displays.",
            "Every target is tracked in three synchronized coordinate spaces (logical macOS points, 2× physical pixels, and normalized coordinates) and tagged across real desktop traps like icon-only buttons, micro-targets, dense grids, overlapping modals, and low-contrast dark mode. The eval runner tracks Hit@Box, pixel miss distance, 3×3 spatial drift, latency, USD cost, and local RAM on one Pareto frontier.",
            "It also enforces disjoint seed ranges between eval and training splits so the procedural scene generator can be reused without contaminating the frozen benchmark.",
        ],
        why: [
            "While getting ready to train Mantis, I kept noticing how little a single aggregate benchmark score tells you. A model that scores '90% overall' can still fall apart on tiny macOS icons or suffer silent Retina coordinate drift, and a 250 ms local model on a laptop is a completely different tradeoff from a 3-second cloud call.",
            "Keeping the benchmark in its own standalone repository also keeps the train/eval firewall honest.",
        ],
        whereAt: [
            "The data contracts, coordinate math, deterministic 2× Chromium desktop fixture generator (6 scenes with occlusion checks), disk-cached cost-capped eval runner, Claude adapter, and all four views of the Failure-Mode Atlas (crosshair loupe, slice heatmap, Pareto frontier, and a human speed-click arena) are built and smoke-tested on 1,172 dev samples.",
            "Still left before freezing v1: wiring up the native macOS Accessibility/ScreenCaptureKit harvester, adding local MLX and more cloud adapters, and rendering the frozen split natively on macOS instead of Linux Chromium.",
        ],
        metrics: [
            { label: "Dev smoke corpus", value: "1,172 targets / 120 screens" },
            { label: "Failure taxonomy", value: "8 desktop slice tags" },
            { label: "Atlas views", value: "Explore · Slices · Pareto · Arena" },
        ],
        relatedLinks: [
            {
                label: "Built alongside: Mantis →",
                href: "/projects/mantis/",
            },
        ],
    },
    {
        slug: "hostbox",
        title: "Hostbox",
        status: "in progress",
        updated: "Aug 2026",
        summary:
            "A single-VM, self-hosted deployment platform for static and frontend builds: push code, get a URL, keep the server.",
        indexStatusNote:
            "Core control plane, Docker builds, GitHub previews, Caddy TLS, and dashboard are built; paused before v1 E2E and clean-VM hardening.",
        lead: "Push code, get a URL, keep the server. A lightweight self-hosted deployment platform built around one binary, embedded SQLite, short-lived Docker build containers, and Caddy.",
        repoUrl: "https://github.com/VatsalP117/hostbox",
        featuredOnHome: false,
        priority: "lower",
        what: [
            "Hostbox coordinates everything behind a 'push and deploy' workflow: GitHub App webhooks, durable queued build jobs, isolated short-lived Docker containers, immutable deployment manifests, live SSE build logs, encrypted environment variables, Caddy routing and automatic HTTPS, instant rollbacks, and a CLI.",
            "Unlike full PaaS stacks that need Postgres, Redis, and permanent app containers, v1 sticks to static and frontend builds so Docker only runs during builds and Caddy serves files directly.",
        ],
        why: [
            "I wanted to see what actually hides behind a Vercel-style workflow once you care about exact commit identity, crash recovery, concurrent route updates, and branch preview cleanup, and end up with something small I could run on a cheap VPS.",
        ],
        whereAt: [
            "Lower priority right now while Mantis and Litmus take most of my spare time, though I plan to come back and finish v1 soon. The backend control plane, durable SQLite queue, GitHub lifecycle handling, Caddy route reconciliation, and revamped React dashboard are in place with passing backend tests.",
            "What’s left before calling it done: browser E2E coverage, clean-VM public-domain acceptance testing (live GitHub flows and custom-domain TLS), and bit-for-bit build reproducibility via base-image digest pinning.",
        ],
    },
];

export const smallProjects: SmallProject[] = [
    {
        title: "AlgoMind",
        summary:
            "Spaced-repetition study app and Chrome extension that captures algorithm problems and schedules reviews around recall.",
        repoUrl: "https://github.com/VatsalP117/algomind",
    },
    {
        title: "Foundry KB",
        summary:
            "Local-first macOS personal knowledge base built for active recall and cross-AI access over Markdown and SQLite.",
        repoUrl: "https://github.com/VatsalP117/foundry-kb",
    },
    {
        title: "Learnloom",
        summary:
            "Hosted pipeline that turns trusted web sources into source-grounded daily learning dossiers.",
        repoUrl: "https://github.com/VatsalP117/learnloom",
    },
    {
        title: "Argus",
        summary:
            "Local-first Reddit research pipeline using DuckDB and Parquet to mine bounded historical slices into evidence exports.",
        repoUrl: "https://github.com/VatsalP117/argus",
    },
    {
        title: "Atlas",
        summary:
            "A macOS menu-bar experiment that reads AirPods motion data to nudge me when I start slouching at my desk.",
        repoUrl: "https://github.com/VatsalP117/atlas-macOS",
    },
    {
        title: "Interactive Study Guides",
        summary:
            "A coding-agent skill that turns long, noisy lecture transcripts into self-contained offline HTML study guides.",
        repoUrl: "https://github.com/VatsalP117/build-interactive-study-guides",
    },
];

export function getHomeProjects(): FlagshipProject[] {
    return flagshipProjects.filter((p) => p.featuredOnHome);
}

export function getPrimaryProjects(): FlagshipProject[] {
    return flagshipProjects.filter((p) => p.priority === "primary");
}

export function getLowerPriorityProjects(): FlagshipProject[] {
    return flagshipProjects.filter((p) => p.priority === "lower");
}

export function getProjectBySlug(slug: string): FlagshipProject | undefined {
    return flagshipProjects.find((p) => p.slug === slug);
}
