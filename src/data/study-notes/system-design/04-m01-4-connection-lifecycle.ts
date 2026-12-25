import type { StudyNote } from "../types";

export const note: StudyNote = {
    category: "system-design",
    slug: "04-m01-4-connection-lifecycle",
    session: "Sessions 05-06",
    moduleId: "M01.4",
    title: "Connection Lifecycle, Keep-Alives & Reverse Proxies",
    summary:
        "What a TCP connection really is, every teardown state on both sides, CLOSE_WAIT leaks vs. TIME_WAIT port exhaustion, the idle timeout race behind random 502s, unsafe retries, and how request buffering took 200 workers from 20 to 3,300 uploads per second.",
    date: "2026-12-25",
    level: "1/5 -> 4/5",
    nextReview: "2027-01-01",
    nextUp: "M02: Concurrency, Resilience & Backpressure",
    content: `
      <section aria-labelledby="sec-records">
        <h2 id="sec-records">1. A Connection Is Just Two Records</h2>
        <p>No wire is held open. Each machine keeps a record in memory: "I'm talking to this IP and port, and we're at byte 5,000." The connection works for as long as everyone who needs a record still has one, including any NAT gateway or firewall in the middle.</p>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="timer-table-caption" tabindex="0">
          <table style="--col-2:'Who runs it'; --col-3:'What it waits for';">
            <caption id="timer-table-caption">Three timers that are easy to mix up</caption>
            <thead>
              <tr>
                <th scope="col">Timer</th>
                <th scope="col">Who runs it</th>
                <th scope="col">What it waits for</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">HTTP keep-alive idle timeout</th>
                <td>The app or proxy</td>
                <td>The next request. Resets every time the connection is used.</td>
              </tr>
              <tr>
                <th scope="row">TCP keepalive</th>
                <td>The kernel</td>
                <td>Proof that a silent peer is still alive. Linux waits 2 hours before the first probe by default.</td>
              </tr>
              <tr>
                <th scope="row"><code>tcp_fin_timeout</code></th>
                <td>The kernel</td>
                <td>The peer's <code>FIN</code>, after we closed first. Does nothing for <code>CLOSE_WAIT</code>.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="sec-teardown">
        <h2 id="sec-teardown">2. Teardown, State by State</h2>
        <p>A connection is two one-way pipes, and each side closes its own. That takes a <code>FIN</code> and an <code>ACK</code> per pipe. Here, Nginx closes first:</p>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="close-table-caption" tabindex="0">
          <table style="--col-2:'Nginx'; --col-3:'App server';">
            <caption id="close-table-caption">State on each machine after each event</caption>
            <thead>
              <tr>
                <th scope="col">Event</th>
                <th scope="col">Nginx (closes first)</th>
                <th scope="col">App server (closes second)</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">Nginx calls <code>close()</code>, sends <code>FIN</code></th><td><code>FIN_WAIT_1</code></td><td><code>ESTABLISHED</code></td></tr>
              <tr><th scope="row">App server's kernel sends <code>ACK</code></th><td><code>FIN_WAIT_2</code></td><td><strong><code>CLOSE_WAIT</code></strong></td></tr>
              <tr><th scope="row">App calls <code>close()</code>, sends <code>FIN</code></th><td><code>FIN_WAIT_2</code></td><td><code>LAST_ACK</code></td></tr>
              <tr><th scope="row">Nginx's kernel sends the last <code>ACK</code></th><td><strong><code>TIME_WAIT</code></strong></td><td>Record deleted</td></tr>
              <tr><th scope="row">60 seconds pass</th><td>Record deleted</td><td>Record deleted</td></tr>
            </tbody>
          </table>
        </div>
        <div class="note-grid">
          <div class="note-card">
            <h3><code>CLOSE_WAIT</code> piling up</h3>
            <p>On the side that <strong>received</strong> the first <code>FIN</code>. It is waiting for its own app to call <code>close()</code>, so a growing pile means a leak in your code. It ends in <code>too many open files</code>. Kernel tuning and restarting the peer do not help.</p>
          </div>
          <div class="note-card">
            <h3><code>TIME_WAIT</code> piling up</h3>
            <p>On the side that <strong>sent</strong> the first <code>FIN</code>, and only after the peer's <code>FIN</code> arrives. It is normal. It protects the last <code>ACK</code> and lets stray old packets die. It hurts only when it uses up source ports.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="sec-ports">
        <h2 id="sec-ports">3. Port Exhaustion Math</h2>
        <ul>
          <li>From one proxy to one backend, only the source port can vary, which gives about <strong>28,000</strong> connections on default Linux.</li>
          <li>With keep-alive off and the proxy closing first, each request locks a port for 60 seconds. At 600 requests per second: <code>28,000 / 600 = 47 seconds</code> until <code>connect()</code> fails, while CPU and RAM look idle.</li>
          <li>The limit is per destination IP and port, so more backends raise it. The real fix is reusing connections.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-race">
        <h2 id="sec-race">4. The Idle Timeout Race (Random <code>502</code>s)</h2>
        <ul>
          <li><strong>The rule:</strong> the app server's idle timeout must be <strong>strictly greater</strong> than the proxy's (say, proxy 60s, app 75s). Then the proxy, which is the one sending requests, always closes first.</li>
          <li><strong>When it's backwards:</strong> the app sends <code>FIN</code> just as the proxy sends a request on the same connection. The packets cross, the app's kernel answers with <code>RST</code>, and the user gets a <code>502</code>.</li>
          <li><strong>Why equal is also broken:</strong> the app starts counting when it sends the response, and the proxy starts when it receives it, slightly later. With equal timers, the app always closes first.</li>
          <li><strong>Don't blindly retry:</strong> a dead connection says there was no answer, never how far the server got. Retry idempotent requests such as <code>GET</code>. Retrying <code>POST /charge</code> can charge twice, unless you use an idempotency key.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-buffering">
        <h2 id="sec-buffering">5. What a Reverse Proxy Buys You: Buffering</h2>
        <p>A reverse proxy accepts the client's connection and opens its own to the backend. Load balancing is one of its jobs. Shielding workers from slow clients is another, and it matters even with a single backend.</p>
        <div class="note-callout">
          <span class="note-callout-title">200 workers, 10-second uploads from slow phones</span>
          <p>Direct: each worker waits 10 s on a phone, so <code>200 / 10 = 20</code> uploads per second. With request buffering: each worker is busy about 60 ms, so <code>200 / 0.06 = 3,300</code> per second (CPU may cap it sooner). Nginx now holds <code>3,300 x 10 = 33,000</code> open uploads, which is cheap for an event loop. That last step is Little's Law.</p>
        </div>
        <ul>
          <li><strong>Turn response buffering off for streaming</strong> (AI chat, SSE). Otherwise the proxy collects the words and releases them in lumps or all at once.</li>
          <li><strong>Buffering only removes waiting on the client.</strong> If a chat answer takes 20 seconds to generate, 200 workers handle <code>200 / 20 = 10</code> new chats per second either way.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-synthesis">
        <h2 id="sec-synthesis">6. Module Synthesis: Sydney to Virginia</h2>
        <p>200 ms round trip, TLS 1.3, 50 ms of app time, and a response that can't be cached. The CDN is 50 ms from the user.</p>
        <ul>
          <li><strong>Direct:</strong> TCP + TLS (400) + request (200) + app (50) = <strong>650 ms</strong>.</li>
          <li><strong>CDN with a warm origin connection:</strong> TCP + TLS nearby (100) + request to CDN (50) + CDN to Virginia (200) + app (50) = <strong>400 ms</strong>.</li>
          <li><strong>CDN with a cold origin connection:</strong> add another TCP + TLS to Virginia (400) = <strong>800 ms</strong>, worse than no CDN. The gain comes from the warm connection.</li>
        </ul>
      </section>
    `,
};
