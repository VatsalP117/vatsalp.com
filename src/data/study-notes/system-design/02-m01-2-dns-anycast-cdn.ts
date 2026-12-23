import type { StudyNote } from "../types";

export const note: StudyNote = {
    category: "system-design",
    slug: "02-m01-2-dns-anycast-cdn",
    session: "Sessions 02-03",
    moduleId: "M01.2",
    title: "DNS, Anycast & CDN Caching/Routing",
    summary:
        "Where DNS caching really lives, negative caching and TTL failover traps, GeoDNS vs. BGP Anycast, CDN edge TLS termination, miss-rate math, and cache-key hygiene.",
    date: "2026-12-23",
    level: "1/5 -> 4/5",
    nextReview: "2026-12-30",
    nextUp: "M01.3: L4 vs L7 Load Balancing & Health Checks",
    content: `
      <section aria-labelledby="sec-dns">
        <h2 id="sec-dns">1. How DNS Resolution &amp; Caching Really Work</h2>
        <div class="note-grid">
          <div class="note-card">
            <h3>Authoritative Hierarchy (No Caching)</h3>
            <p><strong>Root (<code>.</code>) &rarr; TLD (<code>.com</code>) &rarr; Authoritative Nameserver (<code>example.com</code>)</strong>. Each tier only answers for its own slice of the tree and points to the next step. None of these servers cache downstream domain <code>A</code> records.</p>
          </div>
          <div class="note-card">
            <h3>Client-Side Layers (Where Caching Lives)</h3>
            <p>The <strong>recursive resolver</strong> (ISP, <code>1.1.1.1</code>, <code>8.8.8.8</code>) walks the tree on your behalf and caches both final IPs and intermediate referrals. Your <strong>OS</strong>, <strong>browser</strong>, and <strong>app runtime</strong> can also cache results independently.</p>
          </div>
        </div>

        <ul>
          <li><strong>Low TTL does not mean instant failover:</strong> Even with <code>TTL = 30s</code>, some ISP resolvers clamp minimum TTLs upward (60-300s), apps cache lookups in memory, and <strong>existing open TCP connections keep talking to the old IP</strong> until closed.</li>
          <li><strong>Negative caching (<code>NXDOMAIN</code>):</strong> If clients query a hostname before the DNS record exists, resolvers cache the "not found" answer using the domain's <code>SOA</code> negative timer (often 5-15 min). Adding a 60s <code>A</code> record afterward will not clear that cached error because the record did not exist when the lookup failed. Always publish DNS records <em>before</em> deploying code that calls them.</li>
          <li><strong>No raw <code>CNAME</code> at the bare domain (zone apex):</strong> Standard DNS forbids putting a <code>CNAME</code> on <code>example.com</code> because the apex must also hold <code>NS</code>, <code>SOA</code>, and often <code>MX</code> records (a <code>CNAME</code> cannot coexist with other record types). Modern DNS providers solve this with <strong>CNAME flattening / <code>ALIAS</code></strong> records, resolving the target internally and returning a normal <code>A</code> record.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-routing">
        <h2 id="sec-routing">2. GeoDNS vs. BGP Anycast</h2>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="routing-table-caption" tabindex="0">
          <table style="--col-2:'How It Routes'; --col-3:'Failover Speed'; --col-4:'Primary Catch / Trade-Off';">
            <caption id="routing-table-caption">Global traffic routing approaches</caption>
            <thead>
              <tr>
                <th scope="col">Approach</th>
                <th scope="col">How It Routes</th>
                <th scope="col">Failover Speed</th>
                <th scope="col">Primary Catch / Trade-Off</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">GeoDNS</th>
                <td>Authoritative DNS returns a different region-specific IP based on where the DNS query came from.</td>
                <td>Slow (bounded by DNS TTLs, clamped resolvers, and open TCP connections)</td>
                <td>DNS sees the <strong>recursive resolver's IP</strong>, not the user's. Without a client-subnet hint (ECS), a Mumbai user on a distant resolver gets routed to the wrong region.</td>
              </tr>
              <tr>
                <th scope="row">BGP Anycast</th>
                <td>Every global edge location advertises the <strong>exact same IP</strong> over BGP; internet routers pick the topologically closest path.</td>
                <td>Fast (seconds: withdraw BGP route from an unhealthy edge, zero DNS change needed)</td>
                <td>BGP routes <strong>per packet</strong> with zero awareness of TCP state. A mid-connection route shift lands packets on a new city that has no TCP/TLS state &rarr; <code>TCP RST</code>.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <ul>
          <li><strong>Why Anycast shines under DDoS:</strong> A globally distributed botnet gets absorbed locally across hundreds of Anycast edges instead of funneling into a single region. Caveat: during a massive localized flood, blindly withdrawing BGP from one edge can dump traffic onto a neighbor edge and trigger cascading overload, so edges scrub traffic locally first.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-edge-tls">
        <h2 id="sec-edge-tls">3. CDN Edge Termination (Even for Uncacheable APIs)</h2>
        <p>Putting an Anycast CDN edge in front of a completely private, uncacheable API (<code>Cache-Control: no-store</code>) still slashes latency for distant users by moving TCP + TLS handshakes to a nearby edge and reusing warm persistent connections to origin.</p>

        <div class="note-callout">
          <span class="note-callout-title">Cold Request Math: Mumbai User &rarr; Virginia Origin (180 ms ocean RTT vs. 10 ms edge RTT)</span>
          <pre class="note-pre" role="region" aria-label="Direct origin versus CDN edge termination latency math" tabindex="0"><code>Direct to Virginia:  TCP (180 ms) + TLS 1.3 (180 ms) + HTTP (180 ms) = 540 ms (+ Slow Start)
Via Mumbai CDN edge: TCP (10 ms) + TLS 1.3 (10 ms) + HTTP over warm origin conn (10 + 180 ms)
                   = ~210 ms (&gt;2.5x faster, zero ocean Slow Start)</code></pre>
        </div>

        <ul>
          <li><strong>Security &amp; trust trade-off:</strong> Speeding up the handshake requires <strong>TLS termination at the CDN edge</strong> (the CDN decrypts at the edge and opens a second TLS connection to origin). For sensitive workloads like banking APIs, you must explicitly evaluate trusting the CDN with decrypted payloads in edge memory.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-cdn-cache">
        <h2 id="sec-cdn-cache">4. CDN Caching, Miss-Rate Math &amp; Origin Protection</h2>
        <div class="note-callout">
          <span class="note-callout-title">Always Think in Miss Rate (1 - Hit Rate), Not Hit Rate</span>
          <pre class="note-pre" role="region" aria-label="CDN miss rate origin traffic amplification math" tabindex="0"><code>Edge traffic = 200,000 req/s | Origin capacity = 10,000 req/s

98% hit rate (2% miss)  -&gt;   4,000 req/s at origin (safe)
90% hit rate (10% miss) -&gt;  20,000 req/s at origin (5x spike -&gt; origin falls over!)</code></pre>
        </div>

        <ul>
          <li><strong>Request Collapsing:</strong> When 500 users at the Tokyo edge miss on the <em>exact same URL</em> in the same millisecond, the edge holds 499 requests and sends 1 fetch upstream.</li>
          <li><strong>Origin Shield:</strong> A mid-tier cache layer in front of origin that collapses misses across 200 global edges down into 1 single origin fetch.</li>
          <li><strong>When neither saves you:</strong> If misses hit <strong>unique cache keys</strong> (like personalized <code>?email_id=u_981273</code> tracking links or <code>Vary: User-Agent</code>), there are no identical keys to collapse. Normalize cache keys at the edge and allowlist only query params that actually change response content.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-watchouts">
        <h2 id="sec-watchouts">5. Drill Takeaways &amp; Failure-Mode Watch-Outs</h2>
        <ul>
          <li><strong>Content-hashed filenames beat global purges:</strong> Running a global CDN purge on <code>/app.js</code> on every deploy triggers a synchronized origin miss storm and <em>cannot</em> clear users' browser caches (returning users stay stuck on stale JS until browser <code>max-age</code> expires). Embed build hashes (<code>app.8c4f1a.js</code>) and cache forever with <code>immutable</code>.</li>
          <li><strong>Never use <code>Vary: User-Agent</code> behind a CDN:</strong> User-Agent has tens of thousands of unique browser/OS/device strings, fracturing the cache. Bucket at the edge into 2 values (e.g., <code>mobile</code> vs. <code>desktop</code>) or serve one responsive page.</li>
          <li><strong>Alert on origin RPS, not just edge hit rate:</strong> A "small" 99.5% to 90% hit-rate drop is a 20x origin traffic multiplier.</li>
        </ul>
      </section>
    `,
};
