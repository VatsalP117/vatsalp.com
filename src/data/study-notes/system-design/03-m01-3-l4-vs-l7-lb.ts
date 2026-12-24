import type { StudyNote } from "../types";

export const note: StudyNote = {
    category: "system-design",
    slug: "03-m01-3-l4-vs-l7-lb",
    session: "Sessions 03-04",
    moduleId: "M01.3",
    title: "L4 vs. L7 Load Balancing & Health Checks",
    summary:
        "L4 TCP pinning vs. L7 HTTP/2 & gRPC multiplexing, why DSR only works at L4, Least-Connections black holes vs. Power of Two Choices, deep health check traps, graceful shutdown draining, and poison-pill retry cascades.",
    date: "2026-12-24",
    level: "1/5 -> 5/5 (Core Pillar)",
    nextReview: "2026-12-31",
    nextUp: "M01.4: Connection Lifecycle, Keep-Alives & Reverse Proxies",
    content: `
      <section aria-labelledby="sec-l4-l7">
        <h2 id="sec-l4-l7">1. L4 vs. L7: What the Load Balancer Can Actually See</h2>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="lb-table-caption" tabindex="0">
          <table style="--col-2:'L4 Load Balancer'; --col-3:'L7 Load Balancer';">
            <caption id="lb-table-caption">Core mechanics of L4 versus L7 load balancing</caption>
            <thead>
              <tr>
                <th scope="col">Dimension</th>
                <th scope="col">L4 Load Balancer (e.g., AWS NLB)</th>
                <th scope="col">L7 Load Balancer (e.g., Envoy, AWS ALB)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Sees</th>
                <td>IP + port (<code>TCP</code> / <code>UDP</code>) only. Never opens HTTP or decrypts TLS.</td>
                <td>Full HTTP/gRPC request (URL path, headers, cookies, gRPC method).</td>
              </tr>
              <tr>
                <th scope="row">Routing unit</th>
                <td><strong>Once per TCP connection</strong> (at handshake time).</td>
                <td><strong>Per HTTP request / HTTP/2 stream</strong>.</td>
              </tr>
              <tr>
                <th scope="row">TLS ownership</th>
                <td>Pass-through (backend server terminates TLS directly with the client).</td>
                <td>Terminates client TCP + TLS at the LB, then opens separate backend connections.</td>
              </tr>
              <tr>
                <th scope="row">Best fit</th>
                <td>Ultra-high throughput, non-HTTP TCP (DBs, Redis, WebSockets), DSR video/downloads.</td>
                <td>REST/gRPC APIs, path-based routing (<code>/payments</code> vs. <code>/search</code>), retries, auth, WAF.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <ul>
          <li><strong>The HTTP/2 &amp; gRPC L4 Trap:</strong> Because gRPC/HTTP/2 multiplexes hundreds of concurrent RPCs over a single long-lived TCP connection, an L4 LB pins every RPC on that socket to one backend. Autoscaling new pods leaves them at 0% CPU while existing sockets stay glued to old pods. Fix: use an <strong>L7 load balancer</strong> (splits individual streams across pods) or <strong>client-side load balancing</strong> (clients discover all pod IPs directly).</li>
        </ul>
      </section>

      <section aria-labelledby="sec-dsr">
        <h2 id="sec-dsr">2. Direct Server Return (DSR): Why It Works Only at L4</h2>
        <div class="note-callout">
          <span class="note-callout-title">Asymmetric Traffic Flow (500 B Request &rarr; 10 MB Video Chunk)</span>
          <pre class="note-pre" role="region" aria-label="Direct Server Return traffic flow diagram" tabindex="0"><code>Client --(500 B request)--&gt; [L4 LB] --(forwards untouched)--&gt; [Backend Server]
   ^                                                                 |
   +-----------(10 MB video response directly back to client)--------+</code></pre>
        </div>
        <ul>
          <li><strong>Why DSR works at L4:</strong> The L4 LB never terminates TCP or TLS. The backend shares the public Virtual IP (VIP) and owns the real TCP + TLS session directly with the client, so it can reply straight to the client without bottlenecking the LB's outbound network card.</li>
          <li><strong>Why DSR is impossible at L7:</strong> An L7 LB terminates the client's TCP + TLS connection itself, creating two separate connections (<code>Client &harr; LB</code> and <code>LB &harr; Backend</code>). The backend has neither the client connection's TCP sequence numbers nor its TLS keys, so any direct packet would be rejected by the client.</li>
          <li><strong>What you give up with L4 + DSR:</strong> Because the LB never sees HTTP requests or responses, you lose path/header routing, centralized TLS termination, HTTP/2 stream multiplexing, LB-level <code>GET</code> retries, HTTP status logging, and passive <code>5xx</code> outlier detection.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-routing">
        <h2 id="sec-routing">3. Routing Algorithms &amp; Multi-Node LB Fleets</h2>
        <ul>
          <li><strong>Round Robin:</strong> Fails when request work varies widely (5 ms lookup vs. 2 s report) because slow requests silently stack up on unlucky hosts.</li>
          <li><strong>Least Connections &amp; the Black Hole Effect:</strong> Better for uneven workloads, but carries a classic trap. If Server #7 starts failing immediately with <code>500</code> in 0.5 ms while healthy hosts take 100 ms, Server #7's active count stays near zero, so Least Connections funnels almost all traffic straight into the broken host.</li>
          <li><strong>Power of Two Choices (P2C):</strong> Real production load balancers run as a <strong>fleet of dozens of stateless LB nodes</strong> (avoiding a single point of failure and CPU bottleneck). Syncing exact global backend counts across 50 LBs burns huge coordination overhead and causes herd stampedes when every LB picks the same "least busy" server at once. With P2C, each LB uses its own local counts, picks <strong>2 random servers</strong> in <code>O(1)</code>, and routes to the less busy one (~95% of global Least Connections with zero cross-LB sync).</li>
        </ul>
      </section>

      <section aria-labelledby="sec-health">
        <h2 id="sec-health">4. Health Checks &amp; Zero-Downtime Rolling Deploys</h2>
        <div class="note-grid">
          <div class="note-card">
            <h3>Active vs. Passive Checks</h3>
            <p><strong>Active:</strong> Periodic <code>GET /health</code> polling (requires N consecutive misses to avoid flapping). <strong>Passive (Outlier Detection):</strong> Watches live user traffic and ejects a host in milliseconds after consecutive <code>5xx</code>s or timeouts, directly curing the Least-Connections black hole.</p>
          </div>
          <div class="note-card">
            <h3>Liveness vs. Readiness</h3>
            <p><strong>Liveness (<code>/live</code>):</strong> "Am I deadlocked and need a restart?" <strong>Readiness (<code>/ready</code>):</strong> "Should the LB send me live traffic right now?" During deploys or cache warmup, fail readiness while keeping liveness green.</p>
          </div>
        </div>

        <ul>
          <li><strong>The Deep Health Check Trap:</strong> Never query shared dependencies (Postgres, Redis) inside <code>/health</code>. A 4-second DB failover fails all 40 pods simultaneously, causing 100% LB ejection and a 40-pod restart storm whose cold boot slams the freshly recovered DB. Health checks must test <strong>local process health only</strong>.</li>
          <li><strong>Graceful Shutdown Sequence (Eliminating Deploy <code>502</code>s):</strong> On <code>SIGTERM</code>, do not call <code>server.Shutdown(ctx)</code> immediately. First flip <code>/ready</code> to <code>503</code>, <strong>keep serving traffic for 5-10 seconds</strong> while the LB/orchestrator finishes removing the pod from rotation, and <em>only then</em> call <code>server.Shutdown(ctx)</code> to drain in-flight requests cleanly.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-safety">
        <h2 id="sec-safety">5. Staff Safety Nets &amp; Adversarial Edge Cases</h2>
        <ul>
          <li><strong>Panic Threshold:</strong> If more than ~50% of backends fail health checks simultaneously, the LB assumes the health check or a shared dependency is broken, ignores the health check status, and keeps routing to all hosts rather than shutting off the site.</li>
          <li><strong>Poison-Pill + Retry + Outlier Detection Cascade:</strong> Combining automatic <code>500</code> retries (say, 3 retries) with passive outlier detection turns a single malformed client request into a 4x multiplier across healthy servers, ejecting the entire fleet within seconds.</li>
          <li><strong>Three safeguards against fleet self-ejection:</strong> (1) Cap passive outlier detection with a <strong>max ejection percentage</strong> (e.g., 10-30%) plus a panic threshold, (2) avoid blindly retrying <code>500</code>s (retry only safe connection errors or <code>503</code>s on idempotent calls), and (3) return <code>400</code> (<code>4xx</code>) for malformed client input so outlier detection never blames backend servers.</li>
        </ul>
      </section>
    `,
};
