"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="p-10">
      <h1 className="text-2xl font-bold">We couldn’t load this page</h1>
      <p className="my-4">
        Check the database connection and try again. Your saved records are
        unchanged.
      </p>
      <button className="control max-w-40" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
