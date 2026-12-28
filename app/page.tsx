import { Checker } from './checker.tsx';

export default function Home() {
  return (
    <main>
      <Checker />
      <section className="method" aria-labelledby="how">
        <h2 id="how">How the check works</h2>
        <div className="columns">
          <p>We read your site and draft five questions a buyer might ask before they&rsquo;ve heard of you. You can change any of them.</p>
          <p>ChatGPT, Claude and Perplexity models each answer every question three times with web search available. AI answers change from one try to the next, so a single try proves very little.</p>
          <p>We use the companies&rsquo; developer services, not their apps. What a person sees in the app can differ with their history, location and plan.</p>
        </div>
      </section>
    </main>
  );
}
