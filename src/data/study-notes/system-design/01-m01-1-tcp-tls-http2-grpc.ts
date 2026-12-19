import type { StudyNote } from "../types";

export const note: StudyNote = {
    category: "system-design",
    slug: "01-m01-1-tcp-tls-http2-grpc",
    session: "Session 01",
    moduleId: "M01.1",
    title: "TCP, TLS, HTTP/2 & gRPC Mechanics",
    summary:
        "Cold-start RTT math, flow vs. congestion control, TLS 1.3 0-RTT replay traps, HTTP/2 TCP HoL blocking, QUIC, and gRPC connection pooling.",
    date: "2026-12-19",
    level: "1/5 → 4/5",
    nextReview: "2026-12-26",
    nextUp: "M01.2: DNS, Anycast & CDN Caching/Routing",
    content: `
      <section aria-labelledby="sec-layers">
        <h2 id="sec-layers">1. Layer Mental Model (L4 vs. L7)</h2>
        <div class="note-grid">
          <div class="note-card">
            <h3>Transport Layer (L4)</h3>
            <p><code>TCP</code>, <code>UDP</code>, <code>QUIC</code>. Moves bytes/packets between <code>(IP, port)</code> pairs. Manages ordering, retransmissions, and congestion control. No awareness of URLs, JSON, or RPCs.</p>
          </div>
          <div class="note-card">
            <h3>Application Layer (L7)</h3>
            <p><code>HTTP/1.1</code>, <code>HTTP/2</code>, <code>HTTP/3</code>, <code>REST/JSON</code>, <code>gRPC/Protobuf</code>. Defines request/response semantics, headers, and encoding. <em>TLS sits between L4 and L7 to encrypt the stream.</em></p>
          </div>
        </div>
      </section>

      <section aria-labelledby="sec-tcp-tls">
        <h2 id="sec-tcp-tls">2. TCP &amp; TLS Cold-Start Mechanics</h2>
        <ul>
          <li><strong>TCP Abstraction:</strong> A single, ordered, reliable, full-duplex <em>byte stream</em> (not discrete messages). Identified by the 4-tuple <code>(client IP, client port, server IP, server port)</code>.</li>
          <li><strong>3-Way Handshake (<code>SYN</code> &rarr; <code>SYN-ACK</code> &rarr; <code>ACK</code>):</strong> Costs <strong>1 RTT</strong>. Three steps synchronize Initial Sequence Numbers (ISNs) on both sides and prove two-way reachability before committing state.</li>
          <li><strong>Flow Control (<code>rwnd</code>) vs. Congestion Control (<code>cwnd</code>):</strong>
            <code>rwnd</code> protects a <em>slow receiver</em> (stops sender when the app stops draining its kernel receive buffer, e.g., during a GC pause).
            <code>cwnd</code> protects the <em>network</em>. Brand-new connections start in <strong>Slow Start</strong> at ~10 segments (<strong>~14.6 KB</strong>), roughly doubling per RTT until hitting bandwidth limits or packet loss.</li>
          <li><strong>TLS Handshake Cost:</strong> TLS 1.2 adds <strong>2 RTTs</strong> (3 total); TLS 1.3 packs the client key share into <code>ClientHello</code> &rarr; <strong>1 extra RTT</strong> (2 total).</li>
          <li><strong>TLS 1.3 0-RTT Replay Trap:</strong> Skipping the server's fresh random nonce / ephemeral key share in <code>ServerHello</code> lets an attacker record and resend a byte-identical encrypted packet without decrypting it. Safe for idempotent <code>GET</code>s; <strong>never enable on non-idempotent writes</strong> (e.g., <code>POST /payments/charge</code>).</li>
        </ul>

        <div class="note-callout">
          <span class="note-callout-title">Cold vs. Warm Latency Math (100 KB over 100 ms RTT)</span>
          <pre class="note-pre" role="region" aria-label="Cold versus warm TCP and TLS RTT math" tabindex="0"><code>Cold (TCP + TLS 1.3): 1 RTT (TCP) + 1 RTT (TLS 1.3) + 3 RTT (Slow Start: ~15 + 30 + 60 KB)
                    = 5 RTTs = ~500 ms

Warmed-up conn:       1 RTT (GET + 100 KB in one flight) = ~100 ms (5x faster)</code></pre>
        </div>
      </section>

      <section aria-labelledby="sec-http">
        <h2 id="sec-http">3. HTTP/1.1 vs. HTTP/2 vs. HTTP/3 (QUIC)</h2>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="http-table-caption" tabindex="0">
          <table style="--col-2:'Transport'; --col-3:'Concurrency'; --col-4:'Cold Setup'; --col-5:'Bottleneck';">
            <caption id="http-table-caption">Protocol mechanics across HTTP generations</caption>
            <thead>
              <tr>
                <th scope="col">Protocol</th>
                <th scope="col">Transport</th>
                <th scope="col">Concurrency</th>
                <th scope="col">Cold Setup</th>
                <th scope="col">Primary Bottleneck / Trade-Off</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">HTTP/1.1</th>
                <td>TCP</td>
                <td>Sequential reuse (Keep-Alive); 1 in-flight req/conn (~6 conns/host)</td>
                <td>2 RTT</td>
                <td>HTTP-level HoL blocking; 6&times; handshake &amp; Slow Start cost; verbose text headers</td>
              </tr>
              <tr>
                <th scope="row">HTTP/2</th>
                <td>TCP</td>
                <td><strong>1 TCP conn = many concurrent streams</strong> (binary frames + HPACK)</td>
                <td>2 RTT</td>
                <td><strong>TCP-level HoL blocking</strong>; single shared <code>cwnd</code>; sticky L4 load balancing</td>
              </tr>
              <tr>
                <th scope="row">HTTP/3</th>
                <td>QUIC (UDP)</td>
                <td>Independent per-stream ordering + TLS 1.3 + <strong>Connection IDs</strong></td>
                <td><strong>1 RTT</strong> (0-RTT resumed)</td>
                <td>Higher CPU than kernel TCP; ~3-5% corporate/hotel firewalls block UDP (<strong>keep HTTP/2 fallback</strong>)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <ul>
          <li><strong>Why HTTP/2 loses to HTTP/1.1 under 1-2% loss:</strong> TCP is unaware of HTTP/2 streams. Dropping 1 packet for Stream 1 does <em>not</em> retransmit Streams 3 &amp; 5. Their intact packets sit stalled in the receiver's OS kernel buffer waiting for strict byte-stream order, while TCP slashes the single shared <code>cwnd</code> in half.</li>
          <li><strong>Why QUIC wins on flaky mobile links:</strong> UDP hands arriving packets directly to QUIC, which orders streams independently (Stream 1 loss never blocks Streams 3 &amp; 5). Explicit <strong>Connection IDs</strong> let sessions survive Wi-Fi &harr; 5G IP changes where TCP's 4-tuple breaks.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-grpc">
        <h2 id="sec-grpc">4. gRPC &amp; High-Throughput Production Rules</h2>
        <ul>
          <li><strong>Why gRPC/Protobuf beats REST/JSON internally:</strong> At 50,000 RPS &times; 500 B (~25 MB/s), binary integer-tagged Protobuf slashes CPU/GC serialization overhead and wire size, while adding native streaming, flow control (<code>WINDOW_UPDATE</code>), and cross-hop deadline propagation (<code>grpc-timeout</code>).</li>
          <li><strong>Never dial per request:</strong> Creating a new <code>grpc.ClientConn</code> per request destroys multiplexing, pays 2 RTTs + Slow Start on every call, and exhausts local ephemeral ports (<code>cannot assign requested address</code>).</li>
          <li><strong>Don't overload a single HTTP/2 connection:</strong> By Little's Law (<code>in_flight = RPS &times; latency</code>), 1,500 RPS at 75 ms puts ~113 RPCs in flight (and 750+ if latency spikes to 500 ms), blowing past a default <code>MAX_CONCURRENT_STREAMS = 100</code> and queuing callers on the client. Use a <strong>small pool of HTTP/2 connections</strong> to shard HoL blast radius, multiply stream capacity, and keep independent <code>cwnd</code>s.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-watchouts">
        <h2 id="sec-watchouts">5. Drill Takeaways &amp; Failure-Mode Watch-Outs</h2>
        <ul>
          <li><strong>Replay &ne; key theft:</strong> A replay attacker cannot decrypt or forge a new request; they simply resend the exact encrypted wire bytes. Standard 1-RTT TLS 1.3 defeats this via fresh per-connection server entropy.</li>
          <li><strong>Idle backend CPU + high p99 = suspect the pipe:</strong> Doubling backend pods or raising timeouts will not fix a single stalled TCP/HTTP/2 pipe experiencing packet loss; it only worsens client-side queuing.</li>
          <li><strong>Protocol selection cheat sheet:</strong> Same-DC internal high-RPS &rarr; <strong>gRPC (Protobuf over HTTP/2 + pooled TCP/TLS 1.3)</strong>. Flaky public mobile &rarr; <strong>HTTP/3 (QUIC) + HTTP/2 fallback</strong>, with 0-RTT disabled on non-idempotent writes.</li>
        </ul>
      </section>
    `,
};
