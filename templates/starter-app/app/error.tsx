"use client";

export default function ErrorPage(props: { error: Error }) {
  return (
    <section>
      <h1>Something went wrong</h1>
      <pre>{props.error.message}</pre>
    </section>
  );
}
