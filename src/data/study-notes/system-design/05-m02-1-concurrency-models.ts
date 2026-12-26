import type { StudyNote } from "../types";

export const note: StudyNote = {
    category: "system-design",
    slug: "05-m02-1-concurrency-models",
    session: "Sessions 07-08",
    moduleId: "M02.1",
    title: "Concurrency Models: Threads, Event Loops & Goroutines",
    summary:
        "What a waiting request holds on to in each model, how to find whether threads or cores run out first, a full worked sizing problem with variations, why computing freezes an event loop, and why cheap goroutines still can't save a slow database.",
    date: "2026-12-26",
    level: "1/5 -> 4/5",
    nextReview: "2027-01-02",
    nextUp: "M02.2: Connection Pooling & Queueing Theory (Little's Law)",
    content: `
      <section aria-labelledby="sec-models">
        <h2 id="sec-models">1. What Does a Waiting Request Hold?</h2>
        <p>Most requests spend nearly all their time waiting on a database. The three models differ in what a request keeps while it waits.</p>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="models-table-caption" tabindex="0">
          <table style="--col-2:'Thread pool'; --col-3:'Event loop (Node)'; --col-4:'Goroutines (Go)';">
            <caption id="models-table-caption">The three models side by side</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Thread pool</th>
                <th scope="col">Event loop (Node)</th>
                <th scope="col">Goroutines (Go)</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">A waiting request holds</th><td>A whole thread, asleep</td><td>A socket and a small callback</td><td>A socket and a small stack (starts at 2 KB)</td></tr>
              <tr><th scope="row">Cores one program can use</th><td>All</td><td>1, so run one copy per core</td><td>All</td></tr>
              <tr><th scope="row">What usually hurts first</th><td>Pool size</td><td>One long computation</td><td>Whatever it calls, such as the database</td></tr>
            </tbody>
          </table>
        </div>
        <p><strong>Cores and threads:</strong> a core is hardware that does the computing. A thread is a line of work that needs a core to make progress. At any instant, one core runs at most one thread, and one thread is on at most one core. So 8 cores means at most 8 threads computing at once. The kernel switches between threads, which is how 100 threads share 8 cores.</p>
      </section>

      <section aria-labelledby="sec-worked">
        <h2 id="sec-worked">2. Worked Problem: Threads or Cores?</h2>
        <div class="note-callout">
          <span class="note-callout-title">The problem</span>
          <p>A server has <strong>8 cores</strong> and a fixed pool of <strong>100 threads</strong>, one thread per request. Each request needs <strong>2 ms of computing</strong> and <strong>48 ms of database wait</strong>. <strong>3,000 requests arrive per second.</strong> How many does it finish, and how busy is the CPU?</p>
        </div>
        <p>A request needs a core <em>and</em> a thread. Work out each limit on its own. The server does the lower of the two.</p>
        <ol>
          <li><strong>Core limit.</strong> One core has 1,000 ms of computing per second and a request uses 2 ms: <code>1,000 / 2 = 500</code> per second. Eight cores: <code>8 x 500 = 4,000</code> per second.</li>
          <li><strong>Thread limit.</strong> Follow one thread. It is held for the whole request, <code>2 + 48 = 50 ms</code>, so it finishes <code>1,000 / 50 = 20</code> per second. The pool: <code>100 x 20 = 2,000</code> per second.</li>
          <li><strong>Take the lower one.</strong> The server finishes <strong>2,000 per second</strong>. Threads are the bottleneck.</li>
          <li><strong>CPU.</strong> Used: <code>2,000 x 2 ms = 4,000 ms</code>. Available: <code>8 x 1,000 = 8,000 ms</code>. That is <strong>50%</strong>.</li>
          <li><strong>Queue.</strong> It grows by <code>3,000 - 2,000 = 1,000</code> requests every second, while the CPU graph looks healthy.</li>
        </ol>

        <h3>Variation A: "Let's move to 16 cores"</h3>
        <p>Throughput stays at 2,000 per second, because threads are still the limit. CPU drops to <code>4,000 / 16,000 = 25%</code>. You paid for a bigger machine and the queue still grows.</p>

        <h3>Variation B: What pool size keeps up?</h3>
        <p>One thread does 20 per second, so <code>3,000 / 20 = 150</code> threads. CPU becomes <code>3,000 x 2 = 6,000</code> of 8,000 ms, or 75%. This is the bare minimum and has no spare threads, which matters next.</p>

        <h3>Variation C: The database slows down for a minute</h3>
        <p>The wait goes from 48 ms to 98 ms, with the pool at 150 threads.</p>
        <ul>
          <li>Each thread is now held for <code>2 + 98 = 100 ms</code>, so it finishes 10 per second. The pool: <code>150 x 10 = 1,500</code> per second.</li>
          <li>The queue grows by <code>3,000 - 1,500 = 1,500</code> per second, which is <code>1,500 x 60 = 90,000</code> after a minute.</li>
          <li>CPU <strong>falls</strong> to <code>3,000 / 8,000 = 37.5%</code>. An autoscaler watching CPU sees no problem.</li>
        </ul>

        <h3>Variation D: The database recovers. When is the queue empty?</h3>
        <p>Never, while 3,000 keep arriving. The pool finishes 3,000 per second and 3,000 arrive, so nothing is left over for the 90,000 waiting. Every new request joins the back and waits <code>90,000 / 3,000 = 30 seconds</code>. <strong>A backlog drains only with spare capacity.</strong></p>

        <h3>Variation E: Clear the 90,000 in 60 seconds</h3>
        <ol>
          <li>Extra work: <code>90,000 / 60 = 1,500</code> per second. Total: <code>3,000 + 1,500 = 4,500</code> per second.</li>
          <li>Threads: <code>4,500 / 20 = 225</code>.</li>
          <li>Now check the cores: <code>4,500 x 2 ms = 9,000 ms</code>, but 8 cores have only 8,000 ms. <strong>The bottleneck moved from threads to cores.</strong></li>
          <li>You need both: 225 threads and more cores. 10 cores would run at 90%. 12 cores run at <code>9,000 / 12,000 = 75%</code>, which leaves some room.</li>
        </ol>
      </section>

      <section aria-labelledby="sec-loop">
        <h2 id="sec-loop">3. The Same Service on an Event Loop</h2>
        <ul>
          <li><strong>One process does 500 per second.</strong> It has one thread, so it uses one core: <code>1,000 / 2 = 500</code>. The graph shows <code>1 / 8 = 12.5%</code>.</li>
          <li><strong>Why divide by 2 ms and not 50 ms?</strong> The thread leaves a waiting request and works on another one, so the 48 ms wait costs no thread time. In the pool, the sleeping request keeps its thread.</li>
          <li><strong>Use all 8 cores</strong> by running 8 copies: <code>8 x 500 = 4,000</code> per second.</li>
          <li><strong>Computing blocks everyone.</strong> A 200 ms password hash never pauses, so the loop can't switch. If that copy receives 375 requests per second, <code>375 x 0.2 = 75</code> more pile up behind it.</li>
          <li><strong>Marking the hash <code>async</code> does not help.</strong> It helps with waiting, and this is computing. Move the hash to a worker thread.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-go">
        <h2 id="sec-go">4. Goroutines: Cheap Waiting, Same Limits</h2>
        <p>You write simple code, one goroutine per request, and Go does the event loop work across all the cores. With 15,000 requests on 8 cores, 15,000 goroutines are <strong>in flight</strong> but at most 8 are <strong>running</strong>.</p>
        <div class="table-wrapper responsive-table" role="region" aria-labelledby="go-table-caption" tabindex="0">
          <table style="--col-2:'What Go does'; --col-3:'OS threads'; --col-4:'CPU';">
            <caption id="go-table-caption">1,000 goroutines, 200 ms each, 8 cores</caption>
            <thead>
              <tr>
                <th scope="col">Each goroutine</th>
                <th scope="col">What Go does</th>
                <th scope="col">OS threads</th>
                <th scope="col">CPU</th>
              </tr>
            </thead>
            <tbody>
              <tr><th scope="row">Computes a hash</th><td>Interrupts it after about 10 ms and gives others a turn</td><td>About 8</td><td>100%</td></tr>
              <tr><th scope="row">Sleeps inside a C library</th><td>Can't park it, so it starts another thread</td><td>About 1,000</td><td>Near 0%</td></tr>
            </tbody>
          </table>
        </div>
        <h3>When the database slows from 48 ms to 5 seconds</h3>
        <p>Little's Law gives the number inside the server: <strong>in flight = arrival rate x time each one stays</strong>. With 3,000 requests per second:</p>
        <ul>
          <li>Before: <code>3,000 x 0.05 s = 150</code> in flight.</li>
          <li>During: <code>3,000 x 5 s = 15,000</code> in flight. At about 4 KB each, the stacks are only 60 MB, so Go accepts them all.</li>
          <li>With 200 database connections, each held for 5 seconds, the server finishes <code>200 / 5 = 40</code> per second.</li>
          <li>So the 15,000 keeps climbing, by <code>3,000 - 40 = 2,960</code> every second, as requests wait for a connection.</li>
        </ul>
      </section>

      <section aria-labelledby="sec-interview">
        <h2 id="sec-interview">5. Interview Answer: "Go Is Lightweight, So It Scales"</h2>
        <p>The first half is true: a waiting goroutine costs a few KB. The second half does not follow. Goroutines make waiting cheap, but they add no CPU, no database connections, and no capacity in the services you call. A thread pool at least stops at its size. Unlimited goroutines keep accepting work, so you have to set the limit yourself.</p>
      </section>

      <section aria-labelledby="sec-side">
        <h2 id="sec-side">6. Review Corner: One Lost Packet, HTTP/2 vs HTTP/1.1</h2>
        <p>Say 60 packets are in flight, and a loss makes a connection halve its congestion window (how many packets it may have in flight before an <code>ACK</code>).</p>
        <ul>
          <li><strong>HTTP/2, 1 connection:</strong> 60 drops to 30, a 50% cut. Every call also stalls until the lost packet is resent.</li>
          <li><strong>HTTP/1.1, 6 connections of 10:</strong> one drops to 5, so <code>5 x 10 + 5 = 55</code>, about an 8% cut. Only the calls on that connection stall.</li>
        </ul>
      </section>
    `,
};
