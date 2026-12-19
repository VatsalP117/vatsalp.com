export interface WritingPost {
    id: string;
    title: string;
    date: string;
    readTime: string;
    topic: string;
    excerpt: string;
    description: string;
    relatedProjectSlug?: string;
    content: string;
}

export const writingPosts: WritingPost[] = [
    {
        id: "building-mantis-first-phases",
        title: "Building Mantis: the first phases of a local visual pointer model",
        date: "Dec 2026",
        readTime: "10 min read",
        topic: "Mantis · ML & Systems",
        excerpt:
            "How a backend engineer tried training a small vision model for a 16GB laptop—measuring hardware before spending a credit, throwing away the language head, catching silent data bugs, and the surprises that actually moved the needle.",
        description:
            "Engineering notes on the early phases of Mantis: benchmarking Apple Silicon latency before training, choosing a single-pass cross-attention pointer head, data leakage firewalls, loss ablations, 6-bit MLX quantization, and local harness caching.",
        relatedProjectSlug: "mantis",
        content: `
            <p>
                My day-to-day comfort zone is backend engineering—services, databases, queues, and
                the quiet machinery that keeps systems predictable. Machine learning, for a long
                time, was something I only ever met over an HTTP API.
            </p>
            <p>
                Recently I wanted to change that, and the only way I actually learn anything is by
                building a version of it myself. That turned into
                <a href="/projects/mantis/">Mantis</a>: a small, 100% local visual pointer model and
                everyday computer-use runner for macOS, named after the praying mantis (the fastest
                visually guided strike in nature).
            </p>
            <p>
                The goal wasn’t to beat frontier cloud models on 4K Photoshop toolbars. It was
                simpler and stricter: handle everyday desktop clicks—Slack, Chrome forms, Google
                Sheets, Finder, System Settings—entirely on a <strong>16GB M4 MacBook Air</strong>
                with zero screenshots leaving the laptop. Upfront, I wrote down three hard budgets:
                under <strong>300 ms</strong> per click, under <strong>1.5 GB</strong> of peak
                memory so it can live in RAM all day alongside Chrome and an editor, and at least
                <strong>85%</strong> accuracy on a held-out set of everyday macOS tasks.
            </p>
            <p>
                We built it in strict phases so each step had to prove itself before spending the
                next batch of Colab compute credits. Looking back, the most interesting lessons
                weren’t fancy ML tricks—they were the <em>why</em> decisions and the weird, quiet
                bugs that showed up along the way.
            </p>

            <h2>Phase 1: Benchmark the laptop before touching PyTorch</h2>
            <p>
                The easiest mistake in a small ML project is spending a week fine-tuning a model on
                a cloud GPU, exporting it, and only then discovering it takes 1.2 seconds and 2.5 GB
                of RAM on your actual laptop.
            </p>
            <p>
                So Phase 1 spent <strong>0 Colab credits</strong>. Before writing a single training
                loop, we built a local Apple MLX benchmark harness on the M4 Air—running every
                candidate model inside its own isolated subprocess so Metal allocator pools and OS
                RSS couldn’t leak across runs—and timed four 4-bit vision-language backbones across
                five macOS 16:10 resolutions from <code>640×400</code> up to <code>1440×900</code>.
            </p>

            <div tabindex="0" role="region" aria-labelledby="p1-bench-cap" class="table-wrapper responsive-table">
                <table style="--col-2: '640×400 p50'; --col-3: '960×600 p50'; --col-4: 'Peak MLX RAM'; --col-5: 'Verdict'">
                    <caption id="p1-bench-cap">Phase 1 — Isolated 4-bit MLX benchmark on 16GB M4 MacBook Air (single-pass pointer head)</caption>
                    <thead>
                        <tr>
                            <th scope="col">Candidate model</th>
                            <th scope="col">640×400 p50</th>
                            <th scope="col">960×600 p50</th>
                            <th scope="col">Peak RAM</th>
                            <th scope="col">Verdict</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">Qwen3.5-0.8B</th>
                            <td>234.4 ms</td>
                            <td>562.9 ms</td>
                            <td>1.12 GB</td>
                            <td>Winner — clean single 2D grid, inside budget</td>
                        </tr>
                        <tr>
                            <th scope="row">LFM2-VL-450M</th>
                            <td>169.9 ms</td>
                            <td>1,124 ms</td>
                            <td>0.78 GB</td>
                            <td>Rejected — 7-tile cliff broke the 2D grid</td>
                        </tr>
                        <tr>
                            <th scope="row">LFM2.5-VL-1.6B</th>
                            <td>648.9 ms</td>
                            <td>—</td>
                            <td>2.05 GB</td>
                            <td>Disqualified — &gt;2× over latency &amp; RAM</td>
                        </tr>
                        <tr>
                            <th scope="row">Qwen3-VL-2B</th>
                            <td>644.6 ms</td>
                            <td>—</td>
                            <td>2.39 GB</td>
                            <td>Disqualified — &gt;2× over latency &amp; RAM</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p>
                This one afternoon of measuring saved the whole project. On paper,
                <code>LFM2-VL-450M</code> looked like the obvious speed winner at 170 ms. In
                practice, its processor hit a massive tiling cliff at <code>960×600</code>,
                splitting the screen into seven overlapping tiles (1,776 tokens, 1,124 ms) and
                shattering the clean 2D spatial layout. Turning splitting off exposed that its
                single-grid path hard-capped images at 240 tokens regardless of resolution.
            </p>
            <p>
                <code>Qwen3.5-0.8B</code> gave us a clean single 2D patch grid
                (<code>W/32 × H/32</code>), zero tiling, native Hugging Face PyTorch support, and a
                234 ms forward pass at <code>640×400</code>. The bigger physics takeaway was how
                brutally visual token count dominates M4 Air latency: the vision pass scaled from
                <strong>92.7 ms</strong> at 240 tokens to <strong>781.6 ms</strong> at 1,260
                tokens (<code>1440×900</code>, 1.45 seconds end-to-end). That single curve dictated
                the rest of the architecture: stay fast at <code>640×400</code>, recover sub-patch
                precision mathematically, and use an optional coarse-to-fine <code>384×384</code>
                zoom crop when needed instead of ever feeding a raw full-screen Retina frame.
            </p>

            <h2>Phase 2: Throwing away <code>lm_head</code> for a single-pass pointer</h2>
            <p>
                Most GUI agents predict clicks by generating text tokens one by one:
                <code>click(x=412, y=288)</code>. For a local 200 ms pointer, autoregressive
                decoding is the wrong interface twice over: you pay ~12 sequential decode steps
                (pushing <code>Qwen3.5-0.8B</code> from 236 ms to 328 ms), and you haul around a
                248,320-token vocabulary projection matrix just to emit two numbers.
            </p>
            <p>
                So we dropped <code>lm_head</code> completely and attached a tiny <strong>2.5 MB</strong>
                <code>CrossAttentionPointerHead</code> (about 0.66M parameters) that reads the
                hidden state of the last prompt token—no special <code>&lt;|pointer|&gt;</code>
                vocab surgery that would complicate MLX export later—and computes a scaled dot
                product against every visual patch token to produce a 2D click heatmap in a single
                forward pass. On the M4 Air, that head takes under <strong>1 ms</strong>.
            </p>
            <p>
                The tricky part was turning a coarse <code>20×12</code> patch heatmap (32×32 pixels
                per patch) into an accurate click on a 14×14 px macOS checkbox:
            </p>
            <ul>
                <li>
                    <strong>Hard <code>argmax</code></strong> snaps every click to patch centers—an
                    unavoidable ±16 px quantization floor that misses small controls even when the
                    model picks the right patch.
                </li>
                <li>
                    <strong>Global <code>soft-argmax</code></strong> solves quantization, until a
                    screen has two similar buttons and the model puts 50% mass on each—averaging
                    them lands your click squarely in the empty whitespace between them.
                </li>
                <li>
                    <strong><code>3×3</code> local-window soft-argmax</strong> locks onto the peak
                    patch first, then blends only its immediate 3×3 neighborhood. Paired with a
                    2D Gaussian KL + Smooth-L1 spatial loss (all computed in <code>float32</code> so
                    <code>bf16</code> AMP never triggers <code>0 × -inf = NaN</code>), a zero-credit
                    80-step CPU overfit test immediately proved the difference: plain 1-hot
                    cross-entropy stalled at <strong>50% in-box accuracy</strong> (11.9 px error),
                    while Gaussian + Smooth-L1 hit <strong>100% accuracy at 3.8 px mean error</strong>—more
                    than 8× finer than the 32 px patch stride.
                </li>
            </ul>

            <h2>Phase 3: Data hygiene is where most of the real bugs live</h2>
            <p>
                Once you start pulling real datasets together, the glamour wears off fast. Inspecting
                four public grounding datasets live turned up four completely different formats:
                <code>ScreenSpot-v2</code> stored pixel <code>[x, y, w, h]</code>;
                <code>ScreenSpot-Pro</code> stored stringified <code>"[x1, y1, x2, y2]"</code>;
                <code>OS-Atlas</code> macOS was already normalized <code>[0, 1]</code> but noisy
                with raw <code>AXStaticText</code> blocks; and <code>WaveUI</code> stuffed raw DOM
                roles like <code>"StaticText, link"</code> into the instruction field while actual
                human intent lived in separate metadata columns.
            </p>
            <p>
                Three subtle bugs would have silently poisoned training if we hadn’t caught them in
                Phase 3 before touching a GPU:
            </p>
            <ul>
                <li>
                    <strong>The silent <code>640×400</code> resize trap:</strong>
                    <code>Qwen3.5-0.8B</code> merges patches at a 32 px stride, and 400 isn’t
                    divisible by 32—so the image processor quietly resized <code>640×400</code> to
                    <code>640×384</code> under the hood. Normalizing our shards to exact 32 px
                    multiples (<code>640×384</code> for 16:10) eliminated any hidden aspect skew.
                </li>
                <li>
                    <strong>Our own synthetic data leaked into our eval set:</strong> we built a
                    <code>LeakageFirewall</code> (exact SHA-256 plus 64-bit perceptual dHash at
                    Hamming ≤ 4) to guard the frozen <code>Everyday macOS 100</code> eval split. On
                    the very first Playwright synthetic run, the firewall flagged
                    <strong>110 out of 120</strong> generated training screens as near-duplicates of
                    eval because the HTML templates were too rigid. Randomizing window offsets,
                    wallpapers, sidebar layouts, and chrome geometry dropped collisions to 5/160—all
                    cleanly blocked.
                </li>
                <li>
                    <strong>Retina coordinate math:</strong> macOS <code>AXUIElement</code> and
                    <code>CGWindowListCopyWindowInfo</code> report logical points, not raw 2×
                    Retina pixels. Normalizing in logical-point space meant the same
                    <code>[0, 1]</code> coordinates held across both 1× external monitors and 2×
                    Retina screens.
                </li>
            </ul>

            <h2>Phase 4: First training runs, ablations, and two genuine surprises</h2>
            <p>
                Phase 4 was our first real Colab spend: 12,355 leakage-audited pairs across WaveUI,
                OS-Atlas macOS, and synthetic Playwright screens (with the firewall filtering out 36
                exact SHA-256 leaks and 337 perceptual dHash leaks against our eval splits). We ran
                a two-stage SFT schedule—short frozen-backbone warmup so the random pointer head
                wouldn’t thrash pretrained vision weights, followed by full <code>bf16</code> joint
                training with differential learning rates—plus controlled ablations.
            </p>
            <p>
                The ablations backed up Phase 2 cleanly: at matched steps, 1-hot cross-entropy
                collapsed to <strong>6.9% accuracy on icons</strong> because of the 32 px grid wall,
                and flat box-uniform targets lost 8.8 points on zero-shot <code>ScreenSpot-v2</code>
                by softening peak localization. Full <code>gaussian + Smooth-L1</code> SFT landed at
                <strong>84.0%</strong> on <code>Everyday macOS 100</code> (5.9 px mean error—less
                than a fifth of a patch) and <strong>54.0%</strong> zero-shot on
                <code>ScreenSpot-v2</code>.
            </p>

            <div class="note-callout">
                <span class="note-callout-title">Two surprises that changed how I think about ML work</span>
                <p>
                    <strong>1. The 81× emulated <code>bf16</code> trap:</strong> On a fallback Tesla
                    T4 run, PyTorch reported <code>torch.cuda.is_bf16_supported() == True</code> via
                    software emulation and silently crawled at <code>6,263 ms/img</code>. Checking
                    actual hardware capability (<code>major &gt;= 8</code> and
                    <code>including_emulation=False</code>) switched T4 to native <code>fp16</code>
                    Tensor Cores at <code>76.9 ms/img</code>.
                </p>
                <p>
                    <strong>2. Spatial RLVR / GRPO actually hurt accuracy:</strong> I assumed adding
                    verifiable GRPO reinforcement learning on top of SFT would sharpen clicks. Even
                    with tight KL regularization, it dropped <code>Everyday macOS 100</code> from
                    <strong>84% → 75%</strong> and <code>ScreenSpot-v2</code> from
                    <strong>54.0% → 51.2%</strong>. Why? Continuous spatial SFT already teaches the
                    3×3 neighbor mass distribution; discrete-patch RL over-sharpened mass onto a
                    single winning cell and broke sub-patch interpolation. When the fancier method
                    loses the ablation, you delete it and ship SFT.
                </p>
            </div>

            <h2>Phase 5 → 6B → 7: Bringing it home to MLX, scaling data, and the systems layer</h2>
            <p>
                Exporting the trained PyTorch checkpoint to Apple MLX handed us our favorite surprise
                of the project. Standard 4-bit MLX quantization stayed fast (<code>244.2 ms</code>)
                but dropped Everyday accuracy from 84% to 76%—and crushed tiny checkboxes down to
                41.7%. Testing <strong>6-bit MLX</strong> (with the vision tower kept in
                <code>bf16</code> and the pointer head in <code>fp32</code>) recovered
                <strong>+7.0 points</strong> right back to 83.0% (+25 points on checkboxes) for
                literally <strong>+1.0 ms</strong> of latency (<code>245.2 ms</code>, 1.30 GB peak
                RAM). Because Mantis does zero autoregressive decoding, a 270-token single-pass
                prefill on an M4 is compute-bound, not memory-bandwidth-bound—so 6-bit precision was
                essentially free.
            </p>
            <p>
                Two bigger steps pushed it from a neat experiment into something I could actually
                run on my laptop:
            </p>
            <ul>
                <li>
                    <strong>Scaling to ~103k pairs + native <code>384×384</code> zoom crops (v2):</strong>
                    Full <code>bf16</code> training of <code>Qwen3.5-0.8B</code> only needed
                    <strong>7.95 GB of VRAM</strong>, which meant a Colab NVIDIA L4 gave roughly 2×
                    better compute-unit economics than an A100. Scaling 8.3× to 103,134
                    parent-screen-firewalled pairs—25% of them jittered native-resolution
                    <code>384×384</code> crops so the model could read both a “world map” and a
                    “street map”—took just <strong>22.06 compute units</strong> and jumped real M4
                    Air 6-bit MLX performance to <strong>92.0%</strong> on
                    <code>Everyday macOS 100</code> (4.48 px L2, 85% on &lt;24 px micro-targets) and
                    <strong>80.5%</strong> zero-shot 2-stage on <code>ScreenSpot-v2</code>.
                </li>
                <li>
                    <strong>Adding a real systems harness around the model (Phases 6A &amp; 7):</strong>
                    This is where backend intuition paid off most. First, we slotted a live
                    macOS/Chrome Accessibility layer (<code>48.9 ms</code> warm) ahead of vision—like
                    an L1 cache before main memory—so structured links and named controls don’t even
                    need pixels, while Mantis handles icon-only UIs and disambiguates identical
                    labels. Next, we replaced disk-writing <code>screencapture</code> calls with
                    in-memory Quartz capture (<code>9.86 ms</code> on full <code>2940×1912</code>
                    Retina). Finally, we built a <code>0.19 ms</code> masked fuzzy frame signature
                    (ignoring menu-bar clock ticks and blinking carets) paired with an immutable
                    prefix snapshot of Qwen3.5’s hybrid state—6 full-attention <code>KVCache</code>
                    layers plus 18 GatedDeltaNet recurrent <code>ArraysCache</code> layers that
                    can’t be rolled back once mutated. On mostly static screens, repeat clicks
                    dropped <strong>11.7×</strong> from <code>152 ms</code> down to
                    <strong>13.05 ms</strong> at the exact same <code>1.31 GB</code> peak memory.
                </li>
            </ul>

            <div tabindex="0" role="region" aria-labelledby="mantis-prog-cap" class="table-wrapper responsive-table">
                <table style="--col-2: 'Everyday macOS 100'; --col-3: 'ScreenSpot-v2'; --col-4: 'M4 Click p50'; --col-5: 'Peak MLX RAM'">
                    <caption id="mantis-prog-cap">Progression across verified M4 Air 6-bit MLX milestones</caption>
                    <thead>
                        <tr>
                            <th scope="col">Milestone</th>
                            <th scope="col">Everyday 100</th>
                            <th scope="col">ScreenSpot-v2</th>
                            <th scope="col">Click p50</th>
                            <th scope="col">Peak RAM</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <th scope="row">Phase 5 · v1 (12.4k pairs)</th>
                            <td>83.0% (5.96 px)</td>
                            <td>53.5% / 71.2% 2-stage</td>
                            <td>245.2 ms</td>
                            <td>1.30 GB</td>
                        </tr>
                        <tr>
                            <th scope="row">Phase 6B · v2 (103.1k + zoom)</th>
                            <td>92.0% (4.48 px)</td>
                            <td>63.0% / 80.5% 2-stage</td>
                            <td>247.4 ms / 154 ms vis</td>
                            <td>1.31 GB</td>
                        </tr>
                        <tr>
                            <th scope="row">Phase 7 · Skydive harness</th>
                            <td>92.0% / 91.0% cached*</td>
                            <td>63.0% / 80.5% 2-stage</td>
                            <td>243.0 ms / 13.1 ms</td>
                            <td>1.31 GB</td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p class="text-xs text-gray-500 dark:text-[#817B76]">
                *Across all 100 samples, prefix-cached vs. uncached mean drift is 0.172 px (mean L2
                actually improved from 4.480 px to 4.476 px); one checkbox sat 0.161 px from its
                bounding-box edge and flipped on <code>bf16</code> reduction order.
            </p>

            <h2>What stuck with me</h2>
            <p>
                Mantis is still very honest about what it can’t do: 4K pro-IDE benchmarks like
                <code>ScreenSpot-Pro</code> still break it (~2%), because 4 px icons vanish on a
                coarse <code>640×400</code> first pass. And total Colab spend across the whole
                project was under 50 compute units—mostly because Phases 1, 2, 3, 5, 6A, and 7 spent
                zero.
            </p>
            <p>
                The biggest surprise wasn’t that I suddenly became an ML researcher—I didn’t. It was
                how much of training a useful small model turned out to feel like normal systems
                engineering: measure the hardware ceiling first, audit the data pipeline for silent
                assumptions, build an eval harness you actually trust (which is why I split
                <a href="/projects/retinaspot/">RetinaSpot</a> out into its own repo), drop clever
                ideas when the numbers say they hurt, and treat the runtime around the model as half
                the product.
            </p>
        `,
    },
];

export function getWritingPost(id: string): WritingPost | undefined {
    return writingPosts.find((p) => p.id === id);
}
