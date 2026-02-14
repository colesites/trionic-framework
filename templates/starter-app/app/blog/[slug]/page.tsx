import { Link } from "trionic/link";

export default function BlogPostPage(props: { params: { slug: string } }) {
  return (
    <article>
      <h1>Blog Post: {props.params.slug}</h1>
      <p>This dynamic route is generated from <code>app/blog/[slug]/page.tsx</code>.</p>
      <Link href="/">Back home</Link>
    </article>
  );
}
