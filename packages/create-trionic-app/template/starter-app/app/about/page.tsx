import { Link } from "trionic/link";

export const title = "About Trionic";

export default function AboutPage() {
  return (
    <section>
      <h1>About</h1>
      <p>Trionic provides Next-like routing plus first-class AI helpers in a TS-first runtime.</p>
      <Link href="/">Back home</Link>
    </section>
  );
}
